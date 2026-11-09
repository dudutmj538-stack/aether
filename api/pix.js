/* =========================================================
   ÆTHER — Gera o Pix (copia e cola + QR Code) no Mercado Pago (API de Orders)
   POST /api/pix
   { numero, itens: [{id, tamanho, qtd}], frete: 'padrao'|'expressa', cupom,
     cliente: { email, nome, sobrenome, cpf } }
   O valor é calculado aqui no servidor, com o catálogo do site.
   ========================================================= */
'use strict';

const crypto = require('crypto');
const { calcularPix, prepararCatalogo, referenciaPedido, CUPONS } = require('./_loja');
const { mp, tokenMP, faltaEstoque } = require('./_mp');

const MINUTOS_PARA_PAGAR = 30; // mínimo aceito pelo Mercado Pago para Pix
const soDigitos = (v) => String(v || '').replace(/\D/g, '');
const emailValido = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

/** CPF com os dígitos verificadores certos */
function cpfValido(cpf) {
  const c = soDigitos(cpf);
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (n) => {
    let soma = 0;
    for (let i = 0; i < n; i += 1) soma += Number(c[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ erro: 'Use POST.' }); return; }

  let corpo = req.body;
  if (typeof corpo === 'string') { try { corpo = JSON.parse(corpo); } catch (e) { corpo = null; } }
  if (!corpo || typeof corpo !== 'object') { res.status(400).json({ erro: 'Pedido inválido.' }); return; }

  const numero = String(corpo.numero || '');
  const cliente = corpo.cliente || {};
  const email = String(cliente.email || '').trim().slice(0, 120);
  const nome = String(cliente.nome || '').trim().slice(0, 60);
  const cpf = soDigitos(cliente.cpf);
  const uf = String(corpo.uf || '').toUpperCase();

  if (!/^#AE\d{6,12}$/.test(numero)) { res.status(400).json({ erro: 'Número do pedido inválido.' }); return; }
  // CPF é conferido quando vem do checkout; ao gerar de novo em "Minhas compras" ele não é enviado
  if (!emailValido(email) || !nome || (cpf && !cpfValido(cpf))) { res.status(400).json({ erro: 'Confira e-mail, nome e CPF.' }); return; }

  await prepararCatalogo(); // inclui os produtos cadastrados pelo painel
  let conta;
  try {
    conta = calcularPix({ itens: corpo.itens, frete: corpo.frete, cupom: corpo.cupom });
    // Pix gerado de novo para um pedido já feito: o cupom não fica salvo no pedido,
    // então descobre qual conta bate com o total registrado (nunca cobra menos do que o catálogo)
    const esperado = Number(corpo.totalEsperado);
    if (conta && esperado > 0 && Math.abs(conta.total - esperado) >= 0.01) {
      const tentativas = [null, ...Object.keys(CUPONS)].map((cupom) => calcularPix({ itens: corpo.itens, frete: corpo.frete, cupom }));
      const igual = tentativas.find((t) => t && Math.abs(t.total - esperado) < 0.01);
      if (igual) conta = igual;
    }
  } catch (e) {
    console.error('Catálogo não encontrado no servidor', e && e.message);
    res.status(500).json({ erro: 'Não foi possível conferir os itens do carrinho.' });
    return;
  }
  if (!conta || !(conta.total >= 1)) { res.status(400).json({ erro: 'Não foi possível conferir os itens do carrinho.' }); return; }
  if (!tokenMP()) { res.status(503).json({ erro: 'Pix ainda não configurado na loja.' }); return; }

  const faltando = await faltaEstoque(conta.itens);
  if (faltando.length) {
    const lista = faltando.map((f) => `${f.nome}${f.tamanho && f.tamanho !== 'Único' ? ` (tam. ${f.tamanho})` : ''}: ${f.disponivel ? `só ${f.disponivel} disponível` : 'esgotado'}`).join('; ');
    res.status(409).json({ erro: `Sem estoque suficiente — ${lista}. Ajuste o carrinho e tente de novo.` });
    return;
  }

  const valor = conta.total.toFixed(2);
  const order = {
    type: 'online',
    processing_mode: 'automatic',
    external_reference: referenciaPedido(numero, conta.itens),
    total_amount: valor,
    payer: { email },
    transactions: {
      payments: [{
        amount: valor,
        payment_method: { id: 'pix', type: 'bank_transfer' },
        expiration_time: `PT${MINUTOS_PARA_PAGAR}M`
      }]
    }
  };
  if (UFS.includes(uf)) order.config = { location: { state_id: `BR-${uf}` } };

  // Mesmo pedido com o mesmo valor = mesmo Pix (clicar duas vezes não gera cobrança dupla).
  // "novo" (Pix vencido, gerado de novo em Minhas compras) muda a chave para criar outro Pix.
  const novo = /^\d{1,15}$/.test(String(corpo.novo || '')) ? String(corpo.novo) : '0';
  const idempotencia = crypto.createHash('sha256').update(`${order.external_reference}|${valor}|${novo}`).digest('hex').slice(0, 36);

  try {
    const r = await mp('/v1/orders', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': `aether-${idempotencia}` },
      body: JSON.stringify(order)
    });
    const pagamento = r.corpo && r.corpo.transactions && Array.isArray(r.corpo.transactions.payments) ? r.corpo.transactions.payments[0] : null;
    const metodo = pagamento && pagamento.payment_method;
    if (!r.ok || !r.corpo || !r.corpo.id || !metodo || !metodo.qr_code) {
      const erros = r.corpo && Array.isArray(r.corpo.errors) ? r.corpo.errors.map((x) => `${x.code}: ${x.message}`).join(' | ') : '';
      console.error('Mercado Pago recusou o Pix', r.status, (r.corpo && r.corpo.message) || '', erros);
      res.status(502).json({ erro: 'Não foi possível gerar o Pix agora. Tente de novo em instantes.' });
      return;
    }
    res.status(200).json({
      id: String(r.corpo.id),
      status: 'pendente',
      copiaECola: metodo.qr_code,
      qrBase64: metodo.qr_code_base64 || '',
      expiraEm: pagamento.date_of_expiration || new Date(Date.now() + MINUTOS_PARA_PAGAR * 60000).toISOString(),
      conta
    });
  } catch (e) {
    console.error('Falha ao falar com o Mercado Pago', e && e.message);
    res.status(502).json({ erro: 'Não foi possível gerar o Pix agora. Tente de novo em instantes.' });
  }
};
