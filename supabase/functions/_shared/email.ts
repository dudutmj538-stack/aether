// =========================================================
// ÆTHER — Envio de e-mails (Resend) e modelo visual dos e-mails
// ►► Preencha os dados da empresa abaixo (iguais aos de js/legal.js).
// =========================================================

export const EMPRESA = {
  marca: 'ÆTHER',
  razaoSocial: '[Razão social da empresa]',
  cnpj: '[00.000.000/0000-00]',
  endereco: '[Rua, número, bairro, cidade/UF, CEP]',
  email: 'contato@seudominio.com.br',
};

export const SITE_URL = (Deno.env.get('SITE_URL') ?? 'http://localhost:5179').replace(/\/$/, '');
const REMETENTE = Deno.env.get('EMAIL_REMETENTE') ?? 'ÆTHER <onboarding@resend.dev>';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? '';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const escapar = (t: string) =>
  String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Monta o e-mail no visual da loja (tabelas e estilos inline, que funcionam em todos os leitores de e-mail) */
export function modeloEmail(opcoes: {
  previa: string;
  eyebrow: string;
  titulo: string;
  paragrafos: string[];
  botao?: { texto: string; url: string };
  rodapeExtra?: string;
}) {
  const { previa, eyebrow, titulo, paragrafos, botao, rodapeExtra } = opcoes;
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light"><title>${escapar(titulo)}</title></head>
<body style="margin:0;padding:0;background:#0b0b0c;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapar(previa)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0b0c;">
  <tr><td align="center" style="padding:40px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td align="center" style="padding:0 0 28px;">
        <div style="width:120px;height:1px;background:#c9a96e;opacity:.8;margin:0 auto 14px;"></div>
        <div style="font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-size:30px;letter-spacing:10px;color:#f3efe7;">ÆTHER</div>
      </td></tr>
      <tr><td style="background:#151413;border:1px solid #2a2826;border-radius:20px;padding:44px 40px;">
        <p style="margin:0 0 12px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#c9a96e;">${escapar(eyebrow)}</p>
        <h1 style="margin:0 0 22px;font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;font-weight:500;font-size:34px;line-height:1.15;color:#f3efe7;">${escapar(titulo)}</h1>
        ${paragrafos.map((p) => `<p style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#b9b2a6;">${p}</p>`).join('')}
        ${botao ? `
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 6px;"><tr>
          <td style="border-radius:999px;background:#f3efe7;">
            <a href="${botao.url}" style="display:inline-block;padding:15px 34px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#0b0b0c;text-decoration:none;">${escapar(botao.texto)}</a>
          </td></tr></table>` : ''}
      </td></tr>
      <tr><td style="padding:26px 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.7;color:#6e6962;text-align:center;">
        ${rodapeExtra ? `${rodapeExtra}<br><br>` : ''}
        ${escapar(EMPRESA.razaoSocial)} · CNPJ ${escapar(EMPRESA.cnpj)}<br>
        ${escapar(EMPRESA.endereco)} · <a href="mailto:${EMPRESA.email}" style="color:#a8a29a;">${escapar(EMPRESA.email)}</a><br>
        <a href="${SITE_URL}/politica-de-privacidade.html" style="color:#a8a29a;">Política de Privacidade</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

/** Envia um e-mail pelo Resend. Lança erro se não conseguir. */
export async function enviarEmail(para: string, assunto: string, html: string) {
  if (!RESEND_API_KEY) throw new Error('RESEND_API_KEY não configurada');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: REMETENTE, to: [para], subject: assunto, html }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
  return r.json();
}

export { escapar };
