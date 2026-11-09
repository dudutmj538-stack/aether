/* =========================================================
   ÆTHER — Painel: estoque por peça e tamanho
   — = sem controle (vende sem limite) · 0 = esgotado na loja
   ========================================================= */
(function () {
  'use strict';
  const A = window.ADM;
  const { $, escapar, brl, estado, toast } = A;

  const POR_PAGINA = 40;
  let mostrar = POR_PAGINA;
  let filtro = 'todos';
  const qtd = (id, tam) => estado.estoque.get(`${id}|${tam}`);

  const FILTROS = [
    { id: 'todos', nome: 'Todos' },
    { id: 'controlados', nome: 'Com estoque' },
    { id: 'acabando', nome: 'Acabando (1–2)' },
    { id: 'esgotados', nome: 'Esgotados' },
    { id: 'sem', nome: 'Sem controle' }
  ];
  const passaFiltro = (p) => {
    const valores = p.tamanhos.map((t) => qtd(p.id, t));
    const controlados = valores.filter((v) => v !== undefined);
    if (filtro === 'controlados') return controlados.length > 0;
    if (filtro === 'acabando') return controlados.some((v) => v > 0 && v <= 2);
    if (filtro === 'esgotados') return controlados.some((v) => v === 0);
    if (filtro === 'sem') return controlados.length === 0;
    return true;
  };

  function desenhar() {
    const sel = $('#ad-categoria-estoque');
    if (!sel.options.length) {
      sel.innerHTML = `<option value="">Todas as categorias</option>${A.CATEGORIAS.map((c) => `<option>${escapar(c)}</option>`).join('')}`;
    }
    $('#ad-filtro-estoque').innerHTML = FILTROS.map((f) => `<button type="button" class="ad-chip ${f.id === filtro ? 'ativo' : ''}" data-filtro-estoque="${f.id}">${escapar(f.nome)}</button>`).join('');

    const busca = $('#ad-busca-estoque').value.trim();
    const categoria = sel.value;
    const lista = A.todosProdutos()
      .filter((p) => p.origem === 'fixo' || p.ativo)
      .filter((p) => !categoria || p.categoria === categoria)
      .filter((p) => !busca || A.combinaBusca(busca, [p.nome, p.modelo, p.cor, p.categoria, p.id]))
      .filter(passaFiltro);

    const caixa = $('#ad-lista-estoque');
    if (estado.erros.estoque) {
      caixa.innerHTML = window.ADM.vendas.vazio('Não foi possível carregar o estoque. Rode o supabase/admin.sql.', 'circle-alert');
      A.icones();
      return;
    }
    caixa.innerHTML = lista.length
      ? lista.slice(0, mostrar).map(cartao).join('') + (lista.length > mostrar ? `<button type="button" class="ad-btn ad-btn--cheio" data-mais-estoque>Mostrar mais (${lista.length - mostrar})</button>` : '')
      : window.ADM.vendas.vazio('Nenhuma peça encontrada.', 'search-x');
    A.icones();
  }

  const cartao = (p) => `
    <article class="ad-peca" data-peca="${p.id}">
      <div class="ad-peca__cab">
        ${p.foto ? `<img src="${escapar(p.foto)}" alt="" width="56" height="70" loading="lazy">` : '<span class="ad-itens__sem"></span>'}
        <div>
          <strong>${escapar(p.nome)}</strong>
          <span class="ad-dica">nº ${p.id} · ${escapar(p.categoria)} · ${brl(p.preco)}${p.origem === 'painel' ? ' · <em class="ad-tag">painel</em>' : ''}</span>
        </div>
      </div>
      <div class="ad-tams">${p.tamanhos.map((t) => celula(p, t)).join('')}</div>
    </article>`;

  const celula = (p, t) => {
    const v = qtd(p.id, t);
    const classe = v === undefined ? 'sem' : v === 0 ? 'zero' : v <= 2 ? 'pouco' : 'ok';
    return `
      <div class="ad-tam ad-tam--${classe}" data-tam-celula="${p.id}|${escapar(t)}">
        <span class="ad-tam__nome">${escapar(t)}</span>
        <div class="ad-tam__controle">
          <button type="button" class="ad-tam__btn" data-estoque-delta="-1" aria-label="Tirar 1 do tamanho ${escapar(t)}"${v === undefined || v === 0 ? ' disabled' : ''}>−</button>
          <button type="button" class="ad-tam__num" data-estoque-definir aria-label="Definir quantidade do tamanho ${escapar(t)}">${v === undefined ? '—' : v}</button>
          <button type="button" class="ad-tam__btn" data-estoque-delta="1" aria-label="Somar 1 no tamanho ${escapar(t)}">+</button>
        </div>
      </div>`;
  };

  const redesenharCelula = (id, tam) => {
    const p = A.produtoPorId(id);
    const el = document.querySelector(`[data-tam-celula="${CSS.escape(`${id}|${tam}`)}"]`);
    if (p && el) { el.outerHTML = celula(p, tam); }
  };

  async function somar(id, tam, delta) {
    const chave = `${id}|${tam}`;
    const antes = estado.estoque.get(chave);
    estado.estoque.set(chave, Math.max(0, (antes || 0) + delta));
    redesenharCelula(id, tam);
    const { data, error } = await A.sb.rpc('admin_somar_estoque', { p_produto: Number(id), p_tamanho: tam, p_delta: delta });
    if (error) {
      if (antes === undefined) estado.estoque.delete(chave); else estado.estoque.set(chave, antes);
      redesenharCelula(id, tam);
      toast(`Não foi possível salvar: ${error.message}`, 'erro', 5000);
      return;
    }
    estado.estoque.set(chave, Number(data) || 0);
    redesenharCelula(id, tam);
  }

  async function definir(id, tam) {
    const p = A.produtoPorId(id);
    const atual = qtd(id, tam);
    const resposta = window.prompt(`${p ? p.nome : `Peça ${id}`} — tamanho ${tam}\n\nQuantas peças você tem?\n(deixe em branco para vender sem limite)`, atual === undefined ? '' : String(atual));
    if (resposta === null) return;
    const texto = resposta.trim();
    if (texto !== '' && !/^\d{1,5}$/.test(texto)) { toast('Digite só números (ex.: 5).', 'erro'); return; }
    const valor = texto === '' ? null : Number(texto);
    const { error } = await A.sb.rpc('admin_definir_estoque', { p_produto: Number(id), p_tamanho: tam, p_quantidade: valor });
    if (error) { toast(`Não foi possível salvar: ${error.message}`, 'erro', 5000); return; }
    if (valor === null) estado.estoque.delete(`${id}|${tam}`); else estado.estoque.set(`${id}|${tam}`, valor);
    redesenharCelula(id, tam);
    toast(valor === null ? `Tamanho ${tam}: vende sem limite` : `Tamanho ${tam}: ${valor} em estoque`, 'ok', 2200);
  }

  A.registrarTela('estoque', () => { mostrar = POR_PAGINA; desenhar(); });

  document.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    const f = alvo.closest('[data-filtro-estoque]');
    if (f) { filtro = f.dataset.filtroEstoque; mostrar = POR_PAGINA; desenhar(); return; }
    if (alvo.closest('[data-mais-estoque]')) { mostrar += POR_PAGINA; desenhar(); return; }
    const celulaEl = alvo.closest('[data-tam-celula]');
    if (!celulaEl) return;
    const [id, ...resto] = celulaEl.dataset.tamCelula.split('|');
    const tam = resto.join('|');
    const delta = alvo.closest('[data-estoque-delta]');
    if (delta && !delta.disabled) { somar(id, tam, Number(delta.dataset.estoqueDelta)); return; }
    if (alvo.closest('[data-estoque-definir]')) definir(id, tam);
  });

  document.addEventListener('DOMContentLoaded', () => {
    $('#ad-busca-estoque').addEventListener('input', () => { mostrar = POR_PAGINA; desenhar(); });
    $('#ad-categoria-estoque').addEventListener('change', () => { mostrar = POR_PAGINA; desenhar(); });
  });

  window.ADM.estoqueTela = { desenhar };
})();
