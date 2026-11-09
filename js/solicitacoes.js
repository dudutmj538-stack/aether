/* =========================================================
   ÆTHER — Formulários das páginas legais
   (desistência, pedidos sobre dados, descadastro e dados do navegador)

   Sem servidor, o pedido é registrado neste navegador e o e-mail já sai
   pronto no aplicativo de e-mail da pessoa. Quando o site tiver backend,
   troque abrirEmail() por um envio (fetch) para o seu servidor.
   ========================================================= */
(function () {
  'use strict';

  const L = window.AETHER_LEGAL;
  if (!L) return;
  const { EMPRESA, escapar } = L;

  const emailValido = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const protocolo = () => {
    const d = new Date();
    const data = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `AE-${data}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  };
  const linkEmail = (para, assunto, corpo) =>
    `mailto:${para}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;

  const dataHora = () => new Date().toLocaleString('pt-BR');

  /**
   * Liga um formulário: valida, gera protocolo, registra e prepara o e-mail.
   */
  const ligar = (form, cfg) => {
    if (!form) return;
    const caixa = form.parentElement;
    const erro = form.querySelector('[data-erro]');
    const ok = caixa.querySelector('[data-ok]');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const dados = Object.fromEntries(new FormData(form).entries());
      Object.keys(dados).forEach((k) => { dados[k] = String(dados[k]).trim(); });
      const problema = cfg.validar(dados);
      if (problema) {
        erro.textContent = problema;
        const campo = form.querySelector(`[name="${problema.campo || ''}"]`);
        if (campo) campo.focus();
        return;
      }
      erro.textContent = '';
      const prot = protocolo();
      L.registrarAceite({ tipo: cfg.tipo, protocolo: prot, ...cfg.registro(dados) });
      if (cfg.depois) cfg.depois(dados, prot);

      const href = linkEmail(cfg.para, `${cfg.assunto(dados)} — protocolo ${prot}`, cfg.corpo(dados, prot));
      ok.innerHTML = `
        <p><strong>Pedido registrado. Protocolo ${escapar(prot)}</strong> (${escapar(dataHora())}).</p>
        <p>${cfg.mensagem}</p>
        <p>Para concluir, envie o e-mail que abrimos no seu aplicativo de e-mail. Se ele não abriu,
          <a href="${href}">clique aqui</a> ou escreva para <a href="mailto:${escapar(cfg.para)}">${escapar(cfg.para)}</a> informando o protocolo.</p>`;
      ok.hidden = false;
      form.hidden = true;
      ok.setAttribute('tabindex', '-1');
      ok.focus();
      window.location.href = href;
    });
  };

  /* Desistência (arrependimento — CDC, art. 49) */
  ligar(document.getElementById('form-desistencia'), {
    tipo: 'desistencia-da-compra',
    para: EMPRESA.email,
    validar: (d) => {
      if (d.nome.length < 3) return Object.assign(new String('Digite o seu nome completo.'), { campo: 'nome' });
      if (!emailValido(d.email)) return Object.assign(new String('Digite um e-mail válido.'), { campo: 'email' });
      if (d.pedido.length < 3) return Object.assign(new String('Informe o número do pedido.'), { campo: 'pedido' });
      return null;
    },
    registro: (d) => ({ email: d.email, pedido: d.pedido }),
    assunto: (d) => `Desistência da compra ${d.pedido}`,
    corpo: (d, p) => `Olá, quero desistir da compra, conforme o art. 49 do Código de Defesa do Consumidor.\n\nProtocolo: ${p}\nData: ${dataHora()}\nNome: ${d.nome}\nE-mail: ${d.email}\nPedido: ${d.pedido}\nMotivo (opcional): ${d.motivo || '—'}\n`,
    mensagem: 'Vamos responder com as instruções e o código de postagem para a devolução. O reembolso é integral, incluindo o frete.'
  });

  /* Pedidos sobre dados (LGPD, art. 18) */
  ligar(document.getElementById('form-direitos'), {
    tipo: 'pedido-lgpd',
    para: EMPRESA.emailPrivacidade,
    validar: (d) => {
      if (!d.tipo) return Object.assign(new String('Escolha o que você quer pedir.'), { campo: 'tipo' });
      if (d.nome.length < 3) return Object.assign(new String('Digite o seu nome completo.'), { campo: 'nome' });
      if (!emailValido(d.email)) return Object.assign(new String('Digite um e-mail válido.'), { campo: 'email' });
      return null;
    },
    registro: (d) => ({ pedido: d.tipo, email: d.email }),
    assunto: (d) => `Pedido LGPD: ${d.tipo}`,
    corpo: (d, p) => `Olá, faço o seguinte pedido com base no art. 18 da LGPD.\n\nProtocolo: ${p}\nData: ${dataHora()}\nPedido: ${d.tipo}\nNome: ${d.nome}\nE-mail: ${d.email}\nDetalhes: ${d.detalhes || '—'}\n`,
    mensagem: 'Podemos pedir uma confirmação de identidade antes de entregar ou apagar dados, para proteger você. O prazo de resposta completa é de até 15 dias.'
  });

  /* Descadastro de e-mails de ofertas */
  ligar(document.getElementById('form-descadastro'), {
    tipo: 'descadastro-marketing',
    para: EMPRESA.emailPrivacidade,
    validar: (d) => (emailValido(d.email) ? null : Object.assign(new String('Digite um e-mail válido.'), { campo: 'email' })),
    registro: (d) => ({ email: d.email }),
    depois: (d, p) => L.registrarConsentimento({ tipo: 'marketing', concedido: false, email: d.email, origem: `descadastro (${p})` }),
    assunto: () => 'Descadastro de e-mails de ofertas',
    corpo: (d, p) => `Olá, não quero mais receber e-mails de ofertas.\n\nProtocolo: ${p}\nData: ${dataHora()}\nE-mail: ${d.email}\n`,
    mensagem: 'O seu e-mail sai da lista de ofertas. Os e-mails sobre pedidos já feitos continuam sendo enviados.'
  });

  /* Estado dos cookies */
  const estadoCookies = document.getElementById('estado-cookies');
  const mostrarEstado = () => {
    if (!estadoCookies) return;
    const c = L.consentimento.obter();
    if (!c) { estadoCookies.textContent = 'Você ainda não fez uma escolha sobre cookies. Hoje o site usa apenas o armazenamento necessário.'; return; }
    const sim = (v) => (v ? 'permitido' : 'recusado');
    estadoCookies.textContent = `Sua escolha em ${new Date(c.data).toLocaleString('pt-BR')}: necessários (sempre ativos), estatísticas ${sim(c.estatisticas)}, marketing ${sim(c.marketing)}.`;
  };
  mostrarEstado();
  document.addEventListener('aether:consentimento', mostrarEstado);

  /* Dados neste navegador */
  const btnVer = document.getElementById('ver-registros');
  const caixaReg = document.getElementById('registros');
  if (btnVer && caixaReg) {
    btnVer.addEventListener('click', () => {
      const abrir = caixaReg.hidden;
      if (abrir) {
        const r = L.lerRegistros();
        caixaReg.textContent = JSON.stringify(r, null, 2);
      }
      caixaReg.hidden = !abrir;
      btnVer.setAttribute('aria-expanded', String(abrir));
      btnVer.textContent = abrir ? 'Ocultar registros' : 'Ver registros';
    });
  }
  const btnApagar = document.getElementById('apagar-navegador');
  if (btnApagar) {
    btnApagar.addEventListener('click', () => {
      if (!window.confirm('Apagar o carrinho, os favoritos, as escolhas de privacidade e os registros guardados neste navegador?')) return;
      try {
        Object.keys(localStorage).filter((k) => k.indexOf('aether_') === 0).forEach((k) => localStorage.removeItem(k));
      } catch (e) { /* sem armazenamento */ }
      if (caixaReg) { caixaReg.hidden = true; caixaReg.textContent = ''; }
      if (btnVer) { btnVer.setAttribute('aria-expanded', 'false'); btnVer.textContent = 'Ver registros'; }
      const aviso = document.getElementById('apagado');
      if (aviso) aviso.hidden = false;
      mostrarEstado();
    });
  }
})();
