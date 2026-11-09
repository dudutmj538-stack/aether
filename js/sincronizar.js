/* =========================================================
   ÆTHER — Mesma conta, mesmos dados em todos os aparelhos
   Logado (celular, computador…):
   - Carrinho e favoritos ficam guardados na conta (Supabase Auth,
     em user_metadata.aether_loja) e são iguais em todo aparelho.
   - Pedidos feitos neste aparelho sem login (com o mesmo e-mail
     da conta) são enviados para a conta e aparecem em todo lugar.
   Atualiza ao abrir o site, ao voltar para a aba e a cada 20 s.
   ========================================================= */
(function () {
  'use strict';

  const CHAVE_CONTA_SINCRONIZADA = 'aether_sync_conta';
  const CHAVE_PEDIDOS = 'aether_pedidos';
  const INTERVALO = 20000;

  const ler = (chave, padrao) => {
    try { const v = localStorage.getItem(chave); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; }
  };
  const gravar = (chave, valor) => {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* sem armazenamento */ }
  };
  const apagar = (chave) => {
    try { localStorage.removeItem(chave); } catch (e) { /* sem armazenamento */ }
  };

  const iniciar = () => {
    const conta = window.AETHER_CONTA;
    const sb = conta && conta.cliente;
    const loja = window.AETHER_LOJA;
    if (!sb || !loja) return;

    let usuario = null; // { id, email }
    let ocupado = false;
    let pendente = false;
    let timerEnvio = null;

    /* ─────────── Carrinho e favoritos ─────────── */

    /** Lê o que está guardado na conta */
    const daConta = (user) => {
      const m = user && user.user_metadata && user.user_metadata.aether_loja;
      if (!m || typeof m !== 'object') return null;
      return {
        sacola: loja.limparSacola(m.sacola),
        favoritos: loja.limparFavoritos(m.favoritos),
        atualizado: Number(m.atualizado) || 0
      };
    };

    /** Compara só o conteúdo (ignora a ordem e a hora) */
    const assinatura = (e) => JSON.stringify({
      s: e.sacola.map((i) => `${i.id}|${i.tamanho}|${i.qtd}`).sort(),
      f: e.favoritos.slice().sort((a, b) => a - b)
    });
    const iguais = (a, b) => assinatura(a) === assinatura(b);

    /** Junta dois carrinhos (mesma peça e tamanho: fica a maior quantidade) e os favoritos */
    const juntar = (a, b) => {
      const mapa = new Map();
      [...a.sacola, ...b.sacola].forEach((i) => {
        const chave = `${i.id}|${i.tamanho}`;
        const atual = mapa.get(chave);
        if (!atual || i.qtd > atual.qtd) mapa.set(chave, { ...i });
      });
      return {
        sacola: Array.from(mapa.values()),
        favoritos: Array.from(new Set([...a.favoritos, ...b.favoritos]))
      };
    };

    const enviar = async (estado) => {
      const { error } = await sb.auth.updateUser({
        data: { aether_loja: { sacola: estado.sacola, favoritos: estado.favoritos, atualizado: estado.atualizado } }
      });
      return !error;
    };

    async function sincronizar() {
      if (!usuario) return;
      if (ocupado) { pendente = true; return; }
      ocupado = true;
      try {
        const { data, error } = await sb.auth.getUser();
        if (error || !data || !data.user || !usuario || data.user.id !== usuario.id) return;
        const nuvem = daConta(data.user);
        const local = loja.obter();

        // Primeira vez desta conta neste aparelho: junta o que havia aqui com o que está na conta
        if (ler(CHAVE_CONTA_SINCRONIZADA, '') !== usuario.id) {
          const junto = { ...(nuvem ? juntar(nuvem, local) : local), atualizado: Date.now() };
          if (!nuvem || !iguais(junto, nuvem)) {
            if (!(await enviar(junto))) return; // tenta de novo na próxima vez
          }
          if (!usuario || data.user.id !== usuario.id) return;
          // Mexeram no carrinho enquanto enviava: refaz com a versão nova
          if (loja.obter().atualizado !== local.atualizado) { pendente = true; return; }
          loja.aplicar(junto);
          gravar(CHAVE_CONTA_SINCRONIZADA, usuario.id);
          return;
        }

        if (!nuvem) {
          await enviar({ ...local, atualizado: local.atualizado || Date.now() });
          return;
        }
        if (iguais(nuvem, local)) return;
        // Vale a mudança mais recente: a deste aparelho ou a da conta (feita em outro aparelho)
        if (local.atualizado > nuvem.atualizado) await enviar(local);
        else if (loja.obter().atualizado === local.atualizado) loja.aplicar(nuvem);
        else pendente = true; // mudou aqui enquanto lia a conta: compara de novo
      } catch (e) {
        /* sem conexão: tenta de novo na próxima vez */
      } finally {
        ocupado = false;
        if (pendente) { pendente = false; sincronizar(); }
      }
    }

    // Mudou o carrinho ou os favoritos neste aparelho: envia para a conta
    document.addEventListener('aether:loja-mudou', () => {
      if (!usuario) return;
      clearTimeout(timerEnvio);
      timerEnvio = setTimeout(sincronizar, 600);
    });

    // Traz as mudanças feitas em outro aparelho
    const aoVoltar = () => { if (usuario && document.visibilityState === 'visible') sincronizar(); };
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('focus', aoVoltar);
    window.addEventListener('pageshow', (e) => { if (e.persisted) aoVoltar(); });
    setInterval(aoVoltar, INTERVALO);

    /* ─────────── Pedidos feitos sem login neste aparelho ─────────── */
    async function enviarPedidosLocais() {
      const locais = ler(CHAVE_PEDIDOS, []);
      if (!usuario || !Array.isArray(locais) || !locais.length) return;
      const meu = usuario;
      const email = String(meu.email || '').trim().toLowerCase();
      const enviados = new Set();

      for (const p of locais) {
        if (!p || !p.numero || String(p.email || '').trim().toLowerCase() !== email) continue;
        const linha = {
          numero: String(p.numero),
          usuario_id: meu.id,
          email: String(p.email).trim(),
          nome: String(p.nome || ''),
          itens: Array.isArray(p.itens) ? p.itens : [],
          subtotal: Number(p.subtotal) || 0,
          frete: Number(p.frete) || 0,
          desconto: Number(p.desconto) || 0,
          total: Number(p.total) || 0,
          pagamento: String(p.pagamento || ''),
          frete_tipo: String(p.frete_tipo || ''),
          prazo: String(p.prazo || ''),
          entrega: p.entrega && typeof p.entrega === 'object' ? p.entrega : {},
          status: 'recebido'
        };
        try {
          const { error } = await sb.from('pedidos').insert(linha);
          if (!error) { enviados.add(linha.numero); continue; }
          if (error.code === '23505') {
            // Já existe: só tira daqui se ele já está nesta conta
            const { data } = await sb.from('pedidos').select('numero').eq('numero', linha.numero).maybeSingle();
            if (data) enviados.add(linha.numero);
          }
        } catch (e) {
          /* sem conexão: fica aqui e tenta de novo depois */
        }
      }

      if (!enviados.size) return;
      // Relê antes de gravar (pode ter entrado um pedido novo enquanto enviava)
      const atuais = ler(CHAVE_PEDIDOS, []);
      gravar(CHAVE_PEDIDOS, (Array.isArray(atuais) ? atuais : []).filter((p) => !p || !enviados.has(String(p.numero))));
      document.dispatchEvent(new CustomEvent('aether:pedidos-mudaram'));
    }

    /* ─────────── Entrar e sair da conta ─────────── */
    sb.auth.onAuthStateChange((evento, sessao) => {
      // Não chama o Supabase dentro deste callback (evita travas); agenda para depois
      setTimeout(() => {
        if (evento === 'SIGNED_OUT') {
          if (!usuario) return;
          usuario = null;
          apagar(CHAVE_CONTA_SINCRONIZADA);
          // O carrinho e os favoritos continuam guardados na conta; este aparelho fica limpo
          loja.aplicar({ sacola: [], favoritos: [], atualizado: 0 });
          return;
        }
        if ((evento === 'SIGNED_IN' || evento === 'INITIAL_SESSION') && sessao && sessao.user) {
          if (usuario && usuario.id === sessao.user.id) return;
          usuario = { id: sessao.user.id, email: sessao.user.email };
          sincronizar();
          enviarPedidosLocais();
        }
      }, 0);
    });
  };

  // A loja (js/script.js) só fica pronta depois de carregar os produtos do painel
  const quandoLojaPronta = () => {
    if (window.AETHER_LOJA) iniciar();
    else document.addEventListener('aether:loja-pronta', iniciar, { once: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', quandoLojaPronta);
  else quandoLojaPronta();
})();
