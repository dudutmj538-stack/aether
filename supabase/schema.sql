-- =========================================================
-- ÆTHER — Banco de dados das contas de clientes (Supabase)
-- Cole tudo no Supabase: SQL Editor → New query → Run.
-- Pode rodar de novo sem problema (é idempotente).
-- =========================================================

-- 1) Perfil do cliente (o e-mail e a senha ficam no Supabase Auth, protegidos)
create table if not exists public.perfis (
  id                       uuid primary key references auth.users (id) on delete cascade,
  nome                     text not null default '',
  sobrenome                text not null default '',
  data_nascimento          date,                          -- opcional: só para a mensagem de aniversário
  receber_aniversario      boolean not null default false,
  marketing                boolean not null default false, -- consentimento separado para ofertas
  marketing_atualizado_em  timestamptz,
  termos_versao            text,
  termos_aceitos_em        timestamptz,
  boas_vindas_enviado_em   timestamptz,
  ultimo_aniversario_ano   int,
  criado_em                timestamptz not null default now(),
  atualizado_em            timestamptz not null default now(),
  constraint nome_tamanho check (char_length(nome) <= 80 and char_length(sobrenome) <= 120),
  constraint nascimento_valido check (data_nascimento is null or (data_nascimento > date '1900-01-01' and data_nascimento <= current_date))
);

-- 2) Registro de aceites e consentimentos (prova do aceite — LGPD)
create table if not exists public.registros_consentimento (
  id          bigint generated always as identity primary key,
  usuario_id  uuid not null references auth.users (id) on delete cascade,
  tipo        text not null,          -- 'termos', 'marketing', 'aniversario'
  concedido   boolean not null,
  versao      text,
  texto       text,
  navegador   text,
  criado_em   timestamptz not null default now()
);
create index if not exists registros_usuario_idx on public.registros_consentimento (usuario_id);

-- 3) Segurança: cada cliente só enxerga e altera o próprio perfil
alter table public.perfis enable row level security;
alter table public.registros_consentimento enable row level security;

drop policy if exists "perfil: ler o próprio" on public.perfis;
create policy "perfil: ler o próprio" on public.perfis
  for select using (auth.uid() = id);

drop policy if exists "perfil: alterar o próprio" on public.perfis;
create policy "perfil: alterar o próprio" on public.perfis
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "registros: ler os próprios" on public.registros_consentimento;
create policy "registros: ler os próprios" on public.registros_consentimento
  for select using (auth.uid() = usuario_id);

drop policy if exists "registros: criar os próprios" on public.registros_consentimento;
create policy "registros: criar os próprios" on public.registros_consentimento
  for insert with check (auth.uid() = usuario_id);

-- O cliente não pode mexer nos campos de controle interno
revoke update on public.perfis from authenticated;
grant update (nome, sobrenome, data_nascimento, receber_aniversario, marketing, marketing_atualizado_em,
              termos_versao, termos_aceitos_em, atualizado_em) on public.perfis to authenticated;
grant select on public.perfis to authenticated;
grant select, insert on public.registros_consentimento to authenticated;

-- 4) Cria o perfil automaticamente quando alguém se cadastra (e-mail ou Google)
create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nasc date;
  nome_google text[];
begin
  begin
    nasc := nullif(m ->> 'data_nascimento', '')::date;
  exception when others then
    nasc := null;
  end;

  -- No Google vem "full_name"; separa em nome e sobrenome
  nome_google := regexp_split_to_array(coalesce(m ->> 'full_name', m ->> 'name', ''), '\s+');

  insert into public.perfis (id, nome, sobrenome, data_nascimento, receber_aniversario, marketing,
                             marketing_atualizado_em, termos_versao, termos_aceitos_em)
  values (
    new.id,
    left(coalesce(nullif(m ->> 'nome', ''), nome_google[1], ''), 80),
    left(coalesce(nullif(m ->> 'sobrenome', ''), array_to_string(nome_google[2:], ' '), ''), 120),
    nasc,
    nasc is not null,
    coalesce((m ->> 'marketing')::boolean, false),
    case when m ? 'marketing' then now() end,
    nullif(m ->> 'termos_versao', ''),
    case when m ? 'termos_versao' then now() end
  )
  on conflict (id) do nothing;

  -- Guarda a prova do aceite feito no cadastro por e-mail
  if m ? 'termos_versao' then
    insert into public.registros_consentimento (usuario_id, tipo, concedido, versao, texto, navegador)
    values (new.id, 'termos', true, m ->> 'termos_versao', m ->> 'termos_texto', m ->> 'navegador');
  end if;
  if m ? 'marketing' then
    insert into public.registros_consentimento (usuario_id, tipo, concedido, versao, texto, navegador)
    values (new.id, 'marketing', coalesce((m ->> 'marketing')::boolean, false), m ->> 'termos_versao', m ->> 'marketing_texto', m ->> 'navegador');
  end if;
  if nasc is not null then
    insert into public.registros_consentimento (usuario_id, tipo, concedido, versao, texto, navegador)
    values (new.id, 'aniversario', true, m ->> 'termos_versao', 'Informou a data de nascimento para receber mensagem de aniversário', m ->> 'navegador');
  end if;

  return new;
end;
$$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil();

-- 5) Excluir a própria conta (direito de eliminação — LGPD, art. 18)
create or replace function public.excluir_minha_conta()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'não autenticado';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;

-- 6) Lista de quem faz aniversário hoje (usada só pela função de e-mail, com a chave secreta)
create or replace function public.aniversariantes_de_hoje()
returns table (id uuid, email text, nome text)
language sql
security definer
set search_path = public
as $$
  select p.id, u.email::text, p.nome
  from public.perfis p
  join auth.users u on u.id = p.id
  where p.receber_aniversario
    and p.data_nascimento is not null
    and u.email_confirmed_at is not null
    and coalesce(p.ultimo_aniversario_ano, 0) < extract(year from (now() at time zone 'America/Sao_Paulo'))::int
    and (
      to_char(p.data_nascimento, 'MM-DD') = to_char(now() at time zone 'America/Sao_Paulo', 'MM-DD')
      -- quem nasceu em 29/02 recebe em 28/02 nos anos que não são bissextos
      or (to_char(p.data_nascimento, 'MM-DD') = '02-29'
          and to_char(now() at time zone 'America/Sao_Paulo', 'MM-DD') = '02-28'
          and not (extract(year from now())::int % 4 = 0 and (extract(year from now())::int % 100 <> 0 or extract(year from now())::int % 400 = 0)))
    );
$$;
revoke all on function public.aniversariantes_de_hoje() from public, anon, authenticated;
