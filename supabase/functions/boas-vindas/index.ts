// =========================================================
// ÆTHER — E-mail de boas-vindas ("seu cadastro foi concluído")
// Chamada pelo site logo depois que o cliente confirma o e-mail
// (ou entra pela primeira vez com o Google). Envia uma única vez.
// =========================================================
import { createClient } from 'npm:@supabase/supabase-js@2.58.0';
import { cors, json, modeloEmail, enviarEmail, escapar, SITE_URL } from '../_shared/email.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ erro: 'método não permitido' }, 405);

  // Só o próprio cliente, logado, pode pedir o e-mail dele
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: dadosUsuario, error: erroUsuario } = await admin.auth.getUser(token);
  const usuario = dadosUsuario?.user;
  if (erroUsuario || !usuario) return json({ erro: 'não autenticado' }, 401);
  if (!usuario.email || !usuario.email_confirmed_at) return json({ enviado: false, motivo: 'e-mail ainda não confirmado' });

  // Marca como enviado ANTES de enviar: evita mandar duas vezes se o site chamar duas vezes
  const { data: marcado, error: erroMarca } = await admin
    .from('perfis')
    .update({ boas_vindas_enviado_em: new Date().toISOString() })
    .eq('id', usuario.id)
    .is('boas_vindas_enviado_em', null)
    .select('nome')
    .maybeSingle();
  if (erroMarca) return json({ erro: erroMarca.message }, 500);
  if (!marcado) return json({ enviado: false, motivo: 'já enviado' });

  const nome = (marcado.nome || '').trim();
  const html = modeloEmail({
    previa: 'Seu cadastro na ÆTHER foi concluído.',
    eyebrow: 'Cadastro concluído',
    titulo: nome ? `Bem-vindo, ${nome}.` : 'Bem-vindo à ÆTHER.',
    paragrafos: [
      `Seu cadastro foi concluído com o e-mail <strong style="color:#f3efe7;">${escapar(usuario.email)}</strong>.`,
      'Agora você pode acompanhar seus pedidos, salvar seus dados para comprar mais rápido e cuidar das suas preferências em <em>Minha conta</em>.',
      'Se não foi você que criou esta conta, responda este e-mail que nós cuidamos disso.',
    ],
    botao: { texto: 'Conhecer a coleção', url: `${SITE_URL}/index.html` },
  });

  try {
    await enviarEmail(usuario.email, 'Seu cadastro na ÆTHER foi concluído', html);
    return json({ enviado: true });
  } catch (e) {
    // Desfaz a marca para tentar de novo depois
    await admin.from('perfis').update({ boas_vindas_enviado_em: null }).eq('id', usuario.id);
    return json({ erro: String(e) }, 502);
  }
});
