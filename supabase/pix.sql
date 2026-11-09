-- =========================================================
-- ÆTHER — Pix com confirmação automática (Mercado Pago)
-- Cole tudo no Supabase: SQL Editor → New query → Run.
-- Pode rodar de novo sem problema. Rode DEPOIS do pedidos.sql.
-- =========================================================

-- Guarda o número do pagamento do Mercado Pago no pedido
alter table public.pedidos add column if not exists pagamento_id text;

-- Marca o pedido como "Pagamento confirmado".
-- Só o servidor da loja (chave secreta) usa: o site e os clientes não.
create or replace function public.confirmar_pagamento_pix(p_numero text, p_pagamento_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  achou int;
begin
  update public.pedidos
  set status = 'pago',
      pagamento_id = p_pagamento_id,
      eventos = eventos || jsonb_build_array(jsonb_build_object(
        'data', now(), 'status', 'pago', 'descricao', 'Pagamento confirmado (Pix)', 'cidade', null, 'uf', null
      )),
      atualizado_em = now()
  where numero = p_numero
    and status = 'recebido';
  get diagnostics achou = row_count;
  return achou > 0;
end;
$$;

revoke all on function public.confirmar_pagamento_pix(text, text) from public, anon, authenticated;
grant execute on function public.confirmar_pagamento_pix(text, text) to service_role;
