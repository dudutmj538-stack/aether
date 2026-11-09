-- =========================================================
-- ÆTHER — Cancelamento automático de Pix não pago + controle de estoque
-- Cole tudo no Supabase: SQL Editor → New query → Run.
-- Pode rodar de novo sem problema. Rode DEPOIS do pedidos.sql e do pix.sql.
-- =========================================================

-- ─────────── 1) Cancelar sozinho os pedidos Pix não pagos em 24 horas ───────────
alter table public.pedidos add column if not exists cancelado_automatico boolean not null default false;

create or replace function public.cancelar_pedidos_nao_pagos()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  quantos int;
begin
  update public.pedidos
  set status = 'cancelado',
      cancelado_automatico = true,
      eventos = eventos || jsonb_build_array(jsonb_build_object(
        'data', now(), 'status', 'cancelado',
        'descricao', 'Cancelado: o pagamento não foi identificado em 24 horas',
        'cidade', null, 'uf', null
      )),
      atualizado_em = now()
  where status = 'recebido'
    and pagamento ilike 'pix%'
    and criado_em < now() - interval '24 hours';
  get diagnostics quantos = row_count;
  return quantos;
end;
$$;
revoke all on function public.cancelar_pedidos_nao_pagos() from public, anon, authenticated;

-- Roda a cada hora (no minuto 15)
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'aether-cancelar-nao-pagos';
select cron.schedule('aether-cancelar-nao-pagos', '15 * * * *', $$select public.cancelar_pedidos_nao_pagos();$$);


-- ─────────── 2) Estoque por peça e tamanho ───────────
-- Regra: peça/tamanho SEM linha nesta tabela = sem controle (pode vender à vontade).
--        Com linha = vende até a quantidade; com 0 aparece "esgotado" no site.
-- produto_id = número da peça no site (o mesmo do carrinho, a partir de 201).
create table if not exists public.estoque (
  produto_id     int  not null,
  tamanho        text not null,
  quantidade     int  not null default 0 check (quantidade >= 0),
  atualizado_em  timestamptz not null default now(),
  primary key (produto_id, tamanho)
);

alter table public.estoque enable row level security;

-- Todo mundo pode VER o estoque (para o site mostrar "esgotado"); ninguém do site altera
drop policy if exists "estoque: ler" on public.estoque;
create policy "estoque: ler" on public.estoque for select using (true);
revoke insert, update, delete on public.estoque from anon, authenticated;
grant select on public.estoque to anon, authenticated;


-- ─────────── 3) Confirmação do Pix (substitui a do pix.sql) ───────────
-- Agora também: reativa pedido cancelado automaticamente que acabou sendo pago,
-- e baixa o estoque das peças pagas.
create or replace function public.confirmar_pagamento_pix(p_numero text, p_pagamento_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_itens jsonb;
begin
  update public.pedidos
  set status = 'pago',
      cancelado_automatico = false,
      pagamento_id = p_pagamento_id,
      eventos = eventos || jsonb_build_array(jsonb_build_object(
        'data', now(), 'status', 'pago', 'descricao', 'Pagamento confirmado (Pix)', 'cidade', null, 'uf', null
      )),
      atualizado_em = now()
  where numero = p_numero
    and (status = 'recebido' or (status = 'cancelado' and cancelado_automatico))
  returning itens into v_itens;

  if v_itens is null then
    return false;
  end if;

  -- Baixa o estoque (só das peças/tamanhos que têm controle)
  update public.estoque e
  set quantidade = greatest(0, e.quantidade - coalesce((i ->> 'qtd')::int, 0)),
      atualizado_em = now()
  from jsonb_array_elements(v_itens) i
  where (i ->> 'id') ~ '^[0-9]+$'
    and e.produto_id = (i ->> 'id')::int
    and e.tamanho = (i ->> 'tamanho');

  return true;
end;
$$;
revoke all on function public.confirmar_pagamento_pix(text, text) from public, anon, authenticated;
grant execute on function public.confirmar_pagamento_pix(text, text) to service_role;
