/* =========================================================
   ÆTHER — Painel: venda manual (feita na hora, na loja)
   Cliente (nome, celular, aniversário), peças, cupom (10/15/20%) e pagamento
   em 1 ou 2 formas. Salva pela função admin_criar_venda_manual
   (supabase/pedido-manual.sql): o pedido nasce ENTREGUE e o estoque baixa.
   ========================================================= */
(function () {
  'use strict';
  const A = window.ADM;
  const { $, $$, escapar, brl, estado, toast } = A;

  const FORMAS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Transferência', 'Outro'];
  const CUPONS = [
    { pct: 0, nome: 'Sem cupom' },
    { pct: 10, nome: '10% off' },
    { pct: 15, nome: '15% off' },
    { pct: 20, nome: '20% off' }
  ];
  const centavos = (n) => Math.round(n * 100) / 100;
  /** "1.299,90" | "1299,90" | "1299.90" → número; vazio → 0; inválido → NaN */
  const lerValor = (texto) => {
    const t = String(texto || '').replace(/^\s*R\$\s*/i, '').trim();
    if (!t) return 0;
    let limpo;
    if (t.includes(',')) limpo = t.replace(/\./g, '').replace(',', '.');      // 1.299,90 · 199,9
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) limpo = t.replace(/\./g, '');     // 20.000 = vinte mil
    else limpo = t;                                                           // 1299.90 · 1299
    if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return NaN;
    return centavos(Number(limpo));
  };
  const valorTexto = (n) => (Number.isFinite(n) ? n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

  let itens = []; // [{ chave, id, nome, cor, tamanho, tamanhos, qtd, preco, img }]
  let contador = 0;

  /* ─────────── Contas ─────────── */
  const subtotal = () => centavos(itens.reduce((s, i) => s + (Number(i.qtd) || 0) * (Number.isFinite(i.preco) ? i.preco : 0), 0));
  /** Cupom escolhido (0, 10, 15 ou 20%) — o desconto é calculado, não digitado */
  const cupomPct = () => { const r = $('input[name="ad-v-cupom"]:checked'); const n = r ? Number(r.value) : 0; return CUPONS.some((c) => c.pct === n) ? n : 0; };
  const desconto = () => centavos(subtotal() * cupomPct() / 100);
  const total = () => centavos(Math.max(0, subtotal() - desconto()));
  const juntar = () => $('#ad-v-juntar').checked;

  /* ─────────── Abrir o formulário ─────────── */
  function abrir() {
    itens = [];
    A.abrirGaveta('Nova venda na loja', `
      <form class="ad-form" id="ad-form-venda" novalidate>
        <p class="ad-ajuda"><i data-lucide="store"></i> <span>Venda feita na hora: o pedido já fica como <strong>Entregue</strong> e as peças saem do estoque.</span></p>

        <section class="ad-bloco">
          <h3><i data-lucide="user-round"></i> Cliente</h3>
          <label class="ad-campo"><span>Nome</span><input type="text" id="ad-v-nome" maxlength="120" autocomplete="off" placeholder="Nome e sobrenome"></label>
          <div class="ad-campo__duplo ad-campo__duplo--meio">
            <label class="ad-campo"><span>Celular</span><input type="tel" id="ad-v-tel" inputmode="tel" maxlength="16" autocomplete="off" placeholder="(11) 98888-7777"></label>
            <label class="ad-campo"><span>Aniversário</span><input type="date" id="ad-v-nasc" max="${new Date().toISOString().slice(0, 10)}"></label>
          </div>
        </section>

        <section class="ad-bloco">
          <h3><i data-lucide="shopping-bag"></i> Peças</h3>
          <label class="ad-busca ad-busca--cheia"><i data-lucide="search"></i><input type="search" id="ad-v-busca" autocomplete="off" placeholder="Buscar peça por nome, cor ou nº"></label>
          <div class="ad-v-resultados" id="ad-v-resultados"></div>
          <ul class="ad-v-itens" id="ad-v-itens"></ul>
          <div class="ad-campo"><span>Cupom de desconto</span>
            <div class="ad-escolha ad-v-cupons" role="radiogroup" aria-label="Cupom de desconto">
              ${CUPONS.map((c) => `<label class="ad-escolha__op"><input type="radio" name="ad-v-cupom" value="${c.pct}"${c.pct === 0 ? ' checked' : ''}><span>${escapar(c.nome)}</span></label>`).join('')}
            </div>
          </div>
          <dl class="ad-totais" id="ad-v-totais"></dl>
        </section>

        <section class="ad-bloco">
          <h3><i data-lucide="wallet"></i> Pagamento</h3>
          <div class="ad-v-pag">
            <label class="ad-campo"><span>Forma</span><select id="ad-v-forma1">${FORMAS.map((f) => `<option>${f}</option>`).join('')}</select></label>
            <label class="ad-campo"><span>Valor (R$)</span><input type="text" inputmode="decimal" id="ad-v-valor1" readonly></label>
          </div>
          <label class="ad-alternar"><input type="checkbox" id="ad-v-juntar"><span></span> Juntar 2 formas de pagamento</label>
          <div class="ad-v-pag" id="ad-v-pag2" hidden>
            <label class="ad-campo"><span>2ª forma</span><select id="ad-v-forma2">${FORMAS.map((f, i) => `<option${i === 1 ? ' selected' : ''}>${f}</option>`).join('')}</select></label>
            <label class="ad-campo"><span>Valor (R$)</span><input type="text" id="ad-v-valor2" readonly tabindex="-1"></label>
          </div>
          <p class="ad-dica" id="ad-v-pag-dica"></p>
        </section>

        <label class="ad-campo"><span>Observação <small>opcional</small></span><textarea id="ad-v-obs" maxlength="400" rows="2" placeholder="Ex.: ajuste na barra da calça"></textarea></label>

        <p class="ad-erro" id="ad-v-erro" role="alert"></p>
        <div class="ad-form__botoes ad-form__botoes--fixos">
          <button type="button" class="ad-btn" data-fechar-gaveta>Cancelar</button>
          <button type="submit" class="ad-btn ad-btn--forte" id="ad-v-salvar"><i data-lucide="check"></i> Registrar venda</button>
        </div>
      </form>`);

    desenharItens();
    desenharResultados();
    $('#ad-v-busca').addEventListener('input', desenharResultados);
    $('#ad-v-valor1').addEventListener('input', atualizarContas);
    $('#ad-v-forma1').addEventListener('change', atualizarContas);
    $('#ad-v-forma2').addEventListener('change', atualizarContas);
    $('#ad-v-juntar').addEventListener('change', () => {
      $('#ad-v-pag2').hidden = !juntar();
      $('#ad-v-valor1').readOnly = !juntar();
      if (juntar()) { $('#ad-v-valor1').value = ''; $('#ad-v-valor1').focus(); }
      atualizarContas();
    });
    $('#ad-v-tel').addEventListener('input', (e) => { e.target.value = mascaraTelefone(e.target.value); });
    $$('input[name="ad-v-cupom"]').forEach((r) => r.addEventListener('change', atualizarContas));
    $('#ad-v-resultados').addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-v-add]') : null;
      if (b) adicionarProduto(Number(b.dataset.vAdd));
    });
    const lista = $('#ad-v-itens');
    lista.addEventListener('input', aoEditarItem);
    lista.addEventListener('change', aoEditarItem);
    lista.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-v-tirar]') : null;
      if (!b) return;
      itens = itens.filter((i) => i.chave !== Number(b.dataset.vTirar));
      desenharItens();
    });
    $('#ad-form-venda').addEventListener('submit', salvar);
    setTimeout(() => $('#ad-v-nome').focus(), 300);
  }

  const mascaraTelefone = (v) => {
    const d = A.soDigitos(v).slice(0, 11);
    if (d.length <= 2) return d.length ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  };

  /* ─────────── Buscar e adicionar peças ─────────── */
  function desenharResultados() {
    const caixa = $('#ad-v-resultados');
    const busca = $('#ad-v-busca').value.trim();
    if (!busca) { caixa.innerHTML = ''; return; }
    const achados = A.todosProdutos()
      .filter((p) => p.origem === 'fixo' || p.ativo !== false)
      .filter((p) => A.combinaBusca(busca, [p.nome, p.modelo, p.cor, p.categoria, p.id]))
      .slice(0, 8);
    caixa.innerHTML = achados.length
      ? achados.map((p) => `
        <button type="button" class="ad-v-achado" data-v-add="${p.id}">
          ${p.foto ? `<img src="${escapar(p.foto)}" alt="" width="40" height="50" loading="lazy">` : '<span class="ad-itens__sem"></span>'}
          <span><strong>${escapar(p.nome)}</strong><small>nº ${p.id} · ${brl(p.preco)}</small></span>
          <i data-lucide="plus"></i>
        </button>`).join('')
      : '<p class="ad-dica">Nenhuma peça encontrada. Tente pelo nº, pelo nome ou pela cor.</p>';
    A.icones();
  }

  function adicionarProduto(id) {
    const p = A.produtoPorId(id);
    if (!p) return;
    itens.push({
      chave: ++contador, id: p.id, nome: p.modelo || p.nome, cor: p.cor || '', tamanho: p.tamanhos.length === 1 ? p.tamanhos[0] : '',
      tamanhos: p.tamanhos.slice(), qtd: 1, preco: p.preco, img: p.foto || ''
    });
    $('#ad-v-busca').value = '';
    desenharResultados();
    desenharItens();
    const sel = $$('[data-v-tam]');
    if (sel.length && !itens[itens.length - 1].tamanho) sel[sel.length - 1].focus();
  }

  const estoqueDe = (id, t) => estado.estoque.get(`${id}|${t}`);

  function desenharItens() {
    const lista = $('#ad-v-itens');
    lista.innerHTML = itens.length ? itens.map((i) => `
      <li class="ad-v-item" data-v-item="${i.chave}">
        ${i.img ? `<img src="${escapar(i.img)}" alt="" width="44" height="55">` : '<span class="ad-itens__sem"></span>'}
        <div class="ad-v-item__campos">
          <strong>${escapar(i.nome)}${i.cor ? ` <small>${escapar(i.cor)}</small>` : ''}</strong>
        </div>
        <button type="button" class="ad-icone ad-icone--mini" data-v-tirar="${i.chave}" aria-label="Tirar ${escapar(i.nome || 'peça')}"><i data-lucide="x"></i></button>
        <div class="ad-v-item__linha">
          <label><span>Tamanho</span>
            <select data-v-tam>
              <option value="">Escolha</option>
              ${i.tamanhos.map((t) => {
                const q = estoqueDe(i.id, t);
                return `<option value="${escapar(t)}"${t === i.tamanho ? ' selected' : ''}>${escapar(t)}${q === undefined ? '' : ` (${q})`}</option>`;
              }).join('')}
            </select>
          </label>
          <label><span>Qtd.</span><input type="number" data-v-qtd min="1" max="99" inputmode="numeric" value="${i.qtd}"></label>
          <label><span>Preço un. (R$)</span><input type="text" data-v-preco inputmode="decimal" value="${escapar(valorTexto(i.preco))}" placeholder="0,00"></label>
        </div>
        <small class="ad-v-item__aviso" data-v-aviso></small>
      </li>`).join('') : '<li class="ad-dica">Nenhuma peça ainda. Busque acima e toque para adicionar.</li>';
    A.icones();
    itens.forEach(avisoEstoque);
    atualizarContas();
  }

  /** Avisa (sem bloquear) quando a venda passa do estoque registrado */
  function avisoEstoque(i) {
    const li = $(`[data-v-item="${i.chave}"]`);
    const aviso = li && $('[data-v-aviso]', li);
    if (!aviso) return;
    const q = i.id && i.tamanho ? estoqueDe(i.id, i.tamanho) : undefined;
    aviso.textContent = q !== undefined && i.qtd > q ? `Atenção: o estoque registrado do ${i.tamanho} é ${q}.` : '';
  }

  function aoEditarItem(e) {
    const alvo = e.target instanceof Element ? e.target : null;
    const li = alvo && alvo.closest('[data-v-item]');
    if (!li) return;
    const i = itens.find((x) => x.chave === Number(li.dataset.vItem));
    if (!i) return;
    if (alvo.matches('[data-v-tam]')) i.tamanho = alvo.value.trim();
    if (alvo.matches('[data-v-qtd]')) i.qtd = Math.max(0, Math.floor(Number(alvo.value) || 0));
    if (alvo.matches('[data-v-preco]')) i.preco = alvo.value.trim() ? lerValor(alvo.value) : NaN;
    avisoEstoque(i);
    atualizarContas();
  }

  /* ─────────── Totais e pagamento ─────────── */
  function atualizarContas() {
    const sub = subtotal();
    const desc = desconto();
    const tot = total();
    $('#ad-v-totais').innerHTML = `
      <div><dt>Subtotal</dt><dd>${brl(sub)}</dd></div>
      ${desc ? `<div><dt>Cupom ${cupomPct()}% off</dt><dd>− ${brl(desc)}</dd></div>` : ''}
      <div class="ad-totais__total"><dt>Total</dt><dd>${brl(tot)}</dd></div>`;
    const dica = $('#ad-v-pag-dica');
    dica.classList.remove('ad-v-ok', 'ad-v-falta');
    if (!juntar()) {
      $('#ad-v-valor1').value = valorTexto(tot);
      dica.textContent = '';
      return;
    }
    const v1 = lerValor($('#ad-v-valor1').value);
    if (!Number.isFinite(v1) || v1 <= 0) {
      $('#ad-v-valor2').value = '';
      dica.textContent = `Digite quanto foi pago na 1ª forma. O resto (de ${brl(tot)}) vai para a 2ª.`;
      return;
    }
    const resto = centavos(tot - v1);
    $('#ad-v-valor2').value = resto > 0 ? valorTexto(resto) : '';
    if (resto <= 0) {
      dica.textContent = resto === 0 ? 'Esse valor já paga tudo: desligue "Juntar 2 formas".' : `A 1ª forma passou do total em ${brl(-resto)}.`;
      dica.classList.add('ad-v-falta');
    } else {
      dica.textContent = `${$('#ad-v-forma1').value} ${brl(v1)} + ${$('#ad-v-forma2').value} ${brl(resto)} = ${brl(tot)}`;
      dica.classList.add('ad-v-ok');
    }
  }

  /* ─────────── Salvar ─────────── */
  async function salvar(e) {
    e.preventDefault();
    const erro = $('#ad-v-erro');
    const nome = $('#ad-v-nome').value.trim().replace(/\s+/g, ' ');
    const tel = A.soDigitos($('#ad-v-tel').value);
    const nasc = $('#ad-v-nasc').value || null;
    const tot = total();
    const problemas = [];
    if (nome.length < 2) problemas.push('o nome do cliente');
    if (tel && ![10, 11].includes(tel.length)) problemas.push('o celular (DDD + número)');
    if (nasc && (nasc > new Date().toISOString().slice(0, 10) || nasc < '1900-01-01')) problemas.push('a data de aniversário');
    if (!itens.length) problemas.push('as peças (adicione pelo menos uma)');
    itens.forEach((i) => {
      if (!i.tamanho) problemas.push(`o tamanho de ${i.nome}`);
      if (!(i.qtd >= 1 && i.qtd <= 99)) problemas.push(`a quantidade de ${i.nome}`);
      if (!Number.isFinite(i.preco) || i.preco < 0) problemas.push(`o preço de ${i.nome}`);
    });
    const desc = desconto();
    const pct = cupomPct();
    let pagamentos = [{ forma: $('#ad-v-forma1').value, valor: tot }];
    if (juntar()) {
      const v1 = lerValor($('#ad-v-valor1').value);
      const v2 = centavos(tot - v1);
      if (!Number.isFinite(v1) || v1 <= 0 || v2 <= 0) problemas.push('os valores das 2 formas de pagamento');
      else if ($('#ad-v-forma1').value === $('#ad-v-forma2').value) problemas.push('as formas de pagamento (escolha 2 diferentes)');
      else pagamentos = [{ forma: $('#ad-v-forma1').value, valor: v1 }, { forma: $('#ad-v-forma2').value, valor: v2 }];
    }
    if (problemas.length) { erro.textContent = `Confira ${Array.from(new Set(problemas)).join(', ')}.`; return; }
    erro.textContent = '';

    const botao = $('#ad-v-salvar');
    botao.disabled = true;
    const { data, error } = await A.sb.rpc('admin_criar_venda_manual', {
      p_nome: nome,
      p_telefone: tel || null,
      p_nascimento: nasc,
      p_itens: itens.map((i) => ({ id: i.id, nome: i.nome.trim(), cor: i.cor, tamanho: i.tamanho, qtd: i.qtd, preco: i.preco, img: i.img })),
      p_pagamentos: pagamentos,
      p_desconto: desc,
      // O cupom usado fica registrado junto da observação
      p_observacao: [pct ? `Cupom ${pct}% off` : '', $('#ad-v-obs').value.trim()].filter(Boolean).join(' · ') || null
    });
    botao.disabled = false;
    if (error) {
      erro.textContent = /function|schema cache|does not exist/i.test(error.message || '')
        ? 'A venda manual ainda não foi ativada no banco: rode o arquivo supabase/pedido-manual.sql no Supabase.'
        : `Não foi possível salvar: ${error.message}`;
      return;
    }
    const novo = Array.isArray(data) ? data[0] : data;
    if (novo && !estado.pedidos.some((x) => x.numero === novo.numero)) estado.pedidos.unshift(novo);
    // O estoque mudou no banco: recarrega
    const est = await A.sb.from('estoque').select('*');
    if (!est.error) {
      estado.estoque = new Map();
      (est.data || []).forEach((l) => estado.estoque.set(`${l.produto_id}|${l.tamanho}`, Number(l.quantidade) || 0));
    }
    toast(`Venda ${novo ? novo.numero : ''} registrada: ${brl(tot)}`, 'ok', 4500);
    A.fecharGaveta();
    A.atualizarContadores();
    A.redesenhar();
    if (novo) setTimeout(() => A.vendas.abrirPedido(novo.numero), 300);
  }

  document.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo && alvo.closest('#ad-nova-venda')) abrir();
  });

  window.ADM.vendaManual = { abrir };
})();
