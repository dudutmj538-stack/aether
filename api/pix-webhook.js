/* =========================================================
   ÆTHER — Aviso automático do Mercado Pago (webhook, evento "Order")
   POST /api/pix-webhook   (cadastre este endereço no Mercado Pago)
   O aviso só diz "a order X mudou". A situação real é sempre buscada
   direto no Mercado Pago, com a chave da loja, antes de confirmar o pedido.
   ========================================================= */
'use strict';

const { tokenMP, idOrderValido, buscarOrder, situacao, confirmarPedido, assinaturaValida } = require('./_mp');

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(200).send('ok'); return; }

  let corpo = req.body;
  if (typeof corpo === 'string') { try { corpo = JSON.parse(corpo); } catch (e) { corpo = {}; } }
  corpo = corpo || {};
  const q = req.query || {};
  const id = String(q['data.id'] || (corpo.data && corpo.data.id) || '');

  // Avisos de outros tipos (ou de teste): só confirma o recebimento
  if (!idOrderValido(id)) { res.status(200).send('ok'); return; }
  if (!tokenMP()) { res.status(503).send('sem configuração'); return; }

  // A assinatura é uma proteção a mais; a segurança de verdade é buscar a order no Mercado Pago
  const assinatura = assinaturaValida(req, id);
  if (assinatura === false) console.warn('Webhook com assinatura que não confere', id);

  try {
    const order = await buscarOrder(id);
    if (order && situacao(order) === 'aprovado') {
      const r = await confirmarPedido(order);
      console.log('Pix', id, order.external_reference, '→', r.motivo);
    }
    res.status(200).send('ok');
  } catch (e) {
    // Erro temporário: o Mercado Pago tenta de novo depois
    res.status(500).send('tente de novo');
  }
};
