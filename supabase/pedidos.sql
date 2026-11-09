-- =========================================================
-- ÆTHER — Pedidos e rastreio
-- Cole tudo no Supabase: SQL Editor → New query → Run.
-- Pode rodar de novo sem problema.
-- =========================================================

create table if not exists public.pedidos (
  id               uuid primary key default gen_random_uuid(),
  numero           text not null unique,
  usuario_id       uuid not null references auth.users (id) on delete cascade,
  email            text not null,
  nome             text not null,
  itens            jsonb not null default '[]'::jsonb,   -- [{nome, cor, tamanho, qtd, preco, img}]
  subtotal         numeric(10,2) not null default 0,
  frete            numeric(10,2) not null default 0,
  desconto         numeric(10,2) not null default 0,
  total            numeric(10,2) not null default 0,
  pagamento        text not null default '',
  frete_tipo       text not null default '',
  prazo            text not null default '',
  entrega          jsonb not null default '{}'::jsonb,   -- {cep, endereco, numero, complemento, bairro, cidade, uf}
  status           text not null default 'recebido',
  transportadora   text,
  codigo_rastreio  text,
  eventos          jsonb not null default '[]'::jsonb,   -- [{data, status, descricao, cidade, uf}]
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  constraint status_valido check (status in ('recebido','pago','separacao','enviado','em_transito','saiu_entrega','entregue','cancelado'))
);
create index if not exists pedidos_usuario_idx on public.pedidos (usuario_id, criado_em desc);

alter table public.pedidos enable row level security;

-- O cliente vê só os próprios pedidos
drop policy if exists "pedidos: ler os próprios" on public.pedidos;
create policy "pedidos: ler os próprios" on public.pedidos
  for select using (auth.uid() = usuario_id);

-- O cliente só cria pedido no próprio nome e sempre começando como "recebido"
drop policy if exists "pedidos: criar o próprio" on public.pedidos;
create policy "pedidos: criar o próprio" on public.pedidos
  for insert with check (auth.uid() = usuario_id and status = 'recebido' and codigo_rastreio is null);

-- Ninguém do site altera ou apaga pedido: só você, pelo painel/SQL
revoke update, delete on public.pedidos from anon, authenticated;
grant select, insert on public.pedidos to authenticated;

-- Ao criar: primeiro evento da linha do tempo, com a data do servidor
create or replace function public.pedido_ao_criar()
returns trigger
language plpgsql
as $$
begin
  new.criado_em := now();
  new.atualizado_em := now();
  new.eventos := jsonb_build_array(jsonb_build_object(
    'data', now(),
    'status', 'recebido',
    'descricao', 'Pedido recebido',
    'cidade', null,
    'uf', null
  ));
  return new;
end;
$$;

drop trigger if exists pedido_ao_criar on public.pedidos;
create trigger pedido_ao_criar
  before insert on public.pedidos
  for each row execute function public.pedido_ao_criar();

-- =========================================================
-- PARA VOCÊ ATUALIZAR UM PEDIDO (rode no SQL Editor)
--
-- Exemplos:
--   select atualizar_pedido('#AE123456', 'pago', 'Pagamento confirmado');
--   select atualizar_pedido('#AE123456', 'separacao', 'Pedido em separação', 'São Paulo', 'SP');
--   select atualizar_pedido('#AE123456', 'enviado', 'Pedido enviado', 'São Paulo', 'SP', 'Correios', 'AB123456789BR');
--   select atualizar_pedido('#AE123456', 'em_transito', 'Em trânsito para a unidade de destino', 'Curitiba', 'PR');
--   select atualizar_pedido('#AE123456', 'saiu_entrega', 'Saiu para entrega', 'Curitiba', 'PR');
--   select atualizar_pedido('#AE123456', 'entregue', 'Pedido entregue', 'Curitiba', 'PR');
--
-- Status possíveis: recebido, pago, separacao, enviado, em_transito, saiu_entrega, entregue, cancelado
-- =========================================================
create or replace function public.atualizar_pedido(
  p_numero text,
  p_status text,
  p_descricao text,
  p_cidade text default null,
  p_uf text default null,
  p_transportadora text default null,
  p_codigo text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  achou int;
begin
  update public.pedidos
  set status = p_status,
      transportadora = coalesce(p_transportadora, transportadora),
      codigo_rastreio = coalesce(p_codigo, codigo_rastreio),
      eventos = eventos || jsonb_build_array(jsonb_build_object(
        'data', now(), 'status', p_status, 'descricao', p_descricao, 'cidade', p_cidade, 'uf', upper(p_uf)
      )),
      atualizado_em = now()
  where numero = p_numero;
  get diagnostics achou = row_count;
  if achou = 0 then
    return 'Pedido ' || p_numero || ' não encontrado.';
  end if;
  return 'Pedido ' || p_numero || ' atualizado para: ' || p_status;
end;
$$;
-- Só você (pelo painel do Supabase) pode usar esta função; o site não
revoke all on function public.atualizar_pedido(text, text, text, text, text, text, text) from public, anon, authenticated;
