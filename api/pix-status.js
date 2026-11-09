/* =========================================================
   ÆTHER — Situação de um Pix
   GET /api/pix-status?id=<id da order, ORD...>
   O checkout pergunta a cada poucos segundos. Quando o banco aprova,
   já marca o pedido como pago (caso o aviso automático atrase).
   ========================================================= */
'use strict';

const { tokenMP, idOrderValido, buscarOrder, situacao, confirmarPedido } = require('./_mp');
const { lerReferencia } = require('./_loja');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') { res.status(405).json({ erro: 'Use GET.' }); return; }
  if (!tokenMP()) { res.status(503).json({ erro: 'Pix ainda não configurado na loja.' }); return; }

  const id = String((req.query && req.query.id) || '');
  if (!idOrderValido(id)) { res.status(400).json({ erro: 'Pagamento inválido.' }); return; }

  try {
    const order = await buscarOrder(id);
    if (!order || !lerReferencia(order.external_reference)) { res.status(404).json({ erro: 'Pagamento não encontrado.' }); return; }
    const s = situacao(order);
    let pedidoConfirmado = false;
    if (s === 'aprovado') pedidoConfirmado = (await confirmarPedido(order)).confirmado;
    // Só a situação (e, se pedido com ?pix=1, o código para pagar): nenhum dado pessoal sai daqui
    const resposta = { status: s, pedidoConfirmado };
    if (s === 'pendente' && String(req.query.pix || '') === '1') {
      const pagamento = order.transactions && Array.isArray(order.transactions.payments) ? order.transactions.payments[0] : null;
      const metodo = pagamento && pagamento.payment_method;
      if (metodo && metodo.qr_code) {
        resposta.pix = {
          id: String(order.id),
          copiaECola: metodo.qr_code,
          qrBase64: metodo.qr_code_base64 || '',
          // O Pix vale 30 minutos (api/pix.js); se a data não vier, calcula a partir da criação
          expiraEm: pagamento.date_of_expiration
            || (order.created_date && !Number.isNaN(Date.parse(order.created_date)) ? new Date(Date.parse(order.created_date) + 30 * 60000).toISOString() : null)
        };
      }
    }
    res.status(200).json(resposta);
  } catch (e) {
    res.status(502).json({ erro: 'Não foi possível consultar agora.' });
  }
};
