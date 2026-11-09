/* =========================================================
   ÆTHER — Dados da empresa, cookies e registros de consentimento
   Carregado em TODAS as páginas, antes dos outros scripts.

   ►► PREENCHA OS DADOS DA EMPRESA AQUI (aparecem no rodapé e nas políticas).
   ========================================================= */
(function () {
  'use strict';

  const EMPRESA = {
    marca: 'ÆTHER',
    razaoSocial: '[Razão social da empresa]',
    cnpj: '[00.000.000/0000-00]',
    endereco: '[Rua, número, bairro, cidade/UF, CEP]',
    email: 'contato@seudominio.com.br',
    telefone: '[(00) 0000-0000]',
    whatsapp: '5500000000000', // só números, com 55 + DDD
    horario: 'Segunda a sexta, das 9h às 18h',
    encarregado: '[Nome do encarregado de dados]',
    emailPrivacidade: 'privacidade@seudominio.com.br'
  };

  // Mude a versão (e a data) sempre que alterar o texto de um documento.
  const VERSOES = {
    termos: '1.1 de 08/11/2026',
    privacidade: '1.2 de 08/11/2026',
    trocas: '1.0 de 08/11/2026',
    cookies: '1'
  };

  const CHAVE_COOKIES = 'aether_cookies';
  const CHAVE_REG_CONSENT = 'aether_registro_consentimentos';
  const CHAVE_REG_ACEITES = 'aether_registro_aceites';
  const VALIDADE_COOKIES_DIAS = 365; // depois disso, pergunta de novo

  const ler = (k, padrao) => {
    try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? padrao : v; } catch (e) { return padrao; }
  };
  const gravar = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  };
  const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const novoId = () => {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* sem crypto */ }
    return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  };

  /* ─────────── Registros (guardados neste navegador) ───────────
     Num site com servidor, envie também cada registro para o seu backend,
     que é onde a prova do aceite precisa ficar guardada. */
  const registrar = (chave, entrada, limite = 100) => {
    const lista = ler(chave, []);
    const arr = Array.isArray(lista) ? lista : [];
    arr.push(entrada);
    gravar(chave, arr.slice(-limite));
    return entrada;
  };

  /* ─────────── Consentimento de cookies ─────────── */
  const CATEGORIAS = {
    necessarios: { nome: 'Necessários', desc: 'Fazem o site funcionar: carrinho, favoritos e a sua escolha sobre cookies. Ficam só no seu navegador e não podem ser desligados.', fixo: true },
    estatisticas: { nome: 'Estatísticas', desc: 'Ajudariam a entender como o site é usado, de forma agregada. Hoje o site não usa nenhuma ferramenta desse tipo.' },
    marketing: { nome: 'Marketing', desc: 'Permitiriam anúncios e medição de campanhas (por exemplo, pixels de redes sociais). Hoje o site não usa nenhuma ferramenta desse tipo.' }
  };

  const obter = () => {
    const c = ler(CHAVE_COOKIES, null);
    if (!c || c.versao !== VERSOES.cookies || !c.data) return null;
    const idade = (Date.now() - new Date(c.data).getTime()) / 86400000;
    if (!(idade >= 0 && idade <= VALIDADE_COOKIES_DIAS)) return null;
    return c;
  };
  const permitido = (cat) => cat === 'necessarios' || !!(obter() && obter()[cat] === true);

  const ouvintes = [];
  /** Roda fn só depois que a pessoa permitir a categoria (ou na hora, se já permitiu). */
  const aoPermitir = (cat, fn) => {
    if (permitido(cat)) { try { fn(); } catch (e) { /* ignora */ } return; }
    ouvintes.push({ cat, fn, feito: false });
  };

  /** Ativa scripts bloqueados: <script type="text/plain" data-consentimento="marketing" data-src="..."> */
  const ativarScripts = () => {
    document.querySelectorAll('script[type="text/plain"][data-consentimento]').forEach((s) => {
      if (!permitido(s.dataset.consentimento) || s.dataset.ativado) return;
      s.dataset.ativado = '1';
      const novo = document.createElement('script');
      if (s.dataset.src) novo.src = s.dataset.src; else novo.textContent = s.textContent;
      document.head.appendChild(novo);
    });
    ouvintes.forEach((o) => {
      if (!o.feito && permitido(o.cat)) { o.feito = true; try { o.fn(); } catch (e) { /* ignora */ } }
    });
  };

  const salvar = (escolha, origem) => {
    const registro = {
      id: (obter() && obter().id) || novoId(),
      versao: VERSOES.cookies,
      data: new Date().toISOString(),
      necessarios: true,
      estatisticas: !!escolha.estatisticas,
      marketing: !!escolha.marketing,
      origem
    };
    gravar(CHAVE_COOKIES, registro);
    registrar(CHAVE_REG_CONSENT, { tipo: 'cookies', ...registro, navegador: navigator.userAgent });
    fecharBanner();
    ativarScripts();
    document.dispatchEvent(new CustomEvent('aether:consentimento', { detail: registro }));
  };

  /* ─────────── Banner ─────────── */
  let banner = null;
  let modal = null;
  let focoAntes = null;

  const montarBanner = () => {
    if (banner) return;
    banner = document.createElement('section');
    banner.className = 'lg-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Aviso de cookies');
    banner.innerHTML = `
      <div class="lg-banner__texto">
        <p class="lg-banner__titulo">Sua privacidade</p>
        <p>Usamos apenas o armazenamento necessário para o carrinho e os favoritos funcionarem. Ferramentas de estatística ou marketing só seriam ativadas com a sua permissão. Veja a <a href="politica-de-privacidade.html#cookies">Política de Privacidade</a>.</p>
      </div>
      <div class="lg-banner__botoes">
        <button type="button" class="lg-btn" data-lg="recusar">Recusar</button>
        <button type="button" class="lg-btn" data-lg="personalizar">Personalizar</button>
        <button type="button" class="lg-btn" data-lg="aceitar">Aceitar</button>
      </div>`;
    document.body.appendChild(banner);
    requestAnimationFrame(() => requestAnimationFrame(() => banner && banner.classList.add('visivel')));
    banner.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-lg]') : null;
      if (!b) return;
      if (b.dataset.lg === 'aceitar') salvar({ estatisticas: true, marketing: true }, 'banner: aceitar');
      if (b.dataset.lg === 'recusar') salvar({ estatisticas: false, marketing: false }, 'banner: recusar');
      if (b.dataset.lg === 'personalizar') abrirPreferencias();
    });
  };

  function fecharBanner() {
    if (!banner) return;
    const b = banner;
    banner = null;
    b.classList.remove('visivel');
    setTimeout(() => b.remove(), 400);
  }

  /* ─────────── Preferências (modal) ─────────── */
  function abrirPreferencias() {
    if (modal) return;
    focoAntes = document.activeElement;
    const atual = obter() || { estatisticas: false, marketing: false };
    modal = document.createElement('div');
    modal.className = 'lg-modal';
    modal.innerHTML = `
      <div class="lg-modal__fundo" data-lg-fechar></div>
      <div class="lg-modal__caixa" role="dialog" aria-modal="true" aria-labelledby="lg-modal-titulo">
        <button type="button" class="lg-modal__x" data-lg-fechar aria-label="Fechar">×</button>
        <h2 id="lg-modal-titulo">Preferências de cookies</h2>
        <p class="lg-modal__intro">Escolha o que pode ser usado. Você pode mudar isso quando quiser pelo link “Preferências de cookies”, no rodapé.</p>
        ${Object.entries(CATEGORIAS).map(([id, c]) => `
          <label class="lg-cat">
            <span class="lg-cat__texto"><strong>${c.nome}</strong><span>${c.desc}</span></span>
            <input type="checkbox" class="lg-switch" data-cat="${id}" ${c.fixo || atual[id] ? 'checked' : ''} ${c.fixo ? 'disabled' : ''} aria-label="${c.nome}">
          </label>`).join('')}
        <div class="lg-modal__botoes">
          <button type="button" class="lg-btn" data-lg-m="recusar">Recusar todos</button>
          <button type="button" class="lg-btn" data-lg-m="salvar">Salvar escolhas</button>
          <button type="button" class="lg-btn" data-lg-m="aceitar">Aceitar todos</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    document.documentElement.classList.add('lg-travado');
    const caixa = modal.querySelector('.lg-modal__caixa');
    requestAnimationFrame(() => { if (modal) modal.classList.add('visivel'); });
    const primeiro = modal.querySelector('.lg-switch:not([disabled])');
    if (primeiro) primeiro.focus();

    modal.addEventListener('click', (e) => {
      const alvo = e.target instanceof Element ? e.target : null;
      if (!alvo) return;
      if (alvo.closest('[data-lg-fechar]')) { fecharPreferencias(); return; }
      const b = alvo.closest('[data-lg-m]');
      if (!b) return;
      const escolha = {};
      modal.querySelectorAll('.lg-switch[data-cat]').forEach((s) => { escolha[s.dataset.cat] = s.checked; });
      if (b.dataset.lgM === 'aceitar') { escolha.estatisticas = true; escolha.marketing = true; }
      if (b.dataset.lgM === 'recusar') { escolha.estatisticas = false; escolha.marketing = false; }
      salvar(escolha, `preferências: ${b.dataset.lgM}`);
      fecharPreferencias();
    });
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); fecharPreferencias(); return; }
      if (e.key !== 'Tab') return;
      const focaveis = Array.from(caixa.querySelectorAll('button, input:not([disabled]), a[href]'));
      if (!focaveis.length) return;
      const primeiroF = focaveis[0];
      const ultimoF = focaveis[focaveis.length - 1];
      if (e.shiftKey && document.activeElement === primeiroF) { e.preventDefault(); ultimoF.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimoF) { e.preventDefault(); primeiroF.focus(); }
    });
  }

  function fecharPreferencias() {
    if (!modal) return;
    const m = modal;
    modal = null;
    m.classList.remove('visivel');
    document.documentElement.classList.remove('lg-travado');
    setTimeout(() => m.remove(), 250);
    if (focoAntes && focoAntes.focus) focoAntes.focus({ preventScroll: true });
  }

  /* ─────────── Dados da empresa nas páginas ─────────── */
  const preencherEmpresa = () => {
    document.querySelectorAll('[data-empresa]').forEach((el) => {
      const v = EMPRESA[el.dataset.empresa];
      if (v != null) el.textContent = v;
    });
    document.querySelectorAll('[data-empresa-link]').forEach((el) => {
      const tipo = el.dataset.empresaLink;
      if (tipo === 'email') el.href = `mailto:${EMPRESA.email}`;
      if (tipo === 'emailPrivacidade') el.href = `mailto:${EMPRESA.emailPrivacidade}`;
      if (tipo === 'whatsapp') el.href = `https://wa.me/${EMPRESA.whatsapp}`;
      if (tipo === 'telefone') el.href = `tel:+${String(EMPRESA.whatsapp).replace(/\D/g, '')}`;
    });
    document.querySelectorAll('[data-versao]').forEach((el) => {
      const v = VERSOES[el.dataset.versao];
      if (v) el.textContent = v;
    });
  };

  /* ─────────── API pública ─────────── */
  window.AETHER_LEGAL = {
    EMPRESA,
    VERSOES,
    escapar,
    novoId,
    consentimento: { obter, permitido, aoPermitir, abrirPreferencias },
    /** Guarda o registro de um aceite (termos, marketing, pedido de direitos…) */
    registrarAceite: (dados) => registrar(CHAVE_REG_ACEITES, { id: novoId(), data: new Date().toISOString(), navegador: navigator.userAgent, ...dados }),
    registrarConsentimento: (dados) => registrar(CHAVE_REG_CONSENT, { id: novoId(), data: new Date().toISOString(), navegador: navigator.userAgent, ...dados }),
    lerRegistros: () => ({ aceites: ler(CHAVE_REG_ACEITES, []), consentimentos: ler(CHAVE_REG_CONSENT, []), cookies: ler(CHAVE_COOKIES, null) })
  };

  const iniciar = () => {
    preencherEmpresa();
    if (!obter()) montarBanner();
    ativarScripts();
    document.addEventListener('click', (e) => {
      const alvo = e.target instanceof Element ? e.target.closest('[data-abrir-cookies]') : null;
      if (!alvo) return;
      e.preventDefault();
      abrirPreferencias();
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
