/* =========================================================
   ÆTHER — Minhas compras e rastreio do pedido
   Aba nova dentro do painel do carrinho.
   - Logado: pedidos da conta (Supabase, tabela "pedidos").
   - Sem login: pedidos feitos neste aparelho (localStorage).
   A situação do pedido é atualizada pela loja (função atualizar_pedido
   no Supabase) ou, no futuro, pela transportadora. Nada é inventado.
   ========================================================= */
(function () {
  'use strict';

  const painel = document.getElementById('sacola');
  if (!painel) return;

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const escapar = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const icones = () => { if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); };
  const conta = () => window.AETHER_CONTA || {};
  const lerLocal = () => { try { return JSON.parse(localStorage.getItem('aether_pedidos') || '[]'); } catch (e) { return []; } };

  const dataHora = (iso) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')} · ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  };
  const dataCurta = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
  };

  /* Etapas do pedido, na ordem */
  const ETAPAS = [
    { id: 'recebido', nome: 'Pedido recebido', icone: 'receipt' },
    { id: 'pago', nome: 'Pagamento confirmado', icone: 'badge-check' },
    { id: 'separacao', nome: 'Em separação', icone: 'package' },
    { id: 'enviado', nome: 'Enviado', icone: 'package-check' },
    { id: 'em_transito', nome: 'Em trânsito', icone: 'truck' },
    { id: 'saiu_entrega', nome: 'Saiu para entrega', icone: 'map-pin' },
    { id: 'entregue', nome: 'Entregue', icone: 'house' }
  ];
  const nomeStatus = (status) => (status === 'cancelado' ? 'Cancelado' : (ETAPAS.find((e) => e.id === status) || ETAPAS[0]).nome);

  /* Pedido pago com Pix: ganha a etapa "Aguardando pagamento" logo depois de "Pedido recebido" */
  const ETAPA_AGUARDANDO = { id: 'aguardando', nome: 'Aguardando pagamento', icone: 'hourglass' };
  const ehPix = (p) => /^pix/i.test(String(p.pagamento || ''));
  const aguardandoPix = (p) => p.status === 'recebido' && ehPix(p);
  const etapasDe = (p) => (ehPix(p) ? [ETAPAS[0], ETAPA_AGUARDANDO, ...ETAPAS.slice(1)] : ETAPAS);
  const indiceDe = (p) => (aguardandoPix(p) ? 1 : etapasDe(p).findIndex((e) => e.id === p.status));
  const nomeStatusDe = (p) => (aguardandoPix(p) ? ETAPA_AGUARDANDO.nome : nomeStatus(p.status));
  const classeStatusDe = (p) => (aguardandoPix(p) ? 'aguardando' : p.status);

  /* ─────────── Abas no topo do painel ─────────── */
  const topo = $('.painel__topo', painel);
  topo.insertAdjacentHTML('afterend', `
    <div class="pd-abas" role="tablist" aria-label="Carrinho e pedidos">
      <button type="button" class="pd-aba ativa" role="tab" aria-selected="true" data-aba="carrinho"><i data-lucide="shopping-cart"></i> Carrinho</button>
      <button type="button" class="pd-aba" role="tab" aria-selected="false" data-aba="pedidos"><i data-lucide="package"></i> Minhas compras</button>
    </div>
    <div class="pd" id="pd" hidden>
      <div class="pd__lista" id="pd-lista" aria-live="polite"></div>
      <div class="pd__detalhe" id="pd-detalhe" hidden></div>
    </div>`);
  // Título "Minhas compras" ao lado do original (o original não é mexido, porque a loja atualiza o número de itens nele)
  const tituloCarrinho = $('.painel__titulo', painel);
  if (tituloCarrinho) tituloCarrinho.insertAdjacentHTML('afterend', '<h2 class="painel__titulo pd-titulo">Minhas compras</h2>');
  const caixa = $('#pd', painel);
  const lista = $('#pd-lista', painel);
  const detalhe = $('#pd-detalhe', painel);
  icones();

  let abaAtual = 'carrinho';
  let pedidos = [];
  let mapa = null;

  function trocarAba(aba) {
    abaAtual = aba;
    painel.classList.toggle('mostrando-pedidos', aba === 'pedidos');
    caixa.hidden = aba !== 'pedidos';
    $$('.pd-aba', painel).forEach((b) => {
      const ativa = b.dataset.aba === aba;
      b.classList.toggle('ativa', ativa);
      b.setAttribute('aria-selected', String(ativa));
    });
    if (aba === 'pedidos') { fecharDetalhe(); carregar(); }
  }

  painel.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    const aba = alvo.closest('[data-aba]');
    if (aba) { trocarAba(aba.dataset.aba); return; }
    const card = alvo.closest('[data-pedido]');
    if (card) { abrirDetalhe(card.dataset.pedido); return; }
    if (alvo.closest('[data-pd-voltar]')) { fecharDetalhe(); return; }
    const copiar = alvo.closest('[data-pd-copiar]');
    if (copiar) {
      const texto = copiar.dataset.pdCopiar;
      if (navigator.clipboard) navigator.clipboard.writeText(texto).then(() => { copiar.innerHTML = '<i data-lucide="check"></i> Copiado'; icones(); }).catch(() => {});
    }
  });

  /* ─────────── Carregar pedidos ─────────── */
  async function carregar() {
    const sb = conta().cliente;
    const sessao = conta().sessao ? conta().sessao() : null;
    lista.innerHTML = '<div class="pd-carregando"><span></span><span></span><span></span></div>';
    let daConta = [];
    let erro = false;
    if (sb && sessao) {
      const { data, error } = await sb.from('pedidos').select('*').order('criado_em', { ascending: false }).limit(50);
      if (error) erro = true; else daConta = data || [];
    }
    const locais = lerLocal().map((p) => ({ ...p, local: true }));
    pedidos = [...daConta, ...locais.filter((l) => !daConta.some((d) => d.numero === l.numero))];
    desenharLista(sessao, erro);
  }

  function desenharLista(sessao, erro) {
    const avisoLogin = sessao ? '' : `
      <div class="pd-aviso">
        <i data-lucide="user-round"></i>
        <div><strong>Entre na sua conta</strong><span>para acompanhar seus pedidos em qualquer aparelho.</span></div>
        <button type="button" class="pd-aviso__btn" data-abrir-conta>Entrar</button>
      </div>`;
    if (!pedidos.length) {
      lista.innerHTML = `${avisoLogin}
        <div class="pd-vazio">
          <div class="pd-vazio__icone"><i data-lucide="package-open"></i></div>
          <p class="pd-vazio__titulo">${erro ? 'Não foi possível carregar seus pedidos' : 'Nenhuma compra ainda'}</p>
          <p>${erro ? 'Verifique sua conexão e tente de novo.' : 'Quando você fizer um pedido, ele aparece aqui com o acompanhamento da entrega.'}</p>
        </div>`;
      icones();
      return;
    }
    lista.innerHTML = avisoLogin + pedidos.map((p) => {
      const fotos = (p.itens || []).slice(0, 3).map((i) => `<img src="${escapar(i.img)}" alt="" loading="lazy" width="44" height="55">`).join('');
      const qtd = (p.itens || []).reduce((s, i) => s + Number(i.qtd || 0), 0);
      const etapa = indiceDe(p);
      const progresso = p.status === 'cancelado' ? 0 : Math.max(0, etapa) / (etapasDe(p).length - 1);
      return `
        <button type="button" class="pd-card" data-pedido="${escapar(p.numero)}">
          <div class="pd-card__topo">
            <span class="pd-card__numero">Pedido ${escapar(p.numero)}</span>
            <span class="pd-status pd-status--${escapar(classeStatusDe(p))}">${escapar(nomeStatusDe(p))}</span>
          </div>
          <div class="pd-card__meio">
            <div class="pd-card__fotos">${fotos}</div>
            <div class="pd-card__info">
              <span>${escapar(dataCurta(p.criado_em))}</span>
              <span>${qtd} ${qtd === 1 ? 'peça' : 'peças'} · <strong>${brl(p.total)}</strong></span>
            </div>
            <i data-lucide="chevron-right" class="pd-card__seta"></i>
          </div>
          <div class="pd-barra"><span style="transform:scaleX(${progresso})"></span></div>
          ${p.local ? '<span class="pd-card__local">Salvo só neste aparelho</span>' : ''}
        </button>`;
    }).join('');
    icones();
  }

  /* ─────────── Detalhe e rastreio ─────────── */
  function abrirDetalhe(numero) {
    const p = pedidos.find((x) => x.numero === numero);
    if (!p) return;
    const etapa = indiceDe(p);
    const cancelado = p.status === 'cancelado';
    const eventos = (Array.isArray(p.eventos) ? p.eventos : []).slice().sort((a, b) => new Date(b.data) - new Date(a.data));
    const ent = p.entrega || {};
    const linhaTempo = etapasDe(p).map((e, i) => {
      const ev = (p.eventos || []).filter((x) => x.status === e.id).pop();
      const estado = cancelado ? 'futuro' : i < etapa ? 'feito' : i === etapa ? 'atual' : 'futuro';
      return `
        <li class="pd-passo pd-passo--${estado}">
          <span class="pd-passo__icone"><i data-lucide="${e.icone}"></i></span>
          <div class="pd-passo__texto">
            <strong>${e.nome}</strong>
            ${ev ? `<span>${escapar(dataHora(ev.data))}${ev.cidade ? ` · ${escapar(ev.cidade)}/${escapar(ev.uf || '')}` : ''}</span>` : ''}
          </div>
        </li>`;
    }).join('');
    const historico = eventos.map((ev) => `
      <li><span class="pd-hist__data">${escapar(dataHora(ev.data))}</span><span class="pd-hist__desc">${escapar(ev.descricao || nomeStatus(ev.status))}${ev.cidade ? ` <em>${escapar(ev.cidade)}/${escapar(ev.uf || '')}</em>` : ''}</span></li>`).join('');
    const itens = (p.itens || []).map((i) => `
      <li class="pd-item">
        <img src="${escapar(i.img)}" alt="" loading="lazy" width="52" height="65">
        <div><strong>${escapar(i.nome)}</strong><span>${[i.cor, i.tamanho && i.tamanho !== 'Único' ? `Tam. ${i.tamanho}` : ''].filter(Boolean).map(escapar).join(' · ')} · ${Number(i.qtd)}x</span></div>
        <span class="pd-item__preco">${brl(Number(i.preco) * Number(i.qtd))}</span>
      </li>`).join('');

    detalhe.innerHTML = `
      <button type="button" class="pd-voltar" data-pd-voltar><i data-lucide="arrow-left"></i> Minhas compras</button>
      <div class="pd-cabecalho">
        <div>
          <p class="pd-cabecalho__numero">Pedido ${escapar(p.numero)}</p>
          <p class="pd-cabecalho__data">Feito em ${escapar(dataCurta(p.criado_em))}</p>
        </div>
        <span class="pd-status pd-status--${escapar(classeStatusDe(p))}">${escapar(nomeStatusDe(p))}</span>
      </div>

      ${cancelado ? '<p class="pd-alerta"><i data-lucide="circle-x"></i> Este pedido foi cancelado. Se houve pagamento, o reembolso é feito pela mesma forma de pagamento.</p>' : `
      <div class="pd-previsao">
        <i data-lucide="calendar-clock"></i>
        <div><span>${p.status === 'entregue' ? 'Entregue' : 'Prazo de entrega'}</span><strong>${escapar(p.status === 'entregue' ? dataCurta((eventos[0] || {}).data) : (p.prazo || '—'))}</strong></div>
      </div>`}

      <div class="pd-mapa-caixa" id="pd-mapa-caixa">
        <div class="pd-mapa" id="pd-mapa"></div>
        <p class="pd-mapa__legenda" id="pd-mapa-legenda">Carregando mapa…</p>
      </div>

      ${p.codigo_rastreio ? `
      <div class="pd-rastreio">
        <div><span>${escapar(p.transportadora || 'Código de rastreio')}</span><strong>${escapar(p.codigo_rastreio)}</strong></div>
        <button type="button" class="pd-mini-btn" data-pd-copiar="${escapar(p.codigo_rastreio)}"><i data-lucide="copy"></i> Copiar</button>
      </div>` : ''}

      <h3 class="pd-subtitulo">Acompanhamento</h3>
      <ol class="pd-linha">${linhaTempo}</ol>

      ${aguardandoPix(p) ? `
      <section class="pd-pix" aria-labelledby="pd-pix-titulo">
        <h3 class="pd-subtitulo" id="pd-pix-titulo">Pagar com Pix</h3>
        <div class="pd-pix__corpo" id="pd-pix-corpo"><div class="pd-carregando"><span></span><span></span><span></span></div></div>
      </section>` : ''}

      ${historico ? `<details class="pd-hist"><summary>Histórico completo <i data-lucide="chevron-down"></i></summary><ul>${historico}</ul></details>` : ''}

      <h3 class="pd-subtitulo">Itens</h3>
      <ul class="pd-itens">${itens}</ul>

      <dl class="pd-totais">
        <div><dt>Subtotal</dt><dd>${brl(p.subtotal)}</dd></div>
        <div><dt>Entrega${p.frete_tipo ? ` · ${escapar(p.frete_tipo)}` : ''}</dt><dd>${Number(p.frete) ? brl(p.frete) : 'Grátis'}</dd></div>
        ${Number(p.desconto) ? `<div><dt>Descontos</dt><dd>− ${brl(p.desconto)}</dd></div>` : ''}
        <div class="pd-totais__total"><dt>Total</dt><dd>${brl(p.total)}</dd></div>
      </dl>

      <div class="pd-info">
        <div><span>Entrega em</span><strong>${escapar([ent.endereco, ent.numero].filter(Boolean).join(', '))}${ent.complemento ? ` — ${escapar(ent.complemento)}` : ''}<br>${escapar([ent.bairro, `${ent.cidade || ''}/${ent.uf || ''}`].filter(Boolean).join(' · '))} · CEP ${escapar(ent.cep || '')}</strong></div>
        <div><span>Pagamento</span><strong>${escapar(p.pagamento || '—')}</strong></div>
      </div>

      <div class="pd-ajuda">
        <a href="#" data-pd-zap target="_blank" rel="noopener">
          <i data-lucide="message-circle"></i>
          <span class="pd-ajuda__texto"><strong>Falar com a ÆTHER</strong><span>Dúvidas, trocas ou desistência da compra (até 7 dias após receber)</span></span>
        </a>
      </div>
      ${p.local ? '<p class="pd-nota">Este pedido foi feito sem conta e está salvo só neste aparelho. As atualizações de entrega chegam pelo seu e-mail.</p>' : ''}`;

    // Link do WhatsApp com o número da loja
    const zap = $('[data-pd-zap]', detalhe);
    if (zap && window.AETHER_LEGAL) {
      const mensagem = `Olá! Preciso de ajuda com o pedido ${p.numero}.`;
      zap.href = `https://wa.me/${window.AETHER_LEGAL.EMPRESA.whatsapp}?text=${encodeURIComponent(mensagem)}`;
    }

    lista.hidden = true;
    detalhe.hidden = false;
    detalhe.scrollTop = 0;
    const corpo = painel.querySelector('.pd');
    if (corpo) corpo.scrollTop = 0;
    icones();
    desenharMapa(p);
    if (aguardandoPix(p)) montarPix(p);
  }

  function fecharDetalhe() {
    pixVez += 1; // para de consultar o Pix do pedido que estava aberto
    fecharQrAmpliado();
    if (mapa) { mapa.remove(); mapa = null; }
    detalhe.hidden = true;
    detalhe.innerHTML = '';
    lista.hidden = false;
  }

  /* ─────────── Pagar com Pix (pedido aguardando pagamento) ─────────── */
  let pixVez = 0; // muda ao fechar o detalhe: consultas antigas param sozinhas

  const lerPixGuardados = () => { try { return JSON.parse(localStorage.getItem('aether_pix') || '{}') || {}; } catch (e) { return {}; } };
  const guardarPix = (numero, pix) => {
    try {
      const mapaPix = lerPixGuardados();
      mapaPix[numero] = { id: pix.id, copiaECola: pix.copiaECola, qrBase64: pix.qrBase64 || '', expiraEm: pix.expiraEm || null };
      const chaves = Object.keys(mapaPix);
      chaves.slice(0, Math.max(0, chaves.length - 10)).forEach((k) => { delete mapaPix[k]; });
      localStorage.setItem('aether_pix', JSON.stringify(mapaPix));
    } catch (e) { /* sem armazenamento */ }
  };
  // Ainda dá para pagar (com 20 s de folga)
  const pixValido = (pix) => Boolean(pix && pix.copiaECola && (!pix.expiraEm || Date.parse(pix.expiraEm) > Date.now() + 20000));

  /** Pedido sem conta (salvo neste aparelho): marca como pago aqui mesmo */
  const marcarLocalPago = (numero) => {
    try {
      const listaLocal = lerLocal();
      const p = listaLocal.find((x) => x && x.numero === numero);
      if (!p || p.status !== 'recebido') return;
      p.status = 'pago';
      p.eventos = [...(Array.isArray(p.eventos) ? p.eventos : []), { data: new Date().toISOString(), status: 'pago', descricao: 'Pagamento confirmado (Pix)' }];
      localStorage.setItem('aether_pedidos', JSON.stringify(listaLocal));
    } catch (e) { /* sem armazenamento */ }
  };

  const copiarTexto = async (texto) => {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch (e) {
      const campo = document.createElement('textarea');
      campo.value = texto;
      campo.setAttribute('readonly', '');
      campo.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.appendChild(campo);
      campo.select();
      campo.setSelectionRange(0, texto.length);
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (erro) { ok = false; }
      campo.remove();
      return ok;
    }
  };

  /* QR Code ampliado */
  let zoomQr = null;
  function fecharQrAmpliado() {
    if (zoomQr && !zoomQr.hidden) zoomQr.hidden = true;
  }
  const abrirQrAmpliado = (src) => {
    if (!zoomQr) {
      zoomQr = document.createElement('div');
      zoomQr.className = 'pd-qr-zoom';
      zoomQr.setAttribute('role', 'dialog');
      zoomQr.setAttribute('aria-modal', 'true');
      zoomQr.setAttribute('aria-label', 'QR Code do Pix ampliado');
      zoomQr.innerHTML = `
        <div class="pd-qr-zoom__caixa">
          <img alt="QR Code do Pix ampliado">
          <p>Aponte a câmera do app do seu banco para o QR Code.</p>
          <button type="button" class="pd-qr-zoom__fechar"><i data-lucide="x"></i> Fechar</button>
        </div>`;
      document.body.appendChild(zoomQr);
      zoomQr.addEventListener('click', (e) => {
        if (e.target === zoomQr || (e.target instanceof Element && e.target.closest('.pd-qr-zoom__fechar'))) fecharQrAmpliado();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && zoomQr && !zoomQr.hidden) { e.stopPropagation(); fecharQrAmpliado(); }
      }, true);
    }
    $('img', zoomQr).src = src;
    zoomQr.hidden = false;
    icones();
    $('.pd-qr-zoom__fechar', zoomQr).focus();
  };

  async function montarPix(p) {
    const vez = pixVez;
    const corpo = () => (vez === pixVez ? $('#pd-pix-corpo', detalhe) : null);
    const guardado = lerPixGuardados()[p.numero];
    if (pixValido(guardado)) { mostrarPix(p, guardado, vez); return; }

    // Pix registrado no pedido (pode ter sido gerado em outro aparelho)
    const idPix = (guardado && guardado.id) || p.pagamento_id;
    if (idPix) {
      try {
        const r = await fetch(`/api/pix-status?id=${encodeURIComponent(idPix)}&pix=1`, { cache: 'no-store' });
        const d = r.ok ? await r.json() : null;
        if (!corpo()) return;
        if (d && d.status === 'aprovado') { pixPago(p, vez); return; }
        if (d && d.status === 'pendente' && pixValido(d.pix)) { guardarPix(p.numero, d.pix); mostrarPix(p, d.pix, vez); return; }
      } catch (e) { /* segue para gerar um novo */ }
    }
    if (corpo()) mostrarGerar(p, vez, idPix ? 'O Pix deste pedido venceu.' : '');
  }

  function mostrarPix(p, pix, vez) {
    const caixaPix = vez === pixVez ? $('#pd-pix-corpo', detalhe) : null;
    if (!caixaPix) return;
    const validade = pix.expiraEm ? new Date(pix.expiraEm) : null;
    const qr = pix.qrBase64 ? `data:image/png;base64,${pix.qrBase64}` : '';
    caixaPix.innerHTML = `
      <p class="pd-pix__status" role="status"><span class="pd-pix__pulso" aria-hidden="true"></span> Aguardando o pagamento…</p>
      ${qr ? `
      <button type="button" class="pd-pix__qr" data-pd-ampliar aria-label="Ampliar o QR Code do Pix">
        <img src="${qr}" alt="QR Code do Pix" width="170" height="170">
        <span><i data-lucide="maximize-2"></i> Ampliar QR Code</span>
      </button>` : ''}
      <p class="pd-pix__texto">Copie o código e cole no app do seu banco, na opção <strong>Pix copia e cola</strong>${qr ? ', ou escaneie o QR Code' : ''}.</p>
      <button type="button" class="pd-pix__copiar" data-pd-copiar-pix><i data-lucide="copy"></i> Copiar código Pix</button>
      <code class="pd-pix__codigo">${escapar(pix.copiaECola)}</code>
      ${validade && !Number.isNaN(validade.getTime()) ? `<p class="pd-pix__validade">Válido até ${escapar(validade.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))}${validade.toDateString() === new Date().toDateString() ? ' de hoje' : ` de ${escapar(validade.toLocaleDateString('pt-BR'))}`}.</p>` : ''}`;
    icones();

    const ampliar = $('[data-pd-ampliar]', caixaPix);
    if (ampliar) ampliar.addEventListener('click', () => abrirQrAmpliado(qr));
    const copiar = $('[data-pd-copiar-pix]', caixaPix);
    let timer = null;
    copiar.addEventListener('click', async () => {
      const ok = await copiarTexto(pix.copiaECola);
      copiar.classList.toggle('copiado', ok);
      copiar.innerHTML = ok ? '<i data-lucide="check"></i> Copiado! Agora pague no app do banco' : 'Selecione o código abaixo e copie';
      icones();
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!document.contains(copiar)) return;
        copiar.classList.remove('copiado');
        copiar.innerHTML = '<i data-lucide="copy"></i> Copiar código Pix';
        icones();
      }, 4000);
    });

    // Pergunta a cada 5 s se já foi pago (só com o pedido aberto e a aba visível)
    const perguntar = async () => {
      if (vez !== pixVez) return;
      if (!pixValido(pix)) { mostrarGerar(p, vez, 'O Pix deste pedido venceu.'); return; }
      if (document.visibilityState === 'visible') {
        try {
          const r = await fetch(`/api/pix-status?id=${encodeURIComponent(pix.id)}`, { cache: 'no-store' });
          const d = r.ok ? await r.json() : null;
          if (vez !== pixVez) return;
          if (d && d.status === 'aprovado') { pixPago(p, vez); return; }
          if (d && d.status === 'cancelado') { mostrarGerar(p, vez, 'O Pix deste pedido venceu ou foi cancelado.'); return; }
        } catch (e) { /* sem conexão: tenta de novo */ }
      }
      setTimeout(perguntar, 5000);
    };
    setTimeout(perguntar, 5000);
  }

  /** Leva para checkout.html#pagar com os dados do pedido (o Pix já está guardado em aether_pix) */
  const abrirPaginaPagar = (p) => {
    try {
      sessionStorage.setItem('aether_pagar', JSON.stringify({
        numero: p.numero, nome: p.nome, email: p.email, itens: p.itens, total: p.total, prazo: p.prazo, entrega: p.entrega
      }));
    } catch (e) {
      return false;
    }
    location.href = 'checkout.html#pagar';
    return true;
  };

  function mostrarGerar(p, vez, aviso) {
    const caixaPix = vez === pixVez ? $('#pd-pix-corpo', detalhe) : null;
    if (!caixaPix) return;
    // Peça identificada pelo id ou, em pedidos antigos, pelo nome e cor (o servidor confere no catálogo)
    const podeGerar = Array.isArray(p.itens) && p.itens.length && p.itens.every((i) => i && (Number(i.id) > 0 || i.nome)) && p.email;
    caixaPix.innerHTML = podeGerar
      ? `${aviso ? `<p class="pd-pix__aviso">${escapar(aviso)}</p>` : ''}
         <p class="pd-pix__texto">Gere um novo Pix para pagar este pedido. O valor é o mesmo: <strong>${brl(p.total)}</strong>.</p>
         <button type="button" class="pd-pix__copiar" data-pd-gerar-pix><i data-lucide="qr-code"></i> Gerar novo Pix</button>
         <p class="pd-pix__erro" role="alert"></p>`
      : `<p class="pd-pix__texto">${escapar(aviso || 'O Pix deste pedido não está disponível.')} Fale com a ÆTHER pelo botão abaixo para concluir o pagamento.</p>`;
    icones();
    const gerar = $('[data-pd-gerar-pix]', caixaPix);
    if (!gerar) return;
    gerar.addEventListener('click', async () => {
      const erro = $('.pd-pix__erro', caixaPix);
      erro.textContent = '';
      gerar.disabled = true;
      gerar.innerHTML = '<i data-lucide="loader"></i> Gerando o Pix…';
      icones();
      try {
        const r = await fetch('/api/pix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            numero: p.numero,
            itens: p.itens.map((i) => ({ id: i.id, nome: i.nome, cor: i.cor, tamanho: i.tamanho, qtd: i.qtd })),
            frete: /expressa/i.test(String(p.frete_tipo || '')) ? 'expressa' : 'padrao',
            totalEsperado: Number(p.total),
            uf: (p.entrega || {}).uf || '',
            cliente: { email: p.email, nome: String(p.nome || '').trim().split(/\s+/)[0] || 'Cliente' },
            novo: Date.now()
          })
        });
        const d = await r.json().catch(() => null);
        if (vez !== pixVez) return;
        if (!r.ok || !d || !d.copiaECola) throw new Error((d && d.erro) || 'Não foi possível gerar o Pix agora.');
        // Confere se o valor é o mesmo do pedido (se não for, não deixa pagar por aqui)
        if (d.conta && Math.abs(Number(d.conta.total) - Number(p.total)) >= 0.01) {
          throw new Error('O valor deste pedido mudou. Fale com a ÆTHER para concluir o pagamento.');
        }
        guardarPix(p.numero, d);
        // Abre a página inteira de pagamento (a mesma tela final da compra)
        if (!abrirPaginaPagar(p)) mostrarPix(p, d, vez);
      } catch (e) {
        if (vez !== pixVez) return;
        gerar.disabled = false;
        gerar.innerHTML = '<i data-lucide="qr-code"></i> Gerar novo Pix';
        icones();
        erro.textContent = e.message || 'Não foi possível gerar o Pix agora. Tente de novo em instantes.';
      }
    });
  }

  async function pixPago(p, vez) {
    const caixaPix = vez === pixVez ? $('#pd-pix-corpo', detalhe) : null;
    if (caixaPix) {
      caixaPix.innerHTML = '<p class="pd-pix__status pd-pix__status--pago" role="status"><i data-lucide="badge-check"></i> Pagamento confirmado! Atualizando o pedido…</p>';
      icones();
    }
    fecharQrAmpliado();
    if (p.local) marcarLocalPago(p.numero);
    // Recarrega a lista e reabre o pedido já com a situação nova
    await new Promise((r) => setTimeout(r, 1200));
    if (vez !== pixVez) return;
    await carregar();
    if (vez !== pixVez) return;
    const atualizado = pedidos.find((x) => x.numero === p.numero);
    if (atualizado && !aguardandoPix(atualizado)) { fecharDetalhe(); abrirDetalhe(p.numero); return; }
    // A confirmação no servidor ainda não chegou: avisa e para de perguntar
    if (caixaPix && document.contains(caixaPix)) {
      caixaPix.innerHTML = '<p class="pd-pix__status pd-pix__status--pago" role="status"><i data-lucide="badge-check"></i> Pagamento recebido! A confirmação aparece aqui em instantes.</p>';
      icones();
    }
  }

  /* ─────────── Mapa (MapLibre: ruas nas cores da ÆTHER) ─────────── */
  let mapaPromessa = null;
  const carregarMapLibre = () => {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (mapaPromessa) return mapaPromessa;
    mapaPromessa = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'js/vendor/maplibre/maplibre-gl.css';
      document.head.appendChild(css);
      const s = document.createElement('script');
      s.src = 'js/vendor/maplibre/maplibre-gl.js';
      s.onload = () => resolve(window.maplibregl);
      s.onerror = () => { mapaPromessa = null; reject(new Error('mapa')); };
      document.head.appendChild(s);
    });
    return mapaPromessa;
  };

  // Converte "cidade/UF" em coordenadas [lng, lat] (só o nome da cidade é enviado; guarda para não perguntar de novo)
  const geocodificar = async (cidade, uf) => {
    if (!cidade) return null;
    const chave = `v2|${cidade}|${uf || ''}`.toLowerCase();
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem('aether_geo') || '{}'); } catch (e) { cache = {}; }
    if (cache[chave]) return cache[chave];
    const busca = `${cidade}${uf ? `, ${uf}` : ''}, Brasil`;
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&featureType=city&accept-language=pt-BR&q=${encodeURIComponent(busca)}`;
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      const d = await r.json();
      if (!d || !d[0]) return null;
      const ponto = [Number(d[0].lon), Number(d[0].lat)];
      // Relê antes de gravar: várias cidades são buscadas ao mesmo tempo
      try {
        const atual = JSON.parse(localStorage.getItem('aether_geo') || '{}');
        atual[chave] = ponto;
        localStorage.setItem('aether_geo', JSON.stringify(atual));
      } catch (e) { /* sem espaço */ }
      return ponto;
    } catch (e) {
      return null;
    }
  };

  // Curva suave entre dois pontos (fica mais elegante que uma reta)
  const curva = (a, b, passos = 48) => {
    const [x1, y1] = a;
    const [x2, y2] = b;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const cx = (x1 + x2) / 2 - dy * 0.18;
    const cy = (y1 + y2) / 2 + dx * 0.18;
    const pts = [];
    for (let i = 0; i <= passos; i++) {
      const t = i / passos;
      pts.push([(1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2, (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2]);
    }
    return pts;
  };
  const linha = (coords) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });

  // Mapa de ruas (OpenFreeMap "Liberty", gratuito e liberado para uso comercial),
  // repintado nas cores da ÆTHER: fundo marfim, avenidas douradas, ruas brancas.
  const ESTILO_MAPA = 'https://tiles.openfreemap.org/styles/liberty';
  const CORES = {
    fundo: '#f4f0e8',
    residencial: '#efe9de',
    uso: '#ebe5d9',
    verde: '#e1e4d3',
    agua: '#cdd8dd',
    predio: '#e7e0d3',
    rua: '#ffffff',
    ruaBorda: '#e2d9c8',
    secundaria: '#f1e3bd',
    secundariaBorda: '#dcc896',
    avenida: '#d7b56c',
    avenidaBorda: '#b8954f',
    trilho: '#cfc6b6',
    divisa: '#c8bda8',
    texto: '#3b3631',
    textoForte: '#141312',
    halo: '#f7f3ea'
  };

  const pintarMapa = (m) => {
    const camadas = m.getStyle().layers;
    const cor = (id, prop, valor) => { if (m.getLayer(id)) { try { m.setPaintProperty(id, prop, valor); } catch (e) { /* ignora */ } } };
    const esconder = (id) => { if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none'); };

    camadas.forEach(({ id, type }) => {
      // Ícones de lojas, setas de mão única, placas de rodovia e prédios 3D: ficam de fora (visual limpo)
      if (/^poi_|one_way|shield|building-3d|natural_earth|airport|hatching/.test(id)) { esconder(id); return; }
      if (type === 'background') return cor(id, 'background-color', CORES.fundo);
      if (type === 'fill') {
        if (/water/.test(id)) return cor(id, 'fill-color', CORES.agua);
        if (/park|grass|wood|wetland|pitch|cemetery/.test(id)) return cor(id, 'fill-color', CORES.verde);
        if (/residential/.test(id)) return cor(id, 'fill-color', CORES.residencial);
        if (/building/.test(id)) { cor(id, 'fill-color', CORES.predio); return cor(id, 'fill-outline-color', CORES.ruaBorda); }
        return cor(id, 'fill-color', CORES.uso);
      }
      if (type === 'line') {
        if (/waterway/.test(id)) return cor(id, 'line-color', CORES.agua);
        if (/boundary/.test(id)) return cor(id, 'line-color', CORES.divisa);
        if (/rail/.test(id)) return cor(id, 'line-color', CORES.trilho);
        if (/park_outline/.test(id)) return cor(id, 'line-color', CORES.verde);
        const borda = /casing/.test(id);
        if (/motorway|trunk_primary/.test(id)) return cor(id, 'line-color', borda ? CORES.avenidaBorda : CORES.avenida);
        if (/secondary_tertiary/.test(id)) return cor(id, 'line-color', borda ? CORES.secundariaBorda : CORES.secundaria);
        if (/road|bridge|tunnel/.test(id)) return cor(id, 'line-color', borda ? CORES.ruaBorda : CORES.rua);
      }
      if (type === 'symbol') {
        const forte = /label_(city|state|country)/.test(id);
        cor(id, 'text-color', /water/.test(id) ? '#7b8f99' : forte ? CORES.textoForte : CORES.texto);
        cor(id, 'text-halo-color', CORES.halo);
        cor(id, 'text-halo-width', 1.4);
      }
    });
  };

  const SVG = {
    caminhao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>',
    casa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    certo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
  };

  /** Marcadores no estilo de app de entrega: gota preta e dourada para a entrega, círculo dourado para onde o pedido está */
  const elementoPino = (classe, rotulo) => {
    const el = document.createElement('div');
    const rot = rotulo ? `<em class="pd-pino__rotulo">${escapar(rotulo)}</em>` : '';
    if (classe === 'destino' || classe === 'entregue') {
      el.className = 'pd-marca pd-marca--gota';
      el.innerHTML = `${rot}<span class="pd-gota pd-gota--${classe}"><span class="pd-gota__icone">${classe === 'entregue' ? SVG.certo : SVG.casa}</span></span>`;
    } else if (classe === 'atual') {
      el.className = 'pd-marca pd-marca--atual';
      el.innerHTML = `<span class="pd-agora">${SVG.caminhao}</span>${rot}`;
    } else {
      el.className = 'pd-marca pd-marca--origem';
      el.innerHTML = `<span class="pd-saida"></span>${rot}`;
    }
    return el;
  };

  async function desenharMapa(p) {
    const caixaMapa = $('#pd-mapa-caixa', detalhe);
    const legenda = $('#pd-mapa-legenda', detalhe);
    const ent = p.entrega || {};
    const comCidade = (Array.isArray(p.eventos) ? p.eventos : []).filter((e) => e && e.cidade);
    const origemEv = comCidade[0] || null;
    const atualEv = comCidade.length > 1 ? comCidade[comCidade.length - 1] : null;
    const entregue = p.status === 'entregue';
    try {
      const [ml, origem, atual, destino] = await Promise.all([
        carregarMapLibre(),
        origemEv ? geocodificar(origemEv.cidade, origemEv.uf) : null,
        atualEv ? geocodificar(atualEv.cidade, atualEv.uf) : null,
        geocodificar(ent.cidade, ent.uf)
      ]);
      if (!document.contains(caixaMapa)) return; // fechou o detalhe enquanto carregava
      if (!destino && !origem) { caixaMapa.hidden = true; return; }

      const centro = destino || origem;
      mapa = new ml.Map({
        container: $('#pd-mapa', detalhe),
        style: ESTILO_MAPA,
        maxZoom: 18,
        center: centro,
        zoom: 4.6,
        attributionControl: false,
        cooperativeGestures: false,
        dragRotate: false,
        pitchWithRotate: false,
        scrollZoom: true, // zoom com a rodinha, pinça no celular ou dois cliques (sem botões)
        doubleClickZoom: true,
        touchZoomRotate: true
      });
      mapa.touchZoomRotate.disableRotation();
      // Créditos do mapa (obrigatórios): ficam recolhidos num "i" discreto
      mapa.addControl(new ml.AttributionControl({ compact: true }), 'bottom-left');

      mapa.on('load', () => {
        if (!mapa) return;
        const creditos = mapa.getContainer().querySelector('.maplibregl-ctrl-attrib');
        if (creditos) creditos.classList.remove('maplibregl-compact-show');
        pintarMapa(mapa);

        // Rota: trecho percorrido (dourado com contorno branco) e o que falta (tracejado escuro)
        const agora = atual || origem;
        if (origem && agora && agora !== origem) {
          mapa.addSource('pd-feito', { type: 'geojson', data: linha(curva(origem, agora)) });
          mapa.addLayer({ id: 'pd-feito-borda', type: 'line', source: 'pd-feito', paint: { 'line-color': '#ffffff', 'line-width': 8 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
          mapa.addLayer({ id: 'pd-feito', type: 'line', source: 'pd-feito', paint: { 'line-color': '#b48a45', 'line-width': 4.5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
        }
        if (agora && destino && !entregue) {
          mapa.addSource('pd-falta', { type: 'geojson', data: linha(curva(agora, destino)) });
          mapa.addLayer({ id: 'pd-falta', type: 'line', source: 'pd-falta', paint: { 'line-color': '#141312', 'line-width': 2.5, 'line-opacity': 0.6, 'line-dasharray': [1.2, 1.8] }, layout: { 'line-cap': 'round' } });
        }
        // Aparece só depois de pintado (sem "piscar" as cores originais)
        mapa.getContainer().classList.add('pronto');
      });

      // Marcadores (pino de entrega aponta para baixo, como nos apps de entrega)
      if (origem && (atual || !entregue)) new ml.Marker({ element: elementoPino('origem', atual ? '' : origemEv.cidade), anchor: 'center' }).setLngLat(origem).addTo(mapa);
      if (atual && !entregue) new ml.Marker({ element: elementoPino('atual', atualEv.cidade), anchor: 'center' }).setLngLat(atual).addTo(mapa);
      if (destino) new ml.Marker({ element: elementoPino(entregue ? 'entregue' : 'destino', ent.cidade), anchor: 'bottom' }).setLngLat(destino).addTo(mapa);

      // Enquadramento: nível de ruas quando é uma cidade só; o trajeto inteiro quando há rota
      const pontos = [origem, atual, destino].filter(Boolean);
      if (entregue && destino) {
        mapa.jumpTo({ center: destino, zoom: 14 });
      } else if (pontos.length > 1) {
        const b = new ml.LngLatBounds(pontos[0], pontos[0]);
        pontos.forEach((pt) => b.extend(pt));
        mapa.fitBounds(b, { padding: { top: 70, bottom: 40, left: 60, right: 60 }, maxZoom: 13, duration: 0 });
      } else {
        mapa.jumpTo({ center: centro, zoom: 13 });
      }
      setTimeout(() => mapa && mapa.resize(), 80);

      legenda.textContent = !comCidade.length
        ? `O pedido ainda não saiu. Assim que for enviado, o mapa mostra o caminho até ${ent.cidade || 'você'}.`
        : entregue
          ? `Pedido entregue em ${ent.cidade}/${ent.uf}.`
          : `Última localização: ${(atualEv || origemEv).cidade}/${(atualEv || origemEv).uf || ''}. Localização aproximada, por cidade.`;
    } catch (e) {
      if (caixaMapa) caixaMapa.hidden = true;
    }
  }

  /* ─────────── Atualizações e atalhos ─────────── */
  document.addEventListener('aether:login', (e) => {
    const evento = e.detail && e.detail.evento;
    if (evento === 'USER_UPDATED' || evento === 'TOKEN_REFRESHED') return; // não mudou quem está logado
    if (abaAtual === 'pedidos') { fecharDetalhe(); carregar(); }
  });
  // Pedidos deste aparelho foram enviados para a conta, ou a pessoa voltou para a aba:
  // recarrega a lista (só se ela estiver aberta e sem um pedido aberto em detalhe)
  const recarregarLista = () => { if (abaAtual === 'pedidos' && detalhe.hidden) carregar(); };
  document.addEventListener('aether:pedidos-mudaram', recarregarLista);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') recarregarLista(); });

  // Ao fechar o painel, volta para a aba do carrinho
  new MutationObserver(() => {
    if (!painel.classList.contains('aberto') && abaAtual !== 'carrinho') trocarAba('carrinho');
  }).observe(painel, { attributes: true, attributeFilter: ['class'] });

  // index.html#minhas-compras abre direto a aba (link do checkout)
  if (location.hash === '#minhas-compras') {
    history.replaceState(history.state, '', location.pathname + location.search);
    setTimeout(() => {
      const btn = document.getElementById('btn-sacola');
      if (btn) btn.click();
      setTimeout(() => trocarAba('pedidos'), 150);
    }, 600);
  }

  window.AETHER_PEDIDOS = { abrirAba: trocarAba };
})();
