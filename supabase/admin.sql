-- =========================================================
-- ÆTHER — Painel de administração (admin.html)
-- Cole tudo no Supabase: SQL Editor → New query → Run.
-- Pode rodar de novo sem problema. Rode DEPOIS de schema.sql, pedidos.sql,
-- pix.sql e melhorias.sql.
-- ►► Antes, crie o usuário adm@aether-painel.com (veja a parte 7, no fim).
-- =========================================================

-- ─────────── 1) Quem é administrador ───────────
create table if not exists public.admins (
  usuario_id  uuid primary key references auth.users (id) on delete cascade,
  criado_em   timestamptz not null default now()
);
alter table public.admins enable row level security;
-- Sem políticas: ninguém lê ou altera esta tabela pelo site; só pelo SQL Editor
revoke all on public.admins from anon, authenticated;

create or replace function public.eh_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where usuario_id = auth.uid());
$$;
revoke all on function public.eh_admin() from public;
-- Visitantes também executam (as regras de leitura de produtos usam esta checagem); para eles dá sempre "não"
grant execute on function public.eh_admin() to anon, authenticated;


-- ─────────── 2) Pedidos: o administrador vê todos e atualiza a entrega ───────────
alter table public.pedidos add column if not exists telefone text;
alter table public.pedidos add column if not exists cpf text;

drop policy if exists "pedidos: admin lê todos" on public.pedidos;
create policy "pedidos: admin lê todos" on public.pedidos
  for select using (public.eh_admin());

-- Baixa ou devolve estoque das peças de um pedido (sinal: -1 baixa, +1 devolve)
create or replace function public.mover_estoque_do_pedido(p_itens jsonb, p_sinal int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.estoque e
  set quantidade = greatest(0, e.quantidade + p_sinal * coalesce((i ->> 'qtd')::int, 0)),
      atualizado_em = now()
  from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) i
  where (i ->> 'id') ~ '^[0-9]+$'
    and e.produto_id = (i ->> 'id')::int
    and e.tamanho = (i ->> 'tamanho');
end;
$$;
revoke all on function public.mover_estoque_do_pedido(jsonb, int) from public, anon, authenticated;

create or replace function public.admin_atualizar_pedido(
  p_numero text,
  p_status text,
  p_descricao text default null,
  p_cidade text default null,
  p_uf text default null,
  p_transportadora text default null,
  p_codigo text default null
)
returns public.pedidos
language plpgsql
security definer
set search_path = public
as $$
declare
  antigo public.pedidos;
  novo public.pedidos;
  nomes jsonb := '{"recebido":"Pedido recebido","pago":"Pagamento confirmado","separacao":"Em separação","enviado":"Pedido enviado","em_transito":"Em trânsito","saiu_entrega":"Saiu para entrega","entregue":"Pedido entregue","cancelado":"Pedido cancelado"}';
begin
  if not public.eh_admin() then
    raise exception 'Sem permissão';
  end if;
  if not (nomes ? p_status) then
    raise exception 'Situação inválida: %', p_status;
  end if;

  select * into antigo from public.pedidos where numero = p_numero for update;
  if not found then
    raise exception 'Pedido % não encontrado', p_numero;
  end if;

  update public.pedidos
  set status = p_status,
      cancelado_automatico = false,
      transportadora = coalesce(nullif(trim(p_transportadora), ''), transportadora),
      codigo_rastreio = coalesce(nullif(upper(trim(p_codigo)), ''), codigo_rastreio),
      eventos = eventos || jsonb_build_array(jsonb_build_object(
        'data', now(),
        'status', p_status,
        'descricao', coalesce(nullif(trim(p_descricao), ''), nomes ->> p_status),
        'cidade', nullif(trim(p_cidade), ''),
        'uf', nullif(upper(trim(p_uf)), '')
      )),
      atualizado_em = now()
  where numero = p_numero
  returning * into novo;

  -- Estoque: baixa quando o pagamento é confirmado à mão; devolve quando um pedido pago é cancelado
  if antigo.status in ('recebido', 'cancelado') and p_status not in ('recebido', 'cancelado') then
    perform public.mover_estoque_do_pedido(antigo.itens, -1);
  elsif antigo.status not in ('recebido', 'cancelado') and p_status = 'cancelado' then
    perform public.mover_estoque_do_pedido(antigo.itens, 1);
  end if;

  return novo;
end;
$$;
revoke all on function public.admin_atualizar_pedido(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_atualizar_pedido(text, text, text, text, text, text, text) to authenticated;


-- ─────────── 3) Clientes (com e-mail, que fica protegido no Supabase Auth) ───────────
drop policy if exists "perfil: admin lê" on public.perfis;
create policy "perfil: admin lê" on public.perfis
  for select using (public.eh_admin());

create or replace function public.admin_clientes()
returns table (
  id uuid,
  email text,
  nome text,
  sobrenome text,
  data_nascimento date,
  marketing boolean,
  cadastrado_em timestamptz,
  ultimo_acesso timestamptz,
  pedidos bigint,
  total_gasto numeric,
  ultimo_pedido timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.eh_admin() then
    raise exception 'Sem permissão';
  end if;
  return query
    select u.id,
           u.email::text,
           coalesce(p.nome, ''),
           coalesce(p.sobrenome, ''),
           p.data_nascimento,
           coalesce(p.marketing, false),
           u.created_at,
           u.last_sign_in_at,
           coalesce(x.qtd, 0),
           coalesce(x.gasto, 0),
           x.ultimo
    from auth.users u
    left join public.perfis p on p.id = u.id
    left join lateral (
      select count(*) as qtd,
             sum(o.total) filter (where o.status not in ('recebido', 'cancelado')) as gasto,
             max(o.criado_em) as ultimo
      from public.pedidos o
      where o.usuario_id = u.id
    ) x on true
    -- A conta do painel (adm) não é cliente
    where not exists (select 1 from public.admins a where a.usuario_id = u.id)
    order by u.created_at desc;
end;
$$;
revoke all on function public.admin_clientes() from public, anon;
grant execute on function public.admin_clientes() to authenticated;


-- ─────────── 4) Estoque: o administrador soma, tira ou define ───────────
-- p_quantidade null = tira o controle (a peça volta a vender sem limite)
create or replace function public.admin_definir_estoque(p_produto int, p_tamanho text, p_quantidade int)
returns int
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.eh_admin() then
    raise exception 'Sem permissão';
  end if;
  if p_quantidade is null then
    delete from public.estoque where produto_id = p_produto and tamanho = p_tamanho;
    return null;
  end if;
  insert into public.estoque (produto_id, tamanho, quantidade, atualizado_em)
  values (p_produto, p_tamanho, greatest(0, p_quantidade), now())
  on conflict (produto_id, tamanho) do update
    set quantidade = greatest(0, excluded.quantidade), atualizado_em = now();
  return greatest(0, p_quantidade);
end;
$$;
revoke all on function public.admin_definir_estoque(int, text, int) from public, anon;
grant execute on function public.admin_definir_estoque(int, text, int) to authenticated;

-- Soma (ou tira, com número negativo) sem risco de dois aparelhos se atropelarem
create or replace function public.admin_somar_estoque(p_produto int, p_tamanho text, p_delta int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  resultado int;
begin
  if not public.eh_admin() then
    raise exception 'Sem permissão';
  end if;
  insert into public.estoque (produto_id, tamanho, quantidade, atualizado_em)
  values (p_produto, p_tamanho, greatest(0, p_delta), now())
  on conflict (produto_id, tamanho) do update
    set quantidade = greatest(0, public.estoque.quantidade + p_delta), atualizado_em = now()
  returning quantidade into resultado;
  return resultado;
end;
$$;
revoke all on function public.admin_somar_estoque(int, text, int) from public, anon;
grant execute on function public.admin_somar_estoque(int, text, int) to authenticated;


-- ─────────── 5) Produtos novos (cadastrados pelo painel, aparecem no site) ───────────
-- Os números começam em 100001 para nunca coincidir com os do catálogo fixo (201 em diante)
create table if not exists public.produtos (
  id             bigint generated by default as identity (start with 100001) primary key,
  categoria      text not null,
  modelo         text not null check (char_length(modelo) between 2 and 120),
  cor            text not null check (char_length(cor) between 1 and 40),
  cor_hex        text not null default '#141414' check (cor_hex ~ '^#[0-9a-fA-F]{6}$'),
  preco          numeric(10,2) not null check (preco > 0),
  preco_antigo   numeric(10,2) check (preco_antigo is null or preco_antigo > preco),
  fotos          text[] not null default '{}',
  descricao      text not null default '' check (char_length(descricao) <= 400),
  grupo          text not null default '' check (grupo in ('', 'novo', 'mais', 'promo')),
  tamanhos       text[] not null default '{}',
  ativo          boolean not null default true,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);
alter table public.produtos enable row level security;

drop policy if exists "produtos: ler os ativos" on public.produtos;
create policy "produtos: ler os ativos" on public.produtos
  for select using (ativo or public.eh_admin());
drop policy if exists "produtos: admin cria" on public.produtos;
create policy "produtos: admin cria" on public.produtos
  for insert with check (public.eh_admin());
drop policy if exists "produtos: admin altera" on public.produtos;
create policy "produtos: admin altera" on public.produtos
  for update using (public.eh_admin()) with check (public.eh_admin());
drop policy if exists "produtos: admin apaga" on public.produtos;
create policy "produtos: admin apaga" on public.produtos
  for delete using (public.eh_admin());

grant select on public.produtos to anon, authenticated;
grant insert, update, delete on public.produtos to authenticated;


-- ─────────── 6) Fotos dos produtos (Supabase Storage, pasta pública "produtos") ───────────
insert into storage.buckets (id, name, public)
values ('produtos', 'produtos', true)
on conflict (id) do update set public = true;

drop policy if exists "fotos de produtos: admin envia" on storage.objects;
create policy "fotos de produtos: admin envia" on storage.objects
  for insert to authenticated with check (bucket_id = 'produtos' and public.eh_admin());
drop policy if exists "fotos de produtos: admin altera" on storage.objects;
create policy "fotos de produtos: admin altera" on storage.objects
  for update to authenticated using (bucket_id = 'produtos' and public.eh_admin());
drop policy if exists "fotos de produtos: admin apaga" on storage.objects;
create policy "fotos de produtos: admin apaga" on storage.objects
  for delete to authenticated using (bucket_id = 'produtos' and public.eh_admin());


-- ─────────── 7) ►► Quem entra no painel: SÓ o usuário "adm" ───────────
-- ANTES de rodar, crie o usuário em: Authentication → Users → Add user → Create new user
--   E-mail: adm@aether-painel.com   (domínio fictício: no painel você digita só "adm")
--   Senha:  a senha do painel (o Supabase exige no mínimo 6 caracteres)
--   Marque "Auto Confirm User"
-- Tira qualquer outro administrador e deixa só o "adm"
delete from public.admins
where usuario_id not in (select id from auth.users where lower(email) = 'adm@aether-painel.com');

insert into public.admins (usuario_id)
select id from auth.users where lower(email) = 'adm@aether-painel.com'
on conflict (usuario_id) do nothing;

-- Confere: deve mostrar 1 linha com adm@aether-painel.com
select u.email as administrador from public.admins a join auth.users u on u.id = a.usuario_id;
