/* =========================================================
   ÆTHER — Mercado Pago (API de Orders) e confirmação do pedido
   Roda só no servidor. Variáveis de ambiente (Vercel → Settings → Environment Variables):
   - MP_ACCESS_TOKEN            Access Token do Mercado Pago (secreto)
   - MP_WEBHOOK_SECRET          Assinatura secreta das notificações (opcional)
   - SUPABASE_SERVICE_ROLE_KEY  Chave secreta do Supabase (para marcar o pedido como pago)
   - SUPABASE_URL               (opcional) endereço do projeto Supabase
   ========================================================= */
'use strict';

const crypto = require('crypto');
const { referenciaPedido, lerReferencia, centavos, itensComId, prepararCatalogo } = require('./_loja');
const { avisarPagamento } = require('./_email');

const MP_API = 'https://api.mercadopago.com';
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://nffryfysiootycaackaj.supabase.co';

const tokenMP = () => process.env.MP_ACCESS_TOKEN || '';
const idOrderValido = (id) => /^ORD[A-Z0-9]{10,40}$/i.test(String(id || ''));

/** Chamada à API do Mercado Pago */
async function mp(caminho, opcoes = {}) {
  const r = await fetch(`${MP_API}${caminho}`, {
    ...opcoes,
    headers: {
      Authorization: `Bearer ${tokenMP()}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(opcoes.headers || {})
    }
  });
  let corpo = null;
  try { corpo = await r.json(); } catch (e) { corpo = null; }
  return { ok: r.ok, status: r.status, corpo };
}

/** Busca a order direto no Mercado Pago (nunca confia no que chega de fora) */
async function buscarOrder(id) {
  if (!idOrderValido(id)) return null;
  const { ok, corpo } = await mp(`/v1/orders/${encodeURIComponent(id)}`);
  return ok ? corpo : null;
}

/** Situação simples para o site: 'aprovado' | 'pendente' | 'cancelado' */
function situacao(order) {
  if (!order) return 'pendente';
  const st = String(order.status || '');
  const det = String(order.status_detail || '');
  if (st === 'processed' && det === 'accredited') return 'aprovado';
  if (['canceled', 'cancelled', 'expired', 'failed', 'refunded'].includes(st) || det === 'expired') return 'cancelado';
  return 'pendente';
}

/** Cabeçalhos do Supabase com a chave secreta (aceita a chave nova "sb_secret_" e a antiga JWT) */
function cabecalhosSupabase() {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!chave) return null;
  const h = { apikey: chave, 'Content-Type': 'application/json' };
  if (!chave.startsWith('sb_')) h.Authorization = `Bearer ${chave}`;
  return h;
}

/**
 * Order paga → marca o pedido como "Pagamento confirmado" no Supabase.
 * Só confirma se o pedido existe, ainda está "recebido", tem o mesmo valor
 * e as mesmas peças do Pix que foi pago. Pedido feito sem conta não fica no
 * Supabase (fica no aparelho): nesse caso não há o que atualizar aqui.
 */
async function confirmarPedido(order) {
  if (situacao(order) !== 'aprovado') return { confirmado: false, motivo: 'nao_aprovado' };
  const h = cabecalhosSupabase();
  if (!h) return { confirmado: false, motivo: 'sem_chave_supabase' };

  const ref = lerReferencia(order.external_reference);
  if (!ref) return { confirmado: false, motivo: 'referencia_invalida' };

  // select=* para funcionar com ou sem a coluna "cancelado_automatico" (supabase/melhorias.sql)
  const r = await fetch(`${SUPABASE_URL}/rest/v1/pedidos?numero=eq.${encodeURIComponent(ref.numero)}&select=*`, { headers: h });
  if (!r.ok) return { confirmado: false, motivo: 'erro_supabase' };
  const linhas = await r.json();
  const pedido = Array.isArray(linhas) ? linhas[0] : null;
  if (!pedido) return { confirmado: false, motivo: 'pedido_sem_conta' };
  // Cancelado só porque passou 24 h sem pagamento, e pago depois: reativa
  const reativavel = pedido.status === 'cancelado' && pedido.cancelado_automatico === true;
  if (pedido.status !== 'recebido' && !reativavel) return { confirmado: pedido.status !== 'cancelado', motivo: 'ja_atualizado' };

  await prepararCatalogo(); // produtos do painel (para achar peças de pedidos antigos pelo nome)
  const valorPago = centavos(Number(order.total_amount));
  const mesmoValor = Math.abs(centavos(Number(pedido.total)) - valorPago) < 0.01;
  // itensComId: pedidos antigos não guardavam o id da peça; ele é achado pelo nome e cor
  const mesmasPecas = referenciaPedido(ref.numero, itensComId(pedido.itens)) === order.external_reference;
  if (!mesmoValor || !mesmasPecas) return { confirmado: false, motivo: 'pedido_diferente_do_pago' };

  const rpc = await fetch(`${SUPABASE_URL}/rest/v1/rpc/confirmar_pagamento_pix`, {
    method: 'POST',
    headers: h,
    body: JSON.stringify({ p_numero: ref.numero, p_pagamento_id: String(order.id) })
  });
  if (!rpc.ok) return { confirmado: false, motivo: 'erro_rpc' };
  // true = foi esta chamada que confirmou (o aviso automático e a consulta podem chegar juntos):
  // só ela manda os e-mails, para ninguém receber em dobro
  let mudou = false;
  try { mudou = (await rpc.json()) === true; } catch (e) { mudou = false; }
  if (mudou) {
    try { await avisarPagamento(pedido, valorPago); } catch (e) { console.error('Falha ao enviar e-mails do Pix', e && e.message); }
  }
  return { confirmado: true, motivo: 'ok' };
}

/**
 * Confere a assinatura da notificação (x-signature) do Mercado Pago.
 * Devolve true/false; sem MP_WEBHOOK_SECRET configurado, devolve null (não dá para conferir).
 * Testa o id em minúsculas (regra do Mercado Pago para ids com letras) e como veio.
 */
function assinaturaValida(req, idDado) {
  const segredo = process.env.MP_WEBHOOK_SECRET;
  if (!segredo) return null;
  const cabecalho = String(req.headers['x-signature'] || '');
  const requestId = String(req.headers['x-request-id'] || '');
  const partes = Object.fromEntries(cabecalho.split(',').map((p) => p.trim().split('=')).filter((p) => p.length === 2));
  if (!partes.ts || !partes.v1) return false;
  const recebido = Buffer.from(String(partes.v1));
  const ids = Array.from(new Set([String(idDado).toLowerCase(), String(idDado)]));
  return ids.some((id) => {
    let manifesto = '';
    if (id) manifesto += `id:${id};`;
    if (requestId) manifesto += `request-id:${requestId};`;
    manifesto += `ts:${partes.ts};`;
    const esperado = Buffer.from(crypto.createHmac('sha256', segredo).update(manifesto).digest('hex'));
    return esperado.length === recebido.length && crypto.timingSafeEqual(esperado, recebido);
  });
}

/**
 * Confere o estoque (tabela "estoque" do Supabase) antes de gerar o Pix.
 * Devolve a lista de peças sem quantidade suficiente. Sem a tabela, sem a chave
 * ou sem linha para a peça/tamanho: não há controle, então nada é barrado.
 */
async function faltaEstoque(itens) {
  const h = cabecalhosSupabase();
  if (!h || !Array.isArray(itens) || !itens.length) return [];
  const pedidoPorChave = new Map();
  itens.forEach((i) => {
    const chave = `${i.id}|${i.tamanho}`;
    const atual = pedidoPorChave.get(chave) || { ...i, qtd: 0 };
    atual.qtd += Number(i.qtd) || 0;
    pedidoPorChave.set(chave, atual);
  });
  const ids = Array.from(new Set(itens.map((i) => Number(i.id)).filter((n) => n > 0)));
  if (!ids.length) return [];
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/estoque?produto_id=in.(${ids.join(',')})&select=produto_id,tamanho,quantidade`, { headers: h });
    if (!r.ok) return [];
    const linhas = await r.json();
    const faltando = [];
    pedidoPorChave.forEach((item) => {
      const linha = (Array.isArray(linhas) ? linhas : []).find((l) => Number(l.produto_id) === Number(item.id) && String(l.tamanho) === String(item.tamanho));
      if (linha && Number(linha.quantidade) < item.qtd) faltando.push({ nome: item.nome, tamanho: item.tamanho, disponivel: Math.max(0, Number(linha.quantidade) || 0) });
    });
    return faltando;
  } catch (e) {
    return [];
  }
}

module.exports = { faltaEstoque, mp, tokenMP, idOrderValido, buscarOrder, situacao, confirmarPedido, assinaturaValida };
