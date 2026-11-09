/* =========================================================
   ÆTHER — Estoque (tabela "estoque" do Supabase, só leitura)
   Tamanho com quantidade 0 aparece como esgotado. Sem a tabela,
   ou sem linha para a peça, nada muda (vende normalmente).
   ========================================================= */
(function () {
  'use strict';
  const CFG = window.AETHER_SUPABASE || {};
  if (!CFG.url || !CFG.chavePublica) return;

  // Já começa a buscar enquanto a página carrega
  const pedido = fetch(`${CFG.url}/rest/v1/estoque?select=produto_id,tamanho,quantidade`, {
    headers: { apikey: CFG.chavePublica, Accept: 'application/json' }
  }).then((r) => (r.ok ? r.json() : null)).catch(() => null); // sem a tabela ou sem internet: sem controle

  const aplicar = async () => {
    const loja = window.AETHER_LOJA;
    const lista = await pedido;
    if (loja && loja.definirEstoque && Array.isArray(lista)) loja.definirEstoque(lista);
  };

  // A loja (js/script.js) só fica pronta depois de carregar os produtos do painel
  const quandoLojaPronta = () => {
    if (window.AETHER_LOJA) aplicar();
    else document.addEventListener('aether:loja-pronta', aplicar, { once: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', quandoLojaPronta);
  else quandoLojaPronta();
})();
