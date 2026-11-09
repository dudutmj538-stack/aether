/* =========================================================
   ÆTHER — Lista de opções no visual da loja (site e painel)
   Troca só a LISTA que abre ao clicar num <select> (a do sistema é cinza e
   azul) por uma escura e dourada. O <select> continua no lugar: valor,
   formulários, eventos "change" e estilos de foco funcionam como antes.
   Vale para todos os <select>, inclusive os criados depois (painel).
   Com o dedo (celular) fica o seletor do próprio aparelho, que é melhor no toque.
   Para manter a lista do sistema num campo: <select data-nativo>.
   ========================================================= */
(function () {
  'use strict';
  if (window.__listaOpcoes) return;
  window.__listaOpcoes = true;

  const ponteiroFino = window.matchMedia ? window.matchMedia('(pointer: fine)') : { matches: true };

  /* ─────────── Visual ─────────── */
  const css = `
  .lo-lista{position:fixed;z-index:2147483000;box-sizing:border-box;min-width:160px;max-height:min(320px,60vh);overflow-y:auto;overscroll-behavior:contain;
    margin:0;padding:6px;list-style:none;border:1px solid rgba(201,169,110,.28);border-radius:14px;
    background:rgba(20,19,18,.97);-webkit-backdrop-filter:blur(18px) saturate(140%);backdrop-filter:blur(18px) saturate(140%);
    box-shadow:0 18px 50px rgba(0,0,0,.55),0 2px 8px rgba(0,0,0,.4);color:#f3efe7;
    opacity:0;transform:translateY(-4px) scale(.98);transform-origin:top center;transition:opacity .14s ease,transform .14s ease;
    scrollbar-width:thin;scrollbar-color:rgba(201,169,110,.35) transparent;font-feature-settings:"lnum" 1}
  .lo-lista.lo-acima{transform-origin:bottom center;transform:translateY(4px) scale(.98)}
  .lo-lista.lo-visivel{opacity:1;transform:none}
  .lo-lista::-webkit-scrollbar{width:8px}.lo-lista::-webkit-scrollbar-thumb{background:rgba(201,169,110,.3);border-radius:8px}
  .lo-op{display:flex;align-items:center;gap:10px;min-height:40px;padding:9px 12px;border-radius:9px;cursor:pointer;
    line-height:1.25;color:#e9e4da;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;user-select:none}
  .lo-op__txt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
  .lo-op__ok{flex:none;width:16px;height:16px;color:#c9a96e;opacity:0}
  .lo-op.lo-ativa{background:rgba(201,169,110,.13);color:#fff}
  .lo-op.lo-marcada{color:#c9a96e;font-weight:600}
  .lo-op.lo-marcada .lo-op__ok{opacity:1}
  .lo-op.lo-vazia{color:#8a847b}
  .lo-op[aria-disabled="true"]{opacity:.38;cursor:not-allowed}
  .lo-grupo{padding:10px 12px 4px;color:#8a847b;font-size:.7em;font-weight:700;letter-spacing:.14em;text-transform:uppercase;cursor:default}
  @media (prefers-reduced-motion:reduce){.lo-lista{transition:none}}`;
  const estilo = document.createElement('style');
  estilo.id = 'lista-opcoes-estilo';
  estilo.textContent = css;
  (document.head || document.documentElement).appendChild(estilo);

  const CHECK = '<svg class="lo-op__ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

  let aberta = null; // { select, lista, itens: [{ el, op }], ativo }
  let idSeq = 0;

  const usavel = (s) => s instanceof HTMLSelectElement && !s.multiple && !(s.size > 1) && !s.disabled && !s.hasAttribute('data-nativo');
  const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ─────────── Abrir e fechar ─────────── */
  function abrir(select) {
    fechar(false);
    const lista = document.createElement('ul');
    lista.className = 'lo-lista';
    lista.setAttribute('role', 'listbox');
    lista.id = `lo-lista-${++idSeq}`;
    const cs = getComputedStyle(select);
    lista.style.fontFamily = cs.fontFamily;
    lista.style.fontSize = cs.fontSize;

    const itens = [];
    const opcoes = Array.from(select.options);
    let grupoAtual = null;
    opcoes.forEach((op, i) => {
      // Opção escondida ou vazia sem texto (o rótulo do campo faz esse papel) não vira linha em branco
      if (op.hidden || (op.value === '' && !(op.label || op.text).trim())) return;
      const grupo = op.parentElement instanceof HTMLOptGroupElement ? op.parentElement : null;
      if (grupo && grupo !== grupoAtual) {
        const g = document.createElement('li');
        g.className = 'lo-grupo';
        g.setAttribute('role', 'presentation');
        g.textContent = grupo.label;
        lista.appendChild(g);
      }
      grupoAtual = grupo;
      const li = document.createElement('li');
      li.className = 'lo-op';
      li.id = `${lista.id}-${i}`;
      li.setAttribute('role', 'option');
      const marcada = i === select.selectedIndex;
      li.setAttribute('aria-selected', String(marcada));
      if (marcada) li.classList.add('lo-marcada');
      if (op.value === '') li.classList.add('lo-vazia');
      const desativada = op.disabled || (grupo && grupo.disabled);
      if (desativada) li.setAttribute('aria-disabled', 'true');
      li.innerHTML = `<span class="lo-op__txt">${escapar(op.label || op.text)}</span>${CHECK}`;
      li.dataset.indice = String(i);
      lista.appendChild(li);
      itens.push({ el: li, op, indice: i, desativada });
    });

    document.body.appendChild(lista);
    aberta = { select, lista, itens, ativo: -1 };
    select.setAttribute('aria-expanded', 'true');
    select.setAttribute('aria-controls', lista.id);
    posicionar();
    const marcadaIdx = itens.findIndex((x) => x.indice === select.selectedIndex);
    marcarAtivo(marcadaIdx > -1 ? marcadaIdx : proximoUsavel(-1, 1), true);
    requestAnimationFrame(() => lista.classList.add('lo-visivel'));

    lista.addEventListener('mousedown', (e) => e.preventDefault()); // não tira o foco do campo
    lista.addEventListener('mousemove', (e) => {
      const li = e.target instanceof Element ? e.target.closest('.lo-op') : null;
      if (!li) return;
      const k = itens.findIndex((x) => x.el === li);
      if (k > -1 && k !== aberta.ativo && !itens[k].desativada) marcarAtivo(k, false);
    });
    lista.addEventListener('click', (e) => {
      const li = e.target instanceof Element ? e.target.closest('.lo-op') : null;
      if (!li) return;
      const item = itens.find((x) => x.el === li);
      if (item && !item.desativada) escolher(item);
    });
  }

  function fechar(devolverFoco) {
    if (!aberta) return;
    const { select, lista } = aberta;
    aberta = null;
    select.removeAttribute('aria-expanded');
    select.removeAttribute('aria-controls');
    select.removeAttribute('aria-activedescendant');
    lista.classList.remove('lo-visivel');
    setTimeout(() => lista.remove(), 150);
    if (devolverFoco && document.contains(select)) select.focus({ preventScroll: true });
  }

  function posicionar() {
    if (!aberta) return;
    const { select, lista } = aberta;
    // O campo sumiu (formulário redesenhado): fecha
    if (!document.contains(select)) { fechar(false); return; }
    const r = select.getBoundingClientRect();
    if (!r.width && !r.height) { fechar(false); return; }
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const largura = Math.min(Math.max(r.width, 160), vw - 16);
    lista.style.width = `${largura}px`;
    lista.style.left = `${Math.min(Math.max(8, r.left), vw - largura - 8)}px`;
    const altura = Math.min(lista.scrollHeight, Math.min(320, vh * 0.6));
    const espacoAbaixo = vh - r.bottom - 8;
    const acima = espacoAbaixo < altura && r.top > espacoAbaixo;
    lista.classList.toggle('lo-acima', acima);
    lista.style.top = acima ? `${Math.max(8, r.top - altura - 6)}px` : `${r.bottom + 6}px`;
  }

  /* ─────────── Escolher e navegar ─────────── */
  function escolher(item) {
    const { select } = aberta;
    const mudou = select.selectedIndex !== item.indice;
    select.selectedIndex = item.indice;
    fechar(true);
    if (mudou) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function marcarAtivo(k, rolar) {
    if (!aberta || k < 0 || k >= aberta.itens.length) return;
    const anterior = aberta.itens[aberta.ativo];
    if (anterior) anterior.el.classList.remove('lo-ativa');
    aberta.ativo = k;
    const item = aberta.itens[k];
    item.el.classList.add('lo-ativa');
    aberta.select.setAttribute('aria-activedescendant', item.el.id);
    if (rolar) item.el.scrollIntoView({ block: 'nearest' });
  }

  function proximoUsavel(de, passo) {
    if (!aberta) return -1;
    const n = aberta.itens.length;
    for (let k = de + passo; k >= 0 && k < n; k += passo) if (!aberta.itens[k].desativada) return k;
    return de;
  }

  let busca = '';
  let buscaTimer = null;
  function digitar(letra) {
    busca += letra.toLowerCase();
    clearTimeout(buscaTimer);
    buscaTimer = setTimeout(() => { busca = ''; }, 700);
    const k = aberta.itens.findIndex((x) => !x.desativada && (x.op.label || x.op.text).toLowerCase().startsWith(busca));
    if (k > -1) marcarAtivo(k, true);
  }

  /* ─────────── Eventos ─────────── */
  // Clique com mouse no campo: abre a nossa lista no lugar da do sistema
  document.addEventListener('mousedown', (e) => {
    const s = e.target instanceof Element ? e.target.closest('select') : null;
    if (aberta && !(e.target instanceof Element && e.target.closest('.lo-lista'))) {
      const mesmo = s && s === aberta.select;
      fechar(false);
      if (mesmo) { e.preventDefault(); return; }
    }
    if (!s || e.button !== 0 || !usavel(s) || !ponteiroFino.matches) return;
    e.preventDefault();
    s.focus({ preventScroll: true });
    abrir(s);
  }, true);

  document.addEventListener('keydown', (e) => {
    const s = e.target;
    if (aberta && s === aberta.select) {
      const { itens, ativo } = aberta;
      if (e.key === 'ArrowDown') { e.preventDefault(); marcarAtivo(proximoUsavel(ativo, 1), true); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (e.altKey) { fechar(true); return; } marcarAtivo(proximoUsavel(ativo, -1), true); }
      else if (e.key === 'Home') { e.preventDefault(); marcarAtivo(proximoUsavel(-1, 1), true); }
      else if (e.key === 'End') { e.preventDefault(); marcarAtivo(proximoUsavel(itens.length, -1), true); }
      else if (e.key === 'PageDown') { e.preventDefault(); marcarAtivo(Math.min(itens.length - 1, ativo + 8), true); }
      else if (e.key === 'PageUp') { e.preventDefault(); marcarAtivo(Math.max(0, ativo - 8), true); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (itens[ativo] && !itens[ativo].desativada) escolher(itens[ativo]); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(true); }
      else if (e.key === 'Tab') { fechar(false); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); digitar(e.key); }
      return;
    }
    // Teclas que abririam a lista do sistema abrem a nossa
    if (!(s instanceof HTMLSelectElement) || !usavel(s) || !ponteiroFino.matches) return;
    if (e.key === 'F4' || (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      abrir(s);
    }
  }, true);

  // Rolar outra área, mudar o tamanho da janela ou sair da aba fecha/reposiciona
  window.addEventListener('scroll', (e) => {
    if (!aberta) return;
    if (e.target instanceof Element && e.target.closest('.lo-lista')) return;
    posicionar();
  }, true);
  window.addEventListener('resize', () => fechar(false));
  window.addEventListener('blur', () => fechar(false));
  document.addEventListener('focusin', (e) => { if (aberta && e.target !== aberta.select) fechar(false); });
})();
