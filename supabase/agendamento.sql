-- =========================================================
-- ÆTHER — Agenda o e-mail de aniversário para rodar todo dia às 9h (horário de Brasília)
-- Rode DEPOIS de publicar a função "aniversarios" (veja LEIA-ME-CONTA.md).
-- Antes de rodar, troque os dois valores entre <...> abaixo.
-- =========================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Guarda o endereço do projeto e a chave secreta no cofre do Supabase (Vault)
select vault.create_secret('https://<ID-DO-PROJETO>.supabase.co', 'aether_projeto_url');
select vault.create_secret('<A-MESMA-CRON_SECRET-DA-FUNCAO>', 'aether_cron_secret');

-- Remove um agendamento antigo com o mesmo nome, se existir
select cron.unschedule(jobid) from cron.job where jobname = 'aether-aniversarios';

-- 12:00 UTC = 9:00 em Brasília
select cron.schedule(
  'aether-aniversarios',
  '0 12 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'aether_projeto_url') || '/functions/v1/aniversarios',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'aether_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
