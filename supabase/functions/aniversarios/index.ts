// =========================================================
// ÆTHER — E-mail de feliz aniversário
// Roda uma vez por dia (agendado no Supabase, ver supabase/agendamento.sql).
// Só envia para quem informou a data de nascimento e não desativou a mensagem.
// =========================================================
import { createClient } from 'npm:@supabase/supabase-js@2.58.0';
import { cors, json, modeloEmail, enviarEmail, escapar, SITE_URL } from '../_shared/email.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  // Só o agendamento (que conhece a chave secreta) pode disparar
  if (!CRON_SECRET || req.headers.get('x-cron-secret') !== CRON_SECRET) return json({ erro: 'não autorizado' }, 401);

  const anoAtual = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric' }).format(new Date()));
  const { data: lista, error } = await admin.rpc('aniversariantes_de_hoje');
  if (error) return json({ erro: error.message }, 500);

  let enviados = 0;
  const falhas: string[] = [];
  for (const p of lista ?? []) {
    const nome = (p.nome || '').trim();
    const html = modeloEmail({
      previa: 'Hoje o dia é seu. Feliz aniversário!',
      eyebrow: 'Feliz aniversário',
      titulo: nome ? `Feliz aniversário, ${nome}.` : 'Feliz aniversário.',
      paragrafos: [
        'Hoje é um dia especial, e a ÆTHER não poderia deixar passar.',
        'Desejamos um novo ano cheio de conquistas, bons encontros e momentos à altura de quem você é.',
        'Com carinho,<br><span style="font-family:Georgia,serif;font-size:18px;color:#f3efe7;">Equipe ÆTHER</span>',
      ],
      rodapeExtra: `Você recebeu esta mensagem porque informou sua data de nascimento no cadastro.
        <a href="${SITE_URL}/index.html#minha-conta" style="color:#a8a29a;">Não quero mais receber mensagens de aniversário</a>.`,
    });
    try {
      // Marca antes de enviar para nunca mandar duas vezes no mesmo ano
      const { data: marcado } = await admin
        .from('perfis')
        .update({ ultimo_aniversario_ano: anoAtual })
        .eq('id', p.id)
        .or(`ultimo_aniversario_ano.is.null,ultimo_aniversario_ano.lt.${anoAtual}`)
        .select('id')
        .maybeSingle();
      if (!marcado) continue;
      await enviarEmail(p.email, nome ? `Feliz aniversário, ${nome}!` : 'Feliz aniversário!', html);
      enviados++;
    } catch (e) {
      await admin.from('perfis').update({ ultimo_aniversario_ano: anoAtual - 1 }).eq('id', p.id);
      falhas.push(`${escapar(p.id)}: ${String(e)}`);
    }
  }
  return json({ enviados, falhas });
});
