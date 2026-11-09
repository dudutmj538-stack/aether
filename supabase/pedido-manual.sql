-- =========================================================
-- ÆTHER — Venda manual pelo painel (venda feita na hora, na loja)
-- Cole tudo no Supabase: SQL Editor → New query → Run.
-- Pode rodar de novo sem problema. Rode DEPOIS de admin.sql.
-- =========================================================

-- Venda de balcão não tem conta no site nem e-mail
alter table public.pedidos alter column usuario_id drop not null;
alter table public.pedidos alter column email set default '';
-- Dados que a venda manual guarda
alter table public.pedidos add column if not exists data_nascimento date;
alter table public.pedidos add column if not exists pagamentos jsonb not null default '[]'::jsonb; -- [{forma, valor}]
alter table public.pedidos add column if not exists origem text not null default 'site';             -- 'site' | 'loja'
alter table public.pedidos add column if not exists observacao text;

-- Cria a venda já como ENTREGUE, com as formas de pagamento (1 ou 2), e baixa o estoque.
-- p_itens:      [{ id, nome, cor, tamanho, qtd, preco, img }]
-- p_pagamentos: [{ forma, valor }]  (a soma precisa bater com o total)
create or replace function public.admin_criar_venda_manual(
  p_nome        text,
  p_telefone    text,
  p_nascimento  date,
  p_itens       jsonb,
  p_pagamentos  jsonb,
  p_desconto    numeric default 0,
  p_observacao  text default null
)
returns public.pedidos
language plpgsql
security definer
set search_path = public
as $$
declare
  formas      text[] := array['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Transferência', 'Outro'];
  v_nome      text := trim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  v_tel       text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  v_desconto  numeric := round(coalesce(p_desconto, 0), 2);
  v_subtotal  numeric := 0;
  v_total     numeric;
  v_pago      numeric := 0;
  v_itens     jsonb := '[]'::jsonb;
  v_texto     text := '';
  v_numero    text;
  item        jsonb;
  pag         jsonb;
  v_qtd       int;
  v_preco     numeric;
  novo        public.pedidos;
begin
  if not public.eh_admin() then
    raise exception 'Sem permissão';
  end if;
  if char_length(v_nome) < 2 or char_length(v_nome) > 120 then
    raise exception 'Informe o nome do cliente';
  end if;
  if v_tel <> '' and char_length(v_tel) not in (10, 11) then
    raise exception 'Celular inválido (use DDD + número)';
  end if;
  if p_nascimento is not null and (p_nascimento > current_date or p_nascimento < date '1900-01-01') then
    raise exception 'Data de aniversário inválida';
  end if;

  -- Peças
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 or jsonb_array_length(p_itens) > 50 then
    raise exception 'Adicione pelo menos uma peça';
  end if;
  for item in select * from jsonb_array_elements(p_itens) loop
    v_qtd := coalesce((item ->> 'qtd')::int, 0);
    v_preco := round(coalesce((item ->> 'preco')::numeric, -1), 2);
    if v_qtd < 1 or v_qtd > 99 then raise exception 'Quantidade inválida em %', item ->> 'nome'; end if;
    if v_preco < 0 then raise exception 'Preço inválido em %', item ->> 'nome'; end if;
    if char_length(coalesce(item ->> 'nome', '')) < 1 then raise exception 'Peça sem nome'; end if;
    v_subtotal := v_subtotal + v_qtd * v_preco;
    v_itens := v_itens || jsonb_build_array(jsonb_build_object(
      'id', item -> 'id',
      'nome', left(item ->> 'nome', 160),
      'cor', left(coalesce(item ->> 'cor', ''), 40),
      'tamanho', left(coalesce(item ->> 'tamanho', ''), 10),
      'qtd', v_qtd,
      'preco', v_preco,
      'img', left(coalesce(item ->> 'img', ''), 500)
    ));
  end loop;

  if v_desconto < 0 or v_desconto > v_subtotal then
    raise exception 'Desconto inválido';
  end if;
  v_total := v_subtotal - v_desconto;

  -- Pagamento: 1 ou 2 formas, somando o total
  if p_pagamentos is null or jsonb_typeof(p_pagamentos) <> 'array' or jsonb_array_length(p_pagamentos) not between 1 and 2 then
    raise exception 'Informe 1 ou 2 formas de pagamento';
  end if;
  for pag in select * from jsonb_array_elements(p_pagamentos) loop
    if not ((pag ->> 'forma') = any (formas)) then
      raise exception 'Forma de pagamento inválida: %', pag ->> 'forma';
    end if;
    if round(coalesce((pag ->> 'valor')::numeric, 0), 2) <= 0 and v_total > 0 then
      raise exception 'Valor inválido em %', pag ->> 'forma';
    end if;
    v_pago := v_pago + round(coalesce((pag ->> 'valor')::numeric, 0), 2);
    v_texto := v_texto || case when v_texto = '' then '' else ' + ' end
      || (pag ->> 'forma') || ' R$ ' || translate(to_char(round(coalesce((pag ->> 'valor')::numeric, 0), 2), 'FM999,999,990.00'), ',.', '.,');
  end loop;
  if abs(v_pago - v_total) > 0.009 then
    raise exception 'Os pagamentos somam R$ % mas o total é R$ %', v_pago, v_total;
  end if;

  -- Número no mesmo formato do site (#AE + 8 dígitos), sem repetir
  loop
    v_numero := '#AE' || lpad((floor(random() * 100000000))::bigint::text, 8, '0');
    exit when not exists (select 1 from public.pedidos where numero = v_numero);
  end loop;

  insert into public.pedidos (numero, usuario_id, email, nome, telefone, data_nascimento, itens,
                              subtotal, frete, desconto, total, pagamento, pagamentos,
                              frete_tipo, prazo, entrega, origem, observacao)
  values (v_numero, null, '', v_nome, nullif(v_tel, ''), p_nascimento, v_itens,
          v_subtotal, 0, v_desconto, v_total, v_texto, p_pagamentos,
          'Venda na loja', '', '{}'::jsonb, 'loja', nullif(left(trim(coalesce(p_observacao, '')), 400), ''));

  -- O gatilho de criação registrou "Pedido recebido"; a venda na loja já sai paga e entregue
  update public.pedidos
  set status = 'entregue',
      eventos = eventos || jsonb_build_array(
        jsonb_build_object('data', now(), 'status', 'pago', 'descricao', 'Pagamento: ' || v_texto, 'cidade', null, 'uf', null),
        jsonb_build_object('data', now(), 'status', 'entregue', 'descricao', 'Venda na loja: entregue na hora', 'cidade', null, 'uf', null)
      ),
      atualizado_em = now()
  where numero = v_numero
  returning * into novo;

  -- Baixa o estoque das peças vendidas (só as que têm controle de estoque)
  perform public.mover_estoque_do_pedido(v_itens, -1);

  return novo;
end;
$$;
revoke all on function public.admin_criar_venda_manual(text, text, date, jsonb, jsonb, numeric, text) from public, anon;
grant execute on function public.admin_criar_venda_manual(text, text, date, jsonb, jsonb, numeric, text) to authenticated;
