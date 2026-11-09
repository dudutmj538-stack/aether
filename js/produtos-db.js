/* =========================================================
   ÆTHER — Produtos cadastrados pelo painel (tabela "produtos" do Supabase)
   Carrega ANTES da loja montar o catálogo (js/script.js espera por isto,
   no máximo 2,5 s). Sem a tabela ou sem internet, a loja segue só com o
   catálogo fixo (js/catalogo.js e js/catalogo-extra.js).
   ========================================================= */
(function () {
  'use strict';
  window.AETHER_PRODUTOS_DB = [];
  const CFG = window.AETHER_SUPABASE || {};
  if (!CFG.url || !CFG.chavePublica || !window.fetch) {
    window.AETHER_PRODUTOS_DB_PRONTO = Promise.resolve([]);
    return;
  }

  const buscar = async () => {
    const controle = window.AbortController ? new AbortController() : null;
    const tempo = setTimeout(() => { if (controle) controle.abort(); }, 2500);
    try {
      const r = await fetch(`${CFG.url}/rest/v1/produtos?select=*&ativo=eq.true&order=id.asc`, {
        headers: { apikey: CFG.chavePublica, Accept: 'application/json' },
        signal: controle ? controle.signal : undefined
      });
      if (!r.ok) return [];
      const lista = await r.json();
      window.AETHER_PRODUTOS_DB = Array.isArray(lista) ? lista : [];
      return window.AETHER_PRODUTOS_DB;
    } catch (e) {
      return [];
    } finally {
      clearTimeout(tempo);
    }
  };
  window.AETHER_PRODUTOS_DB_PRONTO = buscar();
})();
