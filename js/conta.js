/* =========================================================
   ÆTHER — Área do cliente
   Entrar (e-mail ou Google), criar conta, confirmar e-mail,
   esqueci a senha, completar cadastro e Minha conta.
   Usa o Supabase (configure em js/config-supabase.js).
   ========================================================= */
(function () {
  'use strict';

  const CFG = window.AETHER_SUPABASE || {};
  const L = window.AETHER_LEGAL;
  const configurado = Boolean(CFG.url && CFG.chavePublica && window.supabase && window.supabase.createClient);

  // Lê o que veio no link do e-mail ANTES do Supabase limpar o endereço
  const paramsLink = new URLSearchParams(location.hash.replace(/^#/, ''));
  const tipoLink = paramsLink.get('type');                 // 'signup', 'recovery', 'magiclink'…
  const erroLink = paramsLink.get('error_description');
  const veioDeLink = paramsLink.has('access_token') || Boolean(erroLink);

  const sb = configurado
    ? window.supabase.createClient(CFG.url, CFG.chavePublica, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'aether_sessao' }
      })
    : null;

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const escapar = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icones = () => { if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); };
  const reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const enderecoRetorno = () => location.origin + location.pathname;
  const emailValido = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const versaoTermos = () => (L ? L.VERSOES.termos : '1.0');

  /** Data de hoje menos N anos, no formato AAAA-MM-DD */
  const dataMenosAnos = (anos) => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - anos);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const DATA_MAX = dataMenosAnos(18);
  const idadeDe = (iso) => {
    const [a, m, d] = iso.split('-').map(Number);
    const hoje = new Date();
    let idade = hoje.getFullYear() - a;
    if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) idade--;
    return idade;
  };

  /* ─────────── Toast (mesmo visual da loja) ─────────── */
  const toast = (mensagem, icone = 'check') => {
    const caixa = $('#toasts');
    if (!caixa) return;
    const t = document.createElement('div');
    t.className = 'toast glass';
    t.setAttribute('role', 'status');
    t.innerHTML = `<i data-lucide="${icone}"></i><span>${escapar(mensagem)}</span>`;
    caixa.appendChild(t);
    icones();
    requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('visivel')));
    setTimeout(() => { t.classList.remove('visivel'); setTimeout(() => t.remove(), 700); }, 3400);
  };

  /* ─────────── Tradução dos erros do Supabase ─────────── */
  const traduzir = (erro) => {
    const m = String((erro && (erro.message || erro.error_description)) || erro || '');
    if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/email not confirmed/i.test(m)) return 'Você ainda não confirmou seu e-mail. Veja sua caixa de entrada.';
    if (/already registered|already been registered/i.test(m)) return 'Já existe uma conta com este e-mail. Entre ou recupere a senha.';
    if (/password should be at least|weak password/i.test(m)) return 'A senha precisa ter pelo menos 8 caracteres, com letras e números.';
    if (/should be different/i.test(m)) return 'A nova senha precisa ser diferente da atual.';
    if (/rate limit|security purposes|too many/i.test(m)) return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
    if (/expired|invalid.*(link|token)|otp/i.test(m)) return 'Este link expirou ou já foi usado. Peça um novo.';
    if (/failed to fetch|network/i.test(m)) return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
    if (/provider is not enabled|unsupported provider/i.test(m)) return 'O login com Google ainda não foi ativado nesta loja.';
    return 'Não foi possível concluir agora. Tente de novo em instantes.';
  };

  /* ─────────── Peças do formulário ─────────── */
  const olho = '<button type="button" class="ct-olho" data-ct-olho aria-label="Mostrar senha"><i data-lucide="eye"></i></button>';
  const campo = (id, rotulo, tipo, extra = '', ajuda = '') => `
    <div class="ct-campo${tipo === 'password' ? ' ct-campo--senha' : ''}">
      <input id="${id}" name="${id}" type="${tipo}" placeholder=" " ${extra}>
      <label for="${id}">${rotulo}</label>
      ${tipo === 'password' ? olho : ''}
      ${ajuda ? `<small class="ct-ajuda">${ajuda}</small>` : ''}
      <small class="ct-erro" data-erro-de="${id}"></small>
    </div>`;
  const check = (id, texto, obrigatorio = false) => `
    <label class="ct-check" for="${id}">
      <input type="checkbox" id="${id}" name="${id}" ${obrigatorio ? 'required' : ''}>
      <span class="ct-check__caixa" aria-hidden="true"><i data-lucide="check"></i></span>
      <span class="ct-check__texto">${texto}</span>
    </label>
    <small class="ct-erro" data-erro-de="${id}"></small>`;
  const google = (texto) => `
    <button type="button" class="ct-google" data-ct-google>
      <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18">
        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>
        <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/>
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"/>
      </svg>
      <span>${texto}</span>
    </button>
    <div class="ct-ou"><span>ou com e-mail</span></div>`;
  const regrasSenha = `
    <ul class="ct-regras" data-regras aria-label="Requisitos da senha">
      <li data-regra="tamanho"><i data-lucide="check"></i> 8 caracteres</li>
      <li data-regra="letra"><i data-lucide="check"></i> uma letra</li>
      <li data-regra="numero"><i data-lucide="check"></i> um número</li>
    </ul>`;
  const textoTermos = 'Tenho 18 anos ou mais e li e aceito os <a href="termos-de-uso.html" target="_blank" rel="noopener">Termos de Uso</a>. Fui informado da <a href="politica-de-privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a>.';
  const textoOfertas = 'Quero receber novidades e ofertas por e-mail. <em>Opcional; dá para cancelar quando quiser.</em>';
  const ajudaNascimento = 'Opcional. Usamos só para enviar uma mensagem no seu aniversário.';

  /* ─────────── Estrutura do modal ─────────── */
  const html = `
  <div class="ct" id="conta" hidden>
    <div class="ct__fundo" data-ct-fechar></div>
    <div class="ct__caixa" role="dialog" aria-modal="true" aria-labelledby="ct-titulo-entrar">
      <div class="ct__arte" aria-hidden="true">
        <img src="img/hero-estudio.jpg" alt="" loading="lazy" decoding="async">
        <div class="ct__arte-texto">
          <svg class="ct__logo" viewBox="0 0 320 90"><path d="M40 50 C 50 32, 74 26, 94 36 C 106 14, 146 8, 164 28 C 180 12, 214 12, 226 32 C 246 24, 272 32, 280 50"/><text x="166" y="82" text-anchor="middle">ÆTHER</text></svg>
          <p>Elegância que se veste.</p>
        </div>
      </div>

      <div class="ct__painel">
        <button type="button" class="ct__x" data-ct-fechar aria-label="Fechar"><i data-lucide="x"></i></button>
        ${configurado ? '' : '<p class="ct__aviso"><i data-lucide="info"></i> Modo de demonstração: o login ainda não foi ligado ao Supabase. Veja o arquivo LEIA-ME-CONTA.md.</p>'}

        <!-- ENTRAR -->
        <section class="ct-vista" data-vista="entrar">
          <p class="ct-eyebrow">Área do cliente</p>
          <h2 class="ct-titulo" id="ct-titulo-entrar">Bem-vindo de volta</h2>
          ${google('Entrar com Google')}
          <form class="ct-form" data-form="entrar" novalidate>
            ${campo('ct-entrar-email', 'E-mail', 'email', 'autocomplete="email" required')}
            ${campo('ct-entrar-senha', 'Senha', 'password', 'autocomplete="current-password" required')}
            <button type="button" class="ct-link ct-link--direita" data-ir="esqueci">Esqueci minha senha</button>
            <p class="ct-msg" data-msg aria-live="polite"></p>
            <button type="submit" class="ct-btn">Entrar</button>
          </form>
          <p class="ct-troca">Ainda não tem conta? <button type="button" class="ct-link" data-ir="cadastrar">Criar conta</button></p>
        </section>

        <!-- CADASTRAR -->
        <section class="ct-vista" data-vista="cadastrar" hidden>
          <p class="ct-eyebrow">Novo por aqui</p>
          <h2 class="ct-titulo" id="ct-titulo-cadastrar">Crie sua conta</h2>
          ${google('Cadastrar com Google')}
          <form class="ct-form" data-form="cadastrar" novalidate>
            <div class="ct-linha">
              ${campo('ct-cad-nome', 'Nome', 'text', 'autocomplete="given-name" maxlength="80" required')}
              ${campo('ct-cad-sobrenome', 'Sobrenome', 'text', 'autocomplete="family-name" maxlength="120" required')}
            </div>
            ${campo('ct-cad-email', 'E-mail', 'email', 'autocomplete="email" required')}
            ${campo('ct-cad-nascimento', 'Data de nascimento', 'date', `autocomplete="bday" min="1900-01-01" max="${DATA_MAX}"`, ajudaNascimento)}
            ${campo('ct-cad-senha', 'Crie uma senha', 'password', 'autocomplete="new-password" minlength="8" required')}
            ${regrasSenha}
            ${campo('ct-cad-senha2', 'Repita a senha', 'password', 'autocomplete="new-password" required')}
            ${check('ct-cad-termos', textoTermos, true)}
            ${check('ct-cad-ofertas', textoOfertas)}
            <p class="ct-msg" data-msg aria-live="polite"></p>
            <button type="submit" class="ct-btn">Criar conta</button>
          </form>
          <p class="ct-troca">Já tem conta? <button type="button" class="ct-link" data-ir="entrar">Entrar</button></p>
        </section>

        <!-- ESQUECI A SENHA -->
        <section class="ct-vista" data-vista="esqueci" hidden>
          <p class="ct-eyebrow">Recuperar acesso</p>
          <h2 class="ct-titulo" id="ct-titulo-esqueci">Esqueceu a senha?</h2>
          <p class="ct-texto">Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.</p>
          <form class="ct-form" data-form="esqueci" novalidate>
            ${campo('ct-esq-email', 'E-mail', 'email', 'autocomplete="email" required')}
            <p class="ct-msg" data-msg aria-live="polite"></p>
            <button type="submit" class="ct-btn">Enviar link</button>
          </form>
          <p class="ct-troca"><button type="button" class="ct-link" data-ir="entrar"><i data-lucide="arrow-left"></i> Voltar para entrar</button></p>
        </section>

        <!-- VERIFIQUE O E-MAIL -->
        <section class="ct-vista ct-vista--centro" data-vista="verifique" hidden>
          <div class="ct-selo"><i data-lucide="mail-check"></i></div>
          <p class="ct-eyebrow">Quase lá</p>
          <h2 class="ct-titulo" id="ct-titulo-verifique">Confirme seu e-mail</h2>
          <p class="ct-texto">Enviamos um link de confirmação para <strong data-email-enviado></strong>. Abra o e-mail e clique em <em>Confirmar meu cadastro</em> para concluir.</p>
          <p class="ct-texto ct-texto--suave">Não chegou? Veja a caixa de spam ou promoções.</p>
          <p class="ct-msg" data-msg aria-live="polite"></p>
          <button type="button" class="ct-btn ct-btn--contorno" data-ct-reenviar>Reenviar e-mail</button>
          <p class="ct-troca"><button type="button" class="ct-link" data-ir="entrar">Voltar para entrar</button></p>
        </section>

        <!-- NOVA SENHA -->
        <section class="ct-vista" data-vista="nova-senha" hidden>
          <p class="ct-eyebrow">Segurança</p>
          <h2 class="ct-titulo" id="ct-titulo-nova-senha">Crie uma nova senha</h2>
          <form class="ct-form" data-form="nova-senha" novalidate>
            ${campo('ct-nova-senha', 'Nova senha', 'password', 'autocomplete="new-password" minlength="8" required')}
            ${regrasSenha}
            ${campo('ct-nova-senha2', 'Repita a nova senha', 'password', 'autocomplete="new-password" required')}
            <p class="ct-msg" data-msg aria-live="polite"></p>
            <button type="submit" class="ct-btn">Salvar nova senha</button>
          </form>
        </section>

        <!-- COMPLETAR CADASTRO (primeiro acesso com Google) -->
        <section class="ct-vista" data-vista="completar" hidden>
          <p class="ct-eyebrow">Último passo</p>
          <h2 class="ct-titulo" id="ct-titulo-completar">Complete seu cadastro</h2>
          <p class="ct-texto">Confira seus dados e aceite os termos para usar sua conta.</p>
          <form class="ct-form" data-form="completar" novalidate>
            <div class="ct-linha">
              ${campo('ct-comp-nome', 'Nome', 'text', 'autocomplete="given-name" maxlength="80" required')}
              ${campo('ct-comp-sobrenome', 'Sobrenome', 'text', 'autocomplete="family-name" maxlength="120" required')}
            </div>
            ${campo('ct-comp-nascimento', 'Data de nascimento', 'date', `autocomplete="bday" min="1900-01-01" max="${DATA_MAX}"`, ajudaNascimento)}
            ${check('ct-comp-termos', textoTermos, true)}
            ${check('ct-comp-ofertas', textoOfertas)}
            <p class="ct-msg" data-msg aria-live="polite"></p>
            <button type="submit" class="ct-btn">Concluir cadastro</button>
          </form>
        </section>

        <!-- MINHA CONTA -->
        <section class="ct-vista" data-vista="conta" hidden>
          <p class="ct-eyebrow">Minha conta</p>
          <h2 class="ct-titulo" id="ct-titulo-conta">Olá<span data-conta-nome></span></h2>
          <p class="ct-texto ct-texto--suave" data-conta-email></p>

          <div class="ct-bloco" data-conta-dados>
            <div class="ct-bloco__topo">
              <h3 class="ct-bloco__titulo">Dados pessoais</h3>
              <button type="button" class="ct-editar" data-ct-editar><i data-lucide="pencil"></i> Editar</button>
            </div>
            <dl class="ct-resumo" data-conta-resumo>
              <div><dt>Nome</dt><dd data-r="nome">—</dd></div>
              <div><dt>Data de nascimento</dt><dd data-r="nascimento">—</dd></div>
              <div><dt>E-mail</dt><dd data-r="email">—</dd></div>
            </dl>
            <form class="ct-form" data-form="conta" novalidate hidden>
              <div class="ct-linha">
                ${campo('ct-conta-nome', 'Nome', 'text', 'autocomplete="given-name" maxlength="80" required')}
                ${campo('ct-conta-sobrenome', 'Sobrenome', 'text', 'autocomplete="family-name" maxlength="120" required')}
              </div>
              ${campo('ct-conta-nascimento', 'Data de nascimento', 'date', `autocomplete="bday" min="1900-01-01" max="${DATA_MAX}"`, ajudaNascimento)}
              <div class="ct-form__botoes">
                <button type="button" class="ct-btn ct-btn--contorno" data-ct-cancelar>Cancelar</button>
                <button type="submit" class="ct-btn">Salvar</button>
              </div>
            </form>
          </div>

          <div class="ct-bloco">
            <div class="ct-bloco__topo"><h3 class="ct-bloco__titulo">E-mails da ÆTHER</h3></div>
            <div class="ct-opcoes">
              <label class="ct-opcao"><span><strong>Mensagem de aniversário</strong><small data-dica-aniversario>Um e-mail no dia do seu aniversário</small></span><input type="checkbox" class="ct-chave" id="ct-conta-aniversario" data-preferencia="aniversario"></label>
              <label class="ct-opcao"><span><strong>Novidades e ofertas</strong><small>E-mails com lançamentos e promoções</small></span><input type="checkbox" class="ct-chave" id="ct-conta-ofertas" data-preferencia="ofertas"></label>
            </div>
          </div>

          <p class="ct-msg" data-msg aria-live="polite"></p>
          <div class="ct-acoes">
            <button type="button" class="ct-acao" data-ir="nova-senha"><i data-lucide="key-round"></i> Alterar senha</button>
            <a class="ct-acao" href="privacidade.html"><i data-lucide="shield"></i> Seus dados e privacidade</a>
            <button type="button" class="ct-acao" data-ct-sair><i data-lucide="log-out"></i> Sair</button>
            <button type="button" class="ct-acao ct-acao--perigo" data-ct-excluir><i data-lucide="trash-2"></i> Excluir minha conta</button>
          </div>
        </section>
      </div>
    </div>
  </div>`;

  document.body.insertAdjacentHTML('beforeend', html);
  const modal = $('#conta');
  const caixa = $('.ct__caixa', modal);
  const btnConta = $('#btn-conta');
  icones();

  /* ─────────── Estado ─────────── */
  let vistaAtual = 'entrar';
  let sessao = null;
  let perfil = null;
  let focoAntes = null;
  let emailPendente = '';

  const vista = (nome) => $(`[data-vista="${nome}"]`, modal);
  const msg = (nome, texto = '', tipo = 'erro') => {
    const el = $('[data-msg]', vista(nome));
    if (!el) return;
    el.textContent = texto;
    el.className = `ct-msg${texto ? ` ct-msg--${tipo}` : ''}`;
  };
  const erroCampo = (id, texto = '') => {
    const el = $(`[data-erro-de="${id}"]`, modal);
    const input = document.getElementById(id);
    if (el) el.textContent = texto;
    if (input) {
      input.toggleAttribute('aria-invalid', Boolean(texto));
      const c = input.closest('.ct-campo, .ct-check');
      if (c) c.classList.toggle('invalido', Boolean(texto));
    }
    return !texto;
  };
  const limparErros = (nome) => {
    $$('[data-erro-de]', vista(nome)).forEach((el) => erroCampo(el.dataset.erroDe, ''));
    msg(nome, '');
  };
  const ocupado = (form, sim, texto) => {
    const b = $('button[type="submit"]', form) || $('.ct-btn', form);
    if (!b) return;
    if (sim) { b.dataset.texto = b.textContent; b.textContent = texto || 'Aguarde…'; b.disabled = true; b.classList.add('ocupado'); }
    else { b.textContent = b.dataset.texto || b.textContent; b.disabled = false; b.classList.remove('ocupado'); }
  };
  const naoConfigurado = (nome) => {
    if (configurado) return false;
    msg(nome, 'O login ainda não está ativo nesta loja. Falta ligar o Supabase (veja LEIA-ME-CONTA.md).', 'erro');
    return true;
  };

  /* ─────────── Abrir, trocar de tela e fechar ─────────── */
  const mostrar = (nome) => {
    vistaAtual = nome;
    $$('.ct-vista', modal).forEach((v) => { v.hidden = v.dataset.vista !== nome; });
    caixa.setAttribute('aria-labelledby', `ct-titulo-${nome}`);
    modal.dataset.vista = nome;
    const painel = $('.ct__painel', modal);
    if (painel) painel.scrollTop = 0;
    if (nome === 'conta') { modoEdicao(false); preencherConta(); }
    if (nome === 'completar') preencherCompletar();
    const primeiro = $('input:not([type="checkbox"]), .ct-google', vista(nome));
    if (primeiro && !modal.hidden) setTimeout(() => primeiro.focus({ preventScroll: true }), reduzMovimento ? 0 : 120);
  };

  const abrir = (nome) => {
    if (!nome) nome = sessao ? (perfil && !perfil.termos_versao ? 'completar' : 'conta') : 'entrar';
    if (modal.hidden) {
      focoAntes = document.activeElement;
      modal.hidden = false;
      document.documentElement.classList.add('ct-travado');
      void modal.offsetWidth; // força o navegador a desenhar antes, para a animação de entrada acontecer
      modal.classList.add('aberto');
    }
    mostrar(nome);
  };

  const fechar = () => {
    if (modal.hidden) return;
    // Quem entrou com Google e não aceitou os termos sai da conta
    if (vistaAtual === 'completar' && sessao && perfil && !perfil.termos_versao && sb) {
      sb.auth.signOut();
      toast('Cadastro não concluído. Você saiu da conta.', 'info');
    }
    modal.classList.remove('aberto');
    document.documentElement.classList.remove('ct-travado');
    setTimeout(() => { modal.hidden = true; }, reduzMovimento ? 0 : 320);
    if (focoAntes && focoAntes.focus && document.contains(focoAntes)) focoAntes.focus({ preventScroll: true });
  };

  // Ícone do topo, link do menu do celular e #minha-conta
  if (btnConta) btnConta.addEventListener('click', () => abrir());
  document.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target.closest('[data-abrir-conta]') : null;
    if (!alvo) return;
    e.preventDefault();
    abrir();
  });

  modal.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    if (alvo.closest('[data-ct-fechar]')) { fechar(); return; }
    const ir = alvo.closest('[data-ir]');
    if (ir) {
      limparErros(ir.dataset.ir);
      // leva o e-mail digitado de uma tela para a outra
      const email = ($('input[type="email"]', vista(vistaAtual)) || {}).value;
      mostrar(ir.dataset.ir);
      const destino = $('input[type="email"]', vista(ir.dataset.ir));
      if (email && destino && !destino.value) destino.value = email;
      return;
    }
    const olhoBtn = alvo.closest('[data-ct-olho]');
    if (olhoBtn) {
      const input = olhoBtn.parentElement.querySelector('input');
      const mostrarSenha = input.type === 'password';
      input.type = mostrarSenha ? 'text' : 'password';
      olhoBtn.setAttribute('aria-label', mostrarSenha ? 'Esconder senha' : 'Mostrar senha');
      olhoBtn.innerHTML = `<i data-lucide="${mostrarSenha ? 'eye-off' : 'eye'}"></i>`;
      icones();
      return;
    }
    if (alvo.closest('[data-ct-google]')) entrarComGoogle();
    if (alvo.closest('[data-ct-reenviar]')) reenviarConfirmacao();
    if (alvo.closest('[data-ct-sair]')) sair();
    if (alvo.closest('[data-ct-excluir]')) excluirConta();
  });

  // Esc fecha; Tab fica preso dentro do modal
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); fechar(); return; }
    if (e.key !== 'Tab') return;
    const focaveis = $$('button:not([disabled]), a[href], input:not([disabled]), select', caixa)
      .filter((el) => el.offsetParent !== null);
    if (!focaveis.length) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
  });

  // Senha: requisitos acendem enquanto digita; erros somem ao corrigir
  modal.addEventListener('input', (e) => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement)) return;
    if (input.id) erroCampo(input.id, '');
    if (input.id === 'ct-cad-senha' || input.id === 'ct-nova-senha') {
      const v = input.value;
      const lista = $('[data-regras]', input.closest('.ct-vista'));
      if (lista) {
        lista.querySelector('[data-regra="tamanho"]').classList.toggle('ok', v.length >= 8);
        lista.querySelector('[data-regra="letra"]').classList.toggle('ok', /[a-zA-ZÀ-ÿ]/.test(v));
        lista.querySelector('[data-regra="numero"]').classList.toggle('ok', /\d/.test(v));
      }
    }
  });
  modal.addEventListener('change', (e) => {
    const input = e.target;
    if (input instanceof HTMLInputElement && input.type === 'checkbox' && input.id) erroCampo(input.id, '');
    if (input instanceof HTMLInputElement && input.type === 'date') input.classList.toggle('preenchido', Boolean(input.value));
  });

  /* ─────────── Validações ─────────── */
  const val = (id) => (document.getElementById(id).value || '').trim();
  const marcado = (id) => document.getElementById(id).checked;
  const senhaForte = (s) => s.length >= 8 && /[a-zA-ZÀ-ÿ]/.test(s) && /\d/.test(s);
  const validarNascimento = (id) => {
    const v = val(id);
    if (!v) return erroCampo(id, '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '1900-01-01') return erroCampo(id, 'Data inválida.');
    if (idadeDe(v) < 18) return erroCampo(id, 'Para ter uma conta é preciso ter 18 anos ou mais.');
    return erroCampo(id, '');
  };
  const focarPrimeiroErro = (nome) => {
    const el = $('[aria-invalid]', vista(nome));
    if (el) el.focus();
  };

  /* ─────────── Ações ─────────── */
  const formularios = {
    async entrar(form) {
      const ok = [
        erroCampo('ct-entrar-email', emailValido(val('ct-entrar-email')) ? '' : 'Digite um e-mail válido.'),
        erroCampo('ct-entrar-senha', val('ct-entrar-senha') ? '' : 'Digite sua senha.')
      ].every(Boolean);
      if (!ok) return focarPrimeiroErro('entrar');
      if (naoConfigurado('entrar')) return;
      ocupado(form, true, 'Entrando…');
      const { error } = await sb.auth.signInWithPassword({ email: val('ct-entrar-email'), password: document.getElementById('ct-entrar-senha').value });
      ocupado(form, false);
      if (error) {
        if (/email not confirmed/i.test(error.message)) {
          emailPendente = val('ct-entrar-email');
          $('[data-email-enviado]', modal).textContent = emailPendente;
          mostrar('verifique');
          msg('verifique', 'Você ainda não confirmou seu e-mail.', 'erro');
          return;
        }
        msg('entrar', traduzir(error));
        return;
      }
      form.reset();
    },

    async cadastrar(form) {
      const senha = document.getElementById('ct-cad-senha').value;
      const ok = [
        erroCampo('ct-cad-nome', val('ct-cad-nome').length >= 2 ? '' : 'Digite seu nome.'),
        erroCampo('ct-cad-sobrenome', val('ct-cad-sobrenome').length >= 2 ? '' : 'Digite seu sobrenome.'),
        erroCampo('ct-cad-email', emailValido(val('ct-cad-email')) ? '' : 'Digite um e-mail válido.'),
        validarNascimento('ct-cad-nascimento'),
        erroCampo('ct-cad-senha', senhaForte(senha) ? '' : 'Use 8 caracteres ou mais, com letras e números.'),
        erroCampo('ct-cad-senha2', document.getElementById('ct-cad-senha2').value === senha ? '' : 'As senhas não são iguais.'),
        erroCampo('ct-cad-termos', marcado('ct-cad-termos') ? '' : 'Para criar a conta, aceite os Termos de Uso.')
      ].every(Boolean);
      if (!ok) return focarPrimeiroErro('cadastrar');
      if (naoConfigurado('cadastrar')) return;

      const email = val('ct-cad-email');
      const textoDe = (id) => document.getElementById(id).closest('label').textContent.replace(/\s+/g, ' ').trim();
      ocupado(form, true, 'Criando conta…');
      const { data, error } = await sb.auth.signUp({
        email,
        password: senha,
        options: {
          emailRedirectTo: enderecoRetorno(),
          data: {
            nome: val('ct-cad-nome'),
            sobrenome: val('ct-cad-sobrenome'),
            data_nascimento: val('ct-cad-nascimento') || null,
            marketing: marcado('ct-cad-ofertas'),
            termos_versao: versaoTermos(),
            termos_texto: textoDe('ct-cad-termos'),
            marketing_texto: textoDe('ct-cad-ofertas'),
            navegador: navigator.userAgent.slice(0, 300)
          }
        }
      });
      ocupado(form, false);
      if (error) { msg('cadastrar', traduzir(error)); return; }
      if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        msg('cadastrar', 'Já existe uma conta com este e-mail. Entre ou recupere a senha.');
        return;
      }
      if (L) L.registrarAceite({ tipo: 'aceite-termos-cadastro', email, versoes: { termos: versaoTermos(), privacidade: L.VERSOES.privacidade }, ofertas: marcado('ct-cad-ofertas') });
      form.reset();
      $$('[data-regras] li', form).forEach((li) => li.classList.remove('ok'));
      if (data && data.session) return; // confirmação de e-mail desligada: já entrou
      emailPendente = email;
      $('[data-email-enviado]', modal).textContent = email;
      mostrar('verifique');
    },

    async esqueci(form) {
      if (!erroCampo('ct-esq-email', emailValido(val('ct-esq-email')) ? '' : 'Digite um e-mail válido.')) return focarPrimeiroErro('esqueci');
      if (naoConfigurado('esqueci')) return;
      ocupado(form, true, 'Enviando…');
      const { error } = await sb.auth.resetPasswordForEmail(val('ct-esq-email'), { redirectTo: enderecoRetorno() });
      ocupado(form, false);
      if (error && /rate limit|security purposes|too many/i.test(error.message)) { msg('esqueci', traduzir(error)); return; }
      // Mesma resposta exista ou não a conta (não revela quem é cliente)
      msg('esqueci', 'Se existir uma conta com este e-mail, você vai receber o link em alguns minutos. Veja também a caixa de spam.', 'ok');
    },

    async 'nova-senha'(form) {
      const senha = document.getElementById('ct-nova-senha').value;
      const ok = [
        erroCampo('ct-nova-senha', senhaForte(senha) ? '' : 'Use 8 caracteres ou mais, com letras e números.'),
        erroCampo('ct-nova-senha2', document.getElementById('ct-nova-senha2').value === senha ? '' : 'As senhas não são iguais.')
      ].every(Boolean);
      if (!ok) return focarPrimeiroErro('nova-senha');
      if (naoConfigurado('nova-senha')) return;
      if (!sessao) { msg('nova-senha', 'Este link expirou ou já foi usado. Peça um novo em “Esqueci minha senha”.'); return; }
      ocupado(form, true, 'Salvando…');
      const { error } = await sb.auth.updateUser({ password: senha });
      ocupado(form, false);
      if (error) { msg('nova-senha', traduzir(error)); return; }
      form.reset();
      $$('[data-regras] li', form).forEach((li) => li.classList.remove('ok'));
      toast('Senha alterada com sucesso', 'key-round');
      mostrar(perfil && !perfil.termos_versao ? 'completar' : 'conta');
    },

    async completar(form) {
      const ok = [
        erroCampo('ct-comp-nome', val('ct-comp-nome').length >= 2 ? '' : 'Digite seu nome.'),
        erroCampo('ct-comp-sobrenome', val('ct-comp-sobrenome').length >= 2 ? '' : 'Digite seu sobrenome.'),
        validarNascimento('ct-comp-nascimento'),
        erroCampo('ct-comp-termos', marcado('ct-comp-termos') ? '' : 'Para usar a conta, aceite os Termos de Uso.')
      ].every(Boolean);
      if (!ok) return focarPrimeiroErro('completar');
      if (naoConfigurado('completar') || !sessao) return;
      const agora = new Date().toISOString();
      const nascimento = val('ct-comp-nascimento') || null;
      const ofertas = marcado('ct-comp-ofertas');
      ocupado(form, true, 'Salvando…');
      const { error } = await sb.from('perfis').update({
        nome: val('ct-comp-nome'),
        sobrenome: val('ct-comp-sobrenome'),
        data_nascimento: nascimento,
        receber_aniversario: Boolean(nascimento),
        marketing: ofertas,
        marketing_atualizado_em: agora,
        termos_versao: versaoTermos(),
        termos_aceitos_em: agora,
        atualizado_em: agora
      }).eq('id', sessao.user.id);
      if (error) { ocupado(form, false); msg('completar', traduzir(error)); return; }
      const textoDe = (id) => document.getElementById(id).closest('label').textContent.replace(/\s+/g, ' ').trim();
      const registros = [
        { tipo: 'termos', concedido: true, texto: textoDe('ct-comp-termos') },
        { tipo: 'marketing', concedido: ofertas, texto: textoDe('ct-comp-ofertas') }
      ];
      if (nascimento) registros.push({ tipo: 'aniversario', concedido: true, texto: 'Informou a data de nascimento para receber mensagem de aniversário' });
      await registrar(registros);
      if (L) L.registrarAceite({ tipo: 'aceite-termos-cadastro', email: sessao.user.email, versoes: { termos: versaoTermos(), privacidade: L.VERSOES.privacidade }, ofertas, via: 'google' });
      ocupado(form, false);
      await carregarPerfil();
      enviarBoasVindas();
      toast('Cadastro concluído. Bem-vindo à ÆTHER!', 'sparkles');
      mostrar('conta');
    },

    async conta(form) {
      const ok = [
        erroCampo('ct-conta-nome', val('ct-conta-nome').length >= 2 ? '' : 'Digite seu nome.'),
        erroCampo('ct-conta-sobrenome', val('ct-conta-sobrenome').length >= 2 ? '' : 'Digite seu sobrenome.'),
        validarNascimento('ct-conta-nascimento')
      ].every(Boolean);
      if (!ok) return focarPrimeiroErro('conta');
      if (naoConfigurado('conta') || !sessao || !perfil) return;
      const agora = new Date().toISOString();
      const nascimento = val('ct-conta-nascimento') || null;
      const dados = {
        nome: val('ct-conta-nome'),
        sobrenome: val('ct-conta-sobrenome'),
        data_nascimento: nascimento,
        atualizado_em: agora
      };
      // Sem data não há mensagem de aniversário; quem informa a data pela primeira vez passa a receber
      let aniversarioMudou = null;
      if (!nascimento && perfil.receber_aniversario) { dados.receber_aniversario = false; aniversarioMudou = false; }
      if (nascimento && !perfil.data_nascimento && !perfil.receber_aniversario) { dados.receber_aniversario = true; aniversarioMudou = true; }

      ocupado(form, true, 'Salvando…');
      // .select() devolve a linha salva: assim temos certeza de que gravou no banco
      const { data: salvo, error } = await sb.from('perfis').update(dados).eq('id', sessao.user.id).select().maybeSingle();
      ocupado(form, false);
      if (error) { msg('conta', traduzir(error)); return; }
      if (!salvo) { msg('conta', 'Não foi possível salvar. Saia da conta, entre de novo e tente outra vez.'); return; }
      if (aniversarioMudou !== null) {
        await registrar([{ tipo: 'aniversario', concedido: aniversarioMudou, texto: aniversarioMudou ? 'Informou a data de nascimento em Minha conta' : 'Apagou a data de nascimento em Minha conta' }]);
      }
      perfil = salvo;
      modoEdicao(false);
      preencherConta();
      atualizarIcone();
      msg('conta', '');
      toast('Dados atualizados', 'check');
    }
  };

  modal.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    const nome = form.dataset.form;
    msg(nome, '');
    try {
      await formularios[nome](form);
    } catch (erro) {
      ocupado(form, false);
      msg(nome, traduzir(erro));
    }
  });

  /* ─────────── Supabase: perfil, registros e e-mails ─────────── */
  async function carregarPerfil() {
    if (!sb || !sessao) { perfil = null; return null; }
    const { data, error } = await sb.from('perfis').select('*').eq('id', sessao.user.id).maybeSingle();
    perfil = error ? null : data;
    return perfil;
  }

  async function registrar(lista) {
    if (!sb || !sessao) return;
    const linhas = lista.map((r) => ({
      usuario_id: sessao.user.id,
      tipo: r.tipo,
      concedido: r.concedido,
      versao: versaoTermos(),
      texto: r.texto,
      navegador: navigator.userAgent.slice(0, 300)
    }));
    await sb.from('registros_consentimento').insert(linhas);
  }

  function enviarBoasVindas() {
    if (!sb || !sessao || !perfil || perfil.boas_vindas_enviado_em || !perfil.termos_versao) return;
    if (!sessao.user.email_confirmed_at) return;
    sb.functions.invoke('boas-vindas', { body: {} }).catch(() => { /* tenta de novo no próximo acesso */ });
  }

  async function entrarComGoogle() {
    const nome = vistaAtual === 'cadastrar' ? 'cadastrar' : 'entrar';
    if (naoConfigurado(nome)) return;
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: enderecoRetorno() } });
    if (error) msg(nome, traduzir(error));
  }

  let esperaReenvio = 0;
  async function reenviarConfirmacao() {
    if (naoConfigurado('verifique')) return;
    if (!emailPendente) { mostrar('entrar'); return; }
    if (Date.now() < esperaReenvio) {
      msg('verifique', `Aguarde ${Math.ceil((esperaReenvio - Date.now()) / 1000)} segundos para reenviar.`, 'erro');
      return;
    }
    const { error } = await sb.auth.resend({ type: 'signup', email: emailPendente, options: { emailRedirectTo: enderecoRetorno() } });
    if (error) { msg('verifique', traduzir(error)); return; }
    esperaReenvio = Date.now() + 60000;
    msg('verifique', 'Enviamos de novo. Confira sua caixa de entrada.', 'ok');
  }

  async function sair() {
    if (!sb) return;
    await sb.auth.signOut();
    fechar();
    toast('Você saiu da sua conta', 'log-out');
  }

  async function excluirConta() {
    if (!sb || !sessao) return;
    const ok = window.confirm('Excluir sua conta? Seus dados de cadastro serão apagados. Dados de pedidos que a lei obriga a guardar (como notas fiscais) ficam guardados até o fim do prazo legal. Esta ação não pode ser desfeita.');
    if (!ok) return;
    const { error } = await sb.rpc('excluir_minha_conta');
    if (error) { msg('conta', traduzir(error)); return; }
    await sb.auth.signOut();
    fechar();
    toast('Sua conta foi excluída', 'trash-2');
  }

  /* ─────────── Preencher telas com os dados do perfil ─────────── */
  const definir = (id, v) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = Boolean(v); else el.value = v || '';
    if (el.type === 'date') el.classList.toggle('preenchido', Boolean(v));
  };
  const dataBR = (iso) => {
    if (!iso) return '';
    const [a, m, d] = String(iso).slice(0, 10).split('-');
    const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    return `${Number(d)} de ${meses[Number(m) - 1]} de ${a}`;
  };
  /**
   * Primeiro nome de QUEM está logado: o do cadastro (perfil desta conta) e, se ainda não
   * preencheu, o nome que veio da conta Google. Nunca usa dados de outra pessoa.
   */
  const primeiroNome = () => {
    const meta = (sessao && sessao.user && sessao.user.user_metadata) || {};
    const nome = (perfil && perfil.nome) || meta.given_name || meta.full_name || meta.name || '';
    return String(nome).trim().split(/\s+/)[0] || '';
  };

  function preencherConta() {
    if (!sessao) return;
    const p = perfil || {};
    const nome = primeiroNome();
    $('[data-conta-nome]', modal).textContent = nome ? `, ${nome}` : '';
    $('[data-conta-email]', modal).textContent = '';
    const resumo = $('[data-conta-resumo]', modal);
    $('[data-r="nome"]', resumo).textContent = [p.nome, p.sobrenome].filter(Boolean).join(' ') || '—';
    const ddNasc = $('[data-r="nascimento"]', resumo);
    ddNasc.textContent = p.data_nascimento ? dataBR(p.data_nascimento) : 'Não informada';
    ddNasc.classList.toggle('ct-vazio', !p.data_nascimento);
    $('[data-r="email"]', resumo).textContent = sessao.user.email || '—';
    // O formulário de edição só é preenchido quando não está sendo editado
    if (!modal.querySelector('[data-conta-dados]').classList.contains('editando')) {
      definir('ct-conta-nome', p.nome);
      definir('ct-conta-sobrenome', p.sobrenome);
      definir('ct-conta-nascimento', p.data_nascimento);
    }
    definir('ct-conta-aniversario', p.receber_aniversario);
    definir('ct-conta-ofertas', p.marketing);
    const dica = $('[data-dica-aniversario]', modal);
    if (dica) dica.textContent = p.data_nascimento ? 'Um e-mail no dia do seu aniversário' : 'Informe sua data de nascimento em Editar para ativar';
  }

  /** Alterna os dados pessoais entre "ver" e "editar" */
  function modoEdicao(ligar) {
    const bloco = $('[data-conta-dados]', modal);
    const form = $('[data-form="conta"]', modal);
    bloco.classList.toggle('editando', ligar);
    form.hidden = !ligar;
    $('[data-conta-resumo]', modal).hidden = ligar;
    $('[data-ct-editar]', modal).hidden = ligar;
    limparErros('conta');
    if (ligar) {
      const p = perfil || {};
      definir('ct-conta-nome', p.nome);
      definir('ct-conta-sobrenome', p.sobrenome);
      definir('ct-conta-nascimento', p.data_nascimento);
      setTimeout(() => document.getElementById('ct-conta-nome').focus({ preventScroll: true }), 50);
    } else {
      const editar = $('[data-ct-editar]', modal);
      if (editar && modal.contains(document.activeElement) && !document.activeElement.offsetParent) editar.focus({ preventScroll: true });
    }
  }

  /** As chaves de e-mail salvam sozinhas ao tocar */
  async function salvarPreferencia(input) {
    if (naoConfigurado('conta') || !sessao || !perfil) { input.checked = !input.checked; return; }
    const tipo = input.dataset.preferencia;
    const ligado = input.checked;
    if (tipo === 'aniversario' && ligado && !perfil.data_nascimento) {
      input.checked = false;
      msg('conta', 'Para receber a mensagem de aniversário, informe sua data de nascimento em Editar.');
      return;
    }
    msg('conta', '');
    const agora = new Date().toISOString();
    const dados = tipo === 'ofertas'
      ? { marketing: ligado, marketing_atualizado_em: agora, atualizado_em: agora }
      : { receber_aniversario: ligado, atualizado_em: agora };
    input.disabled = true;
    const { data: salvo, error } = await sb.from('perfis').update(dados).eq('id', sessao.user.id).select().maybeSingle();
    input.disabled = false;
    if (error || !salvo) {
      input.checked = !ligado;
      msg('conta', error ? traduzir(error) : 'Não foi possível salvar. Tente de novo.');
      return;
    }
    perfil = salvo;
    await registrar([{
      tipo: tipo === 'ofertas' ? 'marketing' : 'aniversario',
      concedido: ligado,
      texto: `${ligado ? 'Ativou' : 'Desativou'} ${tipo === 'ofertas' ? 'novidades e ofertas' : 'a mensagem de aniversário'} em Minha conta`
    }]);
    toast(tipo === 'ofertas'
      ? (ligado ? 'Você vai receber novidades e ofertas' : 'Você não vai mais receber ofertas')
      : (ligado ? 'Mensagem de aniversário ativada' : 'Mensagem de aniversário desativada'), ligado ? 'bell' : 'bell-off');
  }

  modal.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    if (alvo.closest('[data-ct-editar]')) modoEdicao(true);
    if (alvo.closest('[data-ct-cancelar]')) { modoEdicao(false); preencherConta(); }
  });
  modal.addEventListener('change', (e) => {
    const input = e.target;
    if (input instanceof HTMLInputElement && input.dataset.preferencia) salvarPreferencia(input);
  });
  function preencherCompletar() {
    if (!sessao) return;
    const p = perfil || {};
    const meta = sessao.user.user_metadata || {};
    const partes = String(meta.full_name || meta.name || '').trim().split(/\s+/);
    definir('ct-comp-nome', p.nome || partes[0] || '');
    definir('ct-comp-sobrenome', p.sobrenome || partes.slice(1).join(' '));
    definir('ct-comp-nascimento', p.data_nascimento);
  }

  // "Olá, Nome" no topo do site, ao lado do ícone de conta
  const saudacao = document.createElement('button');
  saudacao.type = 'button';
  saudacao.className = 'ct-saudacao';
  saudacao.hidden = true;
  saudacao.setAttribute('data-abrir-conta', '');
  // Fica antes da lupa de busca (primeiro item do topo)
  if (btnConta && btnConta.parentElement) btnConta.parentElement.insertBefore(saudacao, btnConta.parentElement.firstElementChild);

  function atualizarIcone() {
    if (!btnConta) return;
    btnConta.classList.toggle('logado', Boolean(sessao));
    const nome = sessao ? primeiroNome() : '';
    btnConta.setAttribute('aria-label', sessao ? `Minha conta${nome ? ` de ${nome}` : ''} (conectado)` : 'Entrar ou criar conta');
    saudacao.hidden = !(sessao && nome);
    saudacao.innerHTML = nome ? `<span>Olá,</span> ${escapar(nome)}` : '';
    saudacao.setAttribute('aria-label', nome ? `Olá, ${nome}. Abrir minha conta` : 'Abrir minha conta');
  }

  /* ─────────── Eventos de login ─────────── */
  async function aposEntrar(evento) {
    await carregarPerfil();
    atualizarIcone();
    if (tipoLink === 'recovery') return;
    if (!perfil || !perfil.termos_versao) { abrir('completar'); return; }
    enviarBoasVindas();
    if (evento === 'SIGNED_IN') {
      if (tipoLink === 'signup') {
        toast('E-mail confirmado. Seu cadastro foi concluído!', 'sparkles');
        abrir('conta');
      } else if (!modal.hidden && ['entrar', 'cadastrar', 'verifique'].includes(vistaAtual)) {
        toast(perfil.nome ? `Bem-vindo, ${perfil.nome}` : 'Bem-vindo', 'user');
        fechar();
      }
    }
  }

  const limparEnderecoDoLink = () => {
    if (veioDeLink) history.replaceState(history.state, '', location.pathname + location.search);
  };

  let entradaProcessada = '';
  if (sb) {
    sb.auth.onAuthStateChange((evento, novaSessao) => {
      sessao = novaSessao;
      // SIGNED_IN e INITIAL_SESSION podem chegar juntos: trata a entrada uma vez por pessoa
      if ((evento === 'SIGNED_IN' || evento === 'INITIAL_SESSION') && novaSessao) {
        if (entradaProcessada === novaSessao.user.id) { setTimeout(atualizarIcone, 0); return; }
        entradaProcessada = novaSessao.user.id;
      }
      if (evento === 'SIGNED_OUT') entradaProcessada = '';
      // Não chama o Supabase dentro deste callback (evita travas); agenda para depois
      setTimeout(async () => {
        if (evento === 'PASSWORD_RECOVERY') { atualizarIcone(); await carregarPerfil(); abrir('nova-senha'); limparEnderecoDoLink(); return; }
        if (evento === 'SIGNED_OUT') { perfil = null; atualizarIcone(); return; }
        if (evento === 'INITIAL_SESSION' && !novaSessao) {
          atualizarIcone();
          if (erroLink) { abrir('esqueci'); msg('esqueci', 'Este link expirou ou já foi usado. Peça um novo abaixo.'); limparEnderecoDoLink(); }
          return;
        }
        if ((evento === 'SIGNED_IN' || evento === 'INITIAL_SESSION') && novaSessao) {
          await aposEntrar(evento === 'INITIAL_SESSION' && tipoLink === 'signup' ? 'SIGNED_IN' : evento);
          limparEnderecoDoLink();
        }
        if (evento === 'USER_UPDATED') atualizarIcone();
      }, 0);
    });
  } else {
    atualizarIcone();
  }

  // Link do e-mail de aniversário: index.html#minha-conta
  if (location.hash === '#minha-conta') {
    history.replaceState(history.state, '', location.pathname + location.search);
    setTimeout(() => abrir(), 300);
  }

  window.AETHER_CONTA = { abrir, fechar, sessao: () => sessao, perfil: () => perfil, cliente: sb };
  if (sb) sb.auth.onAuthStateChange((evento) => {
    // Avisa outras partes do site (ex.: Minhas compras) que o login mudou
    setTimeout(() => document.dispatchEvent(new CustomEvent('aether:login', { detail: { evento } })), 0);
  });
})();
