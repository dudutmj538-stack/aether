/* =========================================================
   ÆTHER — E-mails quando um Pix é pago (Resend)
   Variáveis de ambiente na Vercel (todas opcionais: sem elas, nada é enviado):
   - RESEND_API_KEY      chave do Resend (resend.com → API Keys)
   - LOJA_EMAIL_AVISOS   seu e-mail, que recebe "Pix pago — Pedido #AE…"
   - EMAIL_REMETENTE     quem envia, ex.: "ÆTHER <pedidos@seudominio.com.br>"
                         (sem domínio próprio no Resend, use o padrão abaixo: aí o Resend
                          só entrega para o e-mail da sua própria conta do Resend)
   - SITE_URL            endereço do site (padrão: https://aether-grife.vercel.app)
   ========================================================= */
'use strict';

const REMETENTE = () => process.env.EMAIL_REMETENTE || 'ÆTHER <onboarding@resend.dev>';
const SITE_URL = () => (process.env.SITE_URL || 'https://aether-grife.vercel.app').replace(/\/$/, '');

const escapar = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

async function enviar(para, assunto, html) {
  const chave = process.env.RESEND_API_KEY;
  if (!chave || !para) return false;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: REMETENTE(), to: [para], subject: assunto, html })
  });
  if (!r.ok) {
    console.error('Resend recusou o e-mail', r.status, (await r.text()).slice(0, 300));
    return false;
  }
  return true;
}

/** Visual da loja (tabelas e estilos inline, que funcionam em todo leitor de e-mail) */
function modelo({ previa, eyebrow, titulo, corpo, botao }) {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(titulo)}</title></head>
<body style="margin:0;padding:0;background:#0b0b0c;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapar(previa)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b0c;"><tr><td align="center" style="padding:36px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
    <tr><td align="center" style="padding:0 0 24px;">
      <div style="width:120px;height:1px;background:#c9a96e;opacity:.8;margin:0 auto 14px;"></div>
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:28px;letter-spacing:10px;color:#f3efe7;">ÆTHER</div>
    </td></tr>
    <tr><td style="background:#151413;border:1px solid #2a2826;border-radius:20px;padding:36px 32px;">
      <p style="margin:0 0 10px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#c9a96e;">${escapar(eyebrow)}</p>
      <h1 style="margin:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-weight:500;font-size:30px;line-height:1.15;color:#f3efe7;">${escapar(titulo)}</h1>
      ${corpo}
      ${botao ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 4px;"><tr><td style="border-radius:999px;background:#f3efe7;">
        <a href="${botao.url}" style="display:inline-block;padding:14px 30px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#0b0b0c;text-decoration:none;">${escapar(botao.texto)}</a>
      </td></tr></table>` : ''}
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}

const paragrafo = (html) => `<p style="margin:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#b9b2a6;">${html}</p>`;

function tabelaItens(pedido) {
  const linhas = (Array.isArray(pedido.itens) ? pedido.itens : []).map((i) => {
    const detalhes = [i.cor, i.tamanho && i.tamanho !== 'Único' ? `Tam. ${i.tamanho}` : ''].filter(Boolean).join(' · ');
    return `<tr>
      <td style="padding:10px 0;border-bottom:1px solid #2a2826;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#f3efe7;">${escapar(i.nome)}<br><span style="font-size:12px;color:#8a847b;">${escapar(detalhes)} · ${Number(i.qtd) || 1}x</span></td>
      <td align="right" style="padding:10px 0;border-bottom:1px solid #2a2826;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#f3efe7;white-space:nowrap;">${brl(Number(i.preco) * Number(i.qtd))}</td>
    </tr>`;
  }).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 16px;">${linhas}
    <tr><td style="padding:12px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#b9b2a6;">Total pago (Pix)</td>
    <td align="right" style="padding:12px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#f3efe7;">${brl(pedido.total)}</td></tr></table>`;
}

const enderecoTexto = (e = {}) => [
  [e.endereco, e.numero].filter(Boolean).join(', ') + (e.complemento ? ` — ${e.complemento}` : ''),
  [e.bairro, [e.cidade, e.uf].filter(Boolean).join('/')].filter(Boolean).join(' · '),
  e.cep ? `CEP ${e.cep}` : ''
].filter(Boolean).join('<br>');

/**
 * Pix pago: avisa a loja e confirma para o cliente.
 * Nunca derruba a confirmação do pedido: erros só vão para o log.
 */
async function avisarPagamento(pedido, valorPago) {
  if (!process.env.RESEND_API_KEY) return;
  const numero = escapar(pedido.numero);
  const site = SITE_URL();
  const envios = [];

  const loja = process.env.LOJA_EMAIL_AVISOS;
  if (loja) {
    envios.push(enviar(loja, `Pix pago — Pedido ${pedido.numero} — ${brl(valorPago)}`, modelo({
      previa: `${pedido.nome} pagou ${brl(valorPago)} no Pix.`,
      eyebrow: `Pedido ${pedido.numero}`,
      titulo: 'Pix pago: separe o pedido',
      corpo: paragrafo(`<strong style="color:#f3efe7;">${escapar(pedido.nome)}</strong> (${escapar(pedido.email)}) pagou <strong style="color:#f3efe7;">${brl(valorPago)}</strong> no Pix.`)
        + tabelaItens(pedido)
        + paragrafo(`<strong style="color:#f3efe7;">Entrega:</strong> ${escapar(pedido.frete_tipo || '')} (${escapar(pedido.prazo || '')})<br>${enderecoTexto(pedido.entrega)}`)
    })));
  }

  if (pedido.email) {
    envios.push(enviar(pedido.email, `Pagamento confirmado — Pedido ${pedido.numero}`, modelo({
      previa: 'Recebemos o seu Pix. Seu pedido já vai para a separação.',
      eyebrow: `Pedido ${pedido.numero}`,
      titulo: 'Pagamento confirmado',
      corpo: paragrafo(`Olá, ${escapar(String(pedido.nome || '').split(' ')[0] || 'tudo bem')}! Recebemos o seu pagamento via Pix. O pedido ${numero} já vai para a separação.`)
        + tabelaItens(pedido)
        + paragrafo(`<strong style="color:#f3efe7;">Entrega em:</strong><br>${enderecoTexto(pedido.entrega)}<br>Prazo: ${escapar(pedido.prazo || '—')}`),
      botao: { texto: 'Acompanhar meu pedido', url: `${site}/index.html#minhas-compras` }
    })));
  }

  await Promise.allSettled(envios);
}

module.exports = { avisarPagamento };
