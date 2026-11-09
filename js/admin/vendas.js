/* =========================================================
   ÆTHER — Painel: vendas, detalhe do pedido, envio, rastreio e etiqueta
   ========================================================= */
(function () {
  'use strict';
  const A = window.ADM;
  const { $, $$, escapar, brl, data, dataHora, tempoAtras, selo, STATUS, PAGOS, PARA_ENVIAR, A_CAMINHO, estado, toast } = A;

  const QRCODE = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  const CODIGO_BARRAS = 'https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js';
  const SITE = () => location.origin;
  const TRANSPORTADORAS = ['Correios', 'Jadlog', 'Loggi', 'J&T Express', 'Total Express', 'Entrega própria', 'Outra'];
  const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

  const pedidoPorNumero = (numero) => estado.pedidos.find((p) => p.numero === numero) || null;
  const qtdPecas = (p) => (Array.isArray(p.itens) ? p.itens : []).reduce((s, i) => s + (Number(i.qtd) || 0), 0);
  const resumoItens = (p) => (Array.isArray(p.itens) ? p.itens : []).map((i) => `${Number(i.qtd) || 1}× ${i.nome}${i.cor ? ` ${i.cor}` : ''}`).join(', ');
  const fotoItem = (i) => {
    if (i.img) return i.img;
    const prod = A.produtoDoItem(i);
    return prod ? prod.foto : '';
  };
  const enderecoLinhas = (e = {}) => [
    [e.endereco, e.numero].filter(Boolean).join(', ') + (e.complemento ? ` — ${e.complemento}` : ''),
    [e.bairro, [e.cidade, e.uf].filter(Boolean).join('/')].filter(Boolean).join(' · '),
    e.cep ? `CEP ${e.cep}` : ''
  ].filter(Boolean);
  const origemSalva = () => { try { return JSON.parse(localStorage.getItem('aether_admin_origem') || '{}') || {}; } catch (e) { return {}; } };

  /* ─────────── Linhas das listas ─────────── */
  const linhaPedido = (p, extras = '') => `
    <article class="ad-linha" data-abrir-pedido="${escapar(p.numero)}" tabindex="0" role="button" aria-label="Abrir pedido ${escapar(p.numero)}">
      <div class="ad-linha__a">
        <strong>${escapar(p.numero)}</strong>
        ${selo(p.status)}
      </div>
      <div class="ad-linha__b">
        <span class="ad-linha__nome">${escapar(p.nome || '—')}</span>
        <span class="ad-linha__sub">${qtdPecas(p)} ${qtdPecas(p) === 1 ? 'peça' : 'peças'} · ${escapar(resumoItens(p))}</span>
      </div>
      <div class="ad-linha__c">
        <strong>${brl(p.total)}</strong>
        <span class="ad-linha__sub" title="${escapar(dataHora(p.criado_em))}">${escapar(tempoAtras(p.criado_em))}</span>
      </div>
      ${extras}
    </article>`;
  const vazio = (texto, icone = 'inbox') => `<div class="ad-vazio"><i data-lucide="${icone}"></i><p>${escapar(texto)}</p></div>`;

  /* ─────────── Tela: Vendas ─────────── */
  const FILTROS = [
    // Na ordem da vida do pedido: paga → envia → chega
    { id: 'todos', nome: 'Todas', teste: () => true },
    { id: 'aguardando', nome: 'Aguardando pagamento', teste: (p) => p.status === 'recebido' },
    { id: 'enviar', nome: 'Para enviar', teste: (p) => PARA_ENVIAR.includes(p.status) },
    { id: 'caminho', nome: 'A caminho', teste: (p) => A_CAMINHO.includes(p.status) },
    { id: 'entregues', nome: 'Entregues', teste: (p) => p.status === 'entregue' },
    { id: 'cancelados', nome: 'Cancelados', teste: (p) => p.status === 'cancelado' }
  ];
  let filtro = 'todos';

  /** Tudo o que a busca de pedidos procura: nº, nome, e-mail, CPF, celular, endereço, peças, rastreio… */
  const camposDeBusca = (p) => {
    const ent = p.entrega && typeof p.entrega === 'object' ? p.entrega : {};
    const st = A.STATUS && A.STATUS[p.status];
    return [p.numero, p.nome, p.email, p.cpf, p.telefone, p.codigo_rastreio, p.transportadora, p.frete_tipo,
      st ? st.nome : p.status, resumoItens(p), ...(p.itens || []).map((i) => `${i.nome || ''} ${i.cor || ''} ${i.tamanho || ''}`),
      ...Object.values(ent).filter((v) => typeof v === 'string' || typeof v === 'number')];
  };

  function desenharVendas() {
    const busca = $('#ad-busca-vendas').value.trim();
    $('#ad-filtro-vendas').innerHTML = FILTROS.map((f) => {
      const n = estado.pedidos.filter(f.teste).length;
      return `<button type="button" class="ad-chip ${f.id === filtro ? 'ativo' : ''}" data-filtro-vendas="${f.id}">${escapar(f.nome)} <em>${n}</em></button>`;
    }).join('');
    const f = FILTROS.find((x) => x.id === filtro) || FILTROS[0];
    let lista = estado.pedidos.filter(f.teste).filter((p) => A.combinaBusca(busca, camposDeBusca(p)));
    // "Para enviar": os pagos há mais tempo primeiro
    if (filtro === 'enviar') lista = lista.slice().sort((a, b) => new Date(A.dataPagamento(a) || a.criado_em) - new Date(A.dataPagamento(b) || b.criado_em));

    // Botões de envio direto na lista (só nos filtros de envio, para o resto ficar limpo)
    const botoes = (p) => {
      if (filtro === 'enviar' && PARA_ENVIAR.includes(p.status)) {
        return `<div class="ad-linha__botoes">
          <button type="button" class="ad-btn ad-btn--mini" data-etiqueta="${escapar(p.numero)}"><i data-lucide="printer"></i> Etiqueta</button>
          <button type="button" class="ad-btn ad-btn--mini ad-btn--forte" data-registrar-envio="${escapar(p.numero)}"><i data-lucide="send"></i> Registrar envio</button>
        </div>`;
      }
      if (filtro === 'caminho' && A_CAMINHO.includes(p.status)) {
        return `<div class="ad-linha__botoes">
          ${p.codigo_rastreio ? `<span class="ad-codigo">${escapar(p.codigo_rastreio)}</span>` : ''}
          <button type="button" class="ad-btn ad-btn--mini ad-btn--forte" data-atualizar-rastreio="${escapar(p.numero)}"><i data-lucide="map-pin"></i> Atualizar rastreio</button>
        </div>`;
      }
      return '';
    };

    const dica = $('#ad-dica-vendas');
    const dicas = {
      enviar: 'Imprima a etiqueta com QR Code e cole na caixa. Na hora de enviar, toque em <strong>Registrar envio</strong>.',
      caminho: 'Atualize o rastreio (cidade e situação) para o cliente acompanhar o pedido no mapa.'
    };
    dica.hidden = !dicas[filtro];
    dica.innerHTML = dicas[filtro] ? `<i data-lucide="info"></i> <span>${dicas[filtro]}</span>` : '';

    const todasEtiquetas = filtro === 'enviar' && lista.length > 1
      ? `<button type="button" class="ad-btn ad-btn--cheio" data-etiquetas-todas><i data-lucide="printer"></i> Imprimir as ${lista.length} etiquetas</button>`
      : '';
    const vazios = { enviar: 'Nenhum pedido esperando envio. 🎉', caminho: 'Nenhum pedido a caminho agora.' };
    $('#ad-lista-vendas').innerHTML = lista.length
      ? lista.slice(0, 300).map((p) => linhaPedido(p, botoes(p))).join('') + todasEtiquetas + (lista.length > 300 ? `<p class="ad-dica ad-centro">Mostrando 300 de ${lista.length}. Use a busca para achar os outros.</p>` : '')
      : vazio(estado.erros.pedidos ? 'Não foi possível carregar as vendas.' : (vazios[filtro] || 'Nenhuma venda aqui.'), filtro === 'enviar' ? 'package-check' : filtro === 'caminho' ? 'truck' : 'inbox');
    A.icones();
  }
  A.registrarTela('vendas', desenharVendas);
  const definirFiltro = (id) => { if (FILTROS.some((f) => f.id === id)) filtro = id; };

  /* ─────────── Avisar o cliente (WhatsApp e e-mail) ─────────── */
  /** Texto do aviso sobre a situação atual do envio (o mesmo assunto do e-mail) */
  function mensagemCliente(p) {
    if (!PAGOS.includes(p.status)) return '';
    // Venda na loja: só o agradecimento (as peças já saíram com o cliente)
    if (p.origem === 'loja') {
      const primeiro = String(p.nome || '').split(' ')[0];
      return [`Olá${primeiro ? `, ${primeiro}` : ''}! Aqui é da ÆTHER.`, `Obrigado pela sua compra! Foi um prazer te atender. Qualquer ajuste ou dúvida sobre as peças, é só chamar por aqui.`].join('\n\n');
    }
    const ev = (Array.isArray(p.eventos) ? p.eventos : []).filter((e) => e && e.status === p.status)
      .sort((a, b) => new Date(b.data) - new Date(a.data))[0] || {};
    const nome = String(p.nome || '').split(' ')[0];
    const lugar = ev.cidade ? `${ev.cidade}${ev.uf ? `/${ev.uf}` : ''}` : '';
    const frases = {
      pago: `Recebemos o pagamento do seu pedido ${p.numero}. Agora vamos separar as suas peças.`,
      separacao: `Estamos separando e embalando as peças do seu pedido ${p.numero}. Avisamos assim que ele sair.`,
      enviado: `Seu pedido ${p.numero} foi enviado${lugar ? ` de ${lugar}` : ''}.`,
      em_transito: `Seu pedido ${p.numero} está a caminho${lugar ? ` e agora está em ${lugar}` : ''}.`,
      saiu_entrega: `Seu pedido ${p.numero} saiu para entrega${lugar ? ` em ${lugar}` : ''}. Fique atento: ele chega hoje.`,
      entregue: `Seu pedido ${p.numero} foi entregue${lugar ? ` em ${lugar}` : ''}. Obrigado por comprar na ÆTHER!`
    };
    const partes = [`Olá${nome ? `, ${nome}` : ''}! Aqui é da ÆTHER.`, frases[p.status]];
    if (ev.descricao && !/^pedido enviado/i.test(ev.descricao)) partes.push(ev.descricao);
    if (p.codigo_rastreio) partes.push(`Código de rastreio: ${p.codigo_rastreio}${p.transportadora ? ` (${p.transportadora})` : ''}`);
    if (p.status !== 'entregue') partes.push(`Acompanhe no mapa: ${SITE()}/index.html#minhas-compras`);
    return partes.join('\n\n');
  }

  /** Depois de salvar uma etapa: deixa a mensagem do WhatsApp à vista (você toca para mandar) */
  function avisarCliente() {
    const bloco = $('#ad-aviso-cliente');
    if (!bloco) return;
    bloco.classList.add('ad-aviso--novo');
    bloco.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ─────────── Detalhe do pedido ─────────── */
  function acoesDoPedido(p) {
    const b = [];
    if (p.status === 'recebido') {
      b.push('<button type="button" class="ad-btn ad-btn--forte" data-mudar-status="pago"><i data-lucide="badge-check"></i> Confirmar pagamento</button>');
    }
    if (p.status === 'pago') {
      b.push('<button type="button" class="ad-btn ad-btn--forte" data-mudar-status="separacao"><i data-lucide="package"></i> Começar separação</button>');
      b.push('<button type="button" class="ad-btn" data-form-envio><i data-lucide="send"></i> Registrar envio</button>');
    }
    if (p.status === 'separacao') b.push('<button type="button" class="ad-btn ad-btn--forte" data-form-envio><i data-lucide="send"></i> Registrar envio</button>');
    if (A_CAMINHO.includes(p.status)) b.push('<button type="button" class="ad-btn ad-btn--forte" data-form-rastreio><i data-lucide="map-pin"></i> Atualizar rastreio</button>');
    // Etiqueta só antes do envio (depois de enviado ela já está na caixa)
    if (PARA_ENVIAR.includes(p.status)) b.push(`<button type="button" class="ad-btn" data-etiqueta="${escapar(p.numero)}"><i data-lucide="printer"></i> Etiqueta</button>`);
    return b.join('');
  }

  function htmlPedido(p) {
    const ent = p.entrega || {};
    const itens = Array.isArray(p.itens) ? p.itens : [];
    const eventos = (Array.isArray(p.eventos) ? p.eventos : []).slice().sort((a, b) => new Date(b.data) - new Date(a.data));
    const loja = p.origem === 'loja'; // venda manual, feita na hora
    const contato = A.contatoDoPedido(p);
    const tel = contato.telefone ? A.telefoneFormatado(contato.telefone) : 'não informado';
    const whats = A.linkWhats(contato.telefone, `Olá, ${String(p.nome || '').split(' ')[0]}! Aqui é da ÆTHER, sobre o seu pedido ${p.numero}.`);
    const aviso = mensagemCliente(p);
    const avisoWhats = aviso && A.linkWhats(contato.telefone, aviso);
    const cliente = loja && A.clientes
      ? { id: A.clientes.idDaVendaLoja(p) }
      : estado.clientes.find((c) => c.id === p.usuario_id);
    return `
      <div class="ad-pedido">
        <div class="ad-pedido__cab">
          <div>${selo(p.status)} <span class="ad-dica">${escapar(STATUS[p.status] ? STATUS[p.status].nome : p.status)}</span></div>
          <strong class="ad-pedido__total">${brl(p.total)}</strong>
          <span class="ad-dica">Feito em ${escapar(dataHora(p.criado_em))} · ${escapar(tempoAtras(p.criado_em))}</span>
        </div>

        <div class="ad-pedido__acoes" id="ad-pedido-acoes">${acoesDoPedido(p)}</div>
        <div id="ad-pedido-form"></div>

        ${aviso ? `
        <section class="ad-bloco ad-aviso" id="ad-aviso-cliente">
          <h3><i data-lucide="megaphone"></i> Avisar o cliente <span class="ad-dica">${escapar(STATUS[p.status].nome)}</span></h3>
          <p class="ad-aviso__texto">${escapar(aviso)}</p>
          ${avisoWhats
            ? `<a class="ad-btn ad-btn--forte ad-btn--cheio" href="${escapar(avisoWhats)}" target="_blank" rel="noopener"><i data-lucide="message-circle"></i> Enviar no WhatsApp</a>`
            : '<p class="ad-dica">Sem celular neste pedido: copie o texto acima e mande por onde preferir.</p>'}
        </section>` : ''}

        <section class="ad-bloco">
          <h3><i data-lucide="user-round"></i> Cliente</h3>
          <dl class="ad-dados">
            <div><dt>Nome</dt><dd>${escapar(p.nome || '—')}${cliente ? ` <button type="button" class="ad-link" data-abrir-cliente="${escapar(cliente.id)}">ver cliente</button>` : ''}</dd></div>
            ${loja ? '' : `<div><dt>E-mail</dt><dd>${p.email ? `<a href="mailto:${escapar(p.email)}">${escapar(p.email)}</a>` : '—'}</dd></div>`}
            <div><dt>Celular</dt><dd>${escapar(tel)}${whats ? ` <a class="ad-link" href="${escapar(whats)}" target="_blank" rel="noopener"><i data-lucide="message-circle"></i> WhatsApp</a>` : ''}</dd></div>
            ${loja ? '' : `<div><dt>CPF</dt><dd>${contato.cpf ? escapar(A.cpfFormatado(contato.cpf)) : 'não informado'}</dd></div>`}
            ${p.data_nascimento ? `<div><dt>Aniversário</dt><dd>${escapar(data(`${p.data_nascimento}T12:00:00`))}</dd></div>` : ''}
            ${p.observacao ? `<div><dt>Observação</dt><dd>${escapar(p.observacao)}</dd></div>` : ''}
          </dl>
        </section>

        ${loja ? `
        <section class="ad-bloco">
          <h3><i data-lucide="store"></i> Venda na loja</h3>
          <p class="ad-dica">Entregue na hora, em ${escapar(dataHora(p.criado_em))}.</p>
        </section>` : `
        <section class="ad-bloco">
          <h3><i data-lucide="map-pinned"></i> Entrega</h3>
          <dl class="ad-dados">
            <div><dt>Endereço</dt><dd>${enderecoLinhas(ent).map(escapar).join('<br>') || '—'}</dd></div>
            <div><dt>Frete</dt><dd>${escapar(p.frete_tipo || '—')}${p.prazo ? ` · ${escapar(p.prazo)}` : ''}</dd></div>
            <div><dt>Envio</dt><dd>${p.codigo_rastreio
              ? `${escapar(p.transportadora || '')} <span class="ad-codigo">${escapar(p.codigo_rastreio)}</span> <button type="button" class="ad-link" data-copiar="${escapar(p.codigo_rastreio)}"><i data-lucide="copy"></i> Copiar</button>${/correios/i.test(p.transportadora || '') ? ` <a class="ad-link" href="https://rastreamento.correios.com.br/app/index.php" target="_blank" rel="noopener"><i data-lucide="external-link"></i> Correios</a>` : ''}`
              : 'Ainda não enviado'}</dd></div>
          </dl>
        </section>`}

        <section class="ad-bloco">
          <h3><i data-lucide="shopping-bag"></i> Peças</h3>
          <ul class="ad-itens">${itens.map((i) => {
            const prod = A.produtoDoItem(i);
            const f = fotoItem(i);
            return `<li>
              ${f ? `<img src="${escapar(f)}" alt="" width="52" height="64" loading="lazy">` : '<span class="ad-itens__sem"></span>'}
              <div><strong>${escapar(i.nome)}</strong><span>${[i.cor, i.tamanho && i.tamanho !== 'Único' ? `Tam. ${i.tamanho}` : 'Tamanho único', prod ? `nº ${prod.id}` : ''].filter(Boolean).map(escapar).join(' · ')}</span></div>
              <span class="ad-itens__qtd">${Number(i.qtd) || 1}×</span>
              <strong>${brl(Number(i.preco) * Number(i.qtd))}</strong>
            </li>`;
          }).join('')}</ul>
          <dl class="ad-totais">
            <div><dt>Subtotal</dt><dd>${brl(p.subtotal)}</dd></div>
            ${loja ? '' : `<div><dt>Frete</dt><dd>${Number(p.frete) ? brl(p.frete) : 'Grátis'}</dd></div>`}
            ${Number(p.desconto) ? `<div><dt>Descontos</dt><dd>− ${brl(p.desconto)}</dd></div>` : ''}
            <div class="ad-totais__total"><dt>Total</dt><dd>${brl(p.total)}</dd></div>
          </dl>
          <p class="ad-dica">Pagamento: ${escapar(p.pagamento || '—')}${p.pagamento_id ? ` · ${escapar(p.pagamento_id)}` : ''}</p>
        </section>

        ${loja ? '' : `
        <section class="ad-bloco ad-bloco--mapa">
          <h3><i data-lucide="map"></i> Rastreio no mapa <span class="ad-dica">o cliente vê o mesmo em Minhas compras</span></h3>
          <div class="ad-mapa-caixa"><div class="ad-mapa" id="ad-mapa"></div><p class="ad-dica" id="ad-mapa-legenda">Carregando mapa…</p></div>
        </section>`}

        <section class="ad-bloco">
          <h3><i data-lucide="history"></i> Histórico</h3>
          <ol class="ad-historico">${eventos.map((ev) => `
            <li><span>${escapar(dataHora(ev.data))}</span><strong>${escapar(ev.descricao || (STATUS[ev.status] || {}).nome || ev.status)}</strong>${ev.cidade ? `<em>${escapar(ev.cidade)}${ev.uf ? `/${escapar(ev.uf)}` : ''}</em>` : ''}</li>`).join('') || '<li><span>—</span><strong>Sem eventos</strong></li>'}
          </ol>
        </section>

        ${p.status !== 'cancelado' && (p.status !== 'entregue' || loja) ? `<button type="button" class="ad-btn ad-btn--perigo ad-btn--cheio" data-mudar-status="cancelado"><i data-lucide="circle-x"></i> ${loja ? 'Cancelar venda (devolve as peças ao estoque)' : 'Cancelar pedido'}</button>` : ''}
      </div>`;
  }

  let pedidoAberto = null;

  function abrirPedido(numero, opcoes = {}) {
    const p = pedidoPorNumero(numero);
    if (!p) { toast(`Pedido ${numero} não encontrado.`, 'erro'); return false; }
    pedidoAberto = p.numero;
    const corpo = A.abrirGaveta(`Pedido ${p.numero}`, htmlPedido(p), {
      acoes: `<button type="button" class="ad-icone" data-etiqueta="${escapar(p.numero)}" aria-label="Imprimir etiqueta"${PARA_ENVIAR.includes(p.status) ? '' : ' hidden'}><i data-lucide="printer"></i></button>`,
      aoFechar: () => { pedidoAberto = null; A.mapa.fechar(); }
    });
    history.replaceState(history.state, '', `#pedido=${p.numero.replace('#', '')}`);
    if ($('#ad-mapa', corpo)) A.mapa.desenhar($('#ad-mapa', corpo), $('#ad-mapa-legenda', corpo), p); // venda na loja não tem mapa
    if (opcoes.acao === 'envio') mostrarFormEnvio(p);
    if (opcoes.acao === 'rastreio') mostrarFormRastreio(p);
    return true;
  }

  const reabrirAtual = (acao) => { if (pedidoAberto) abrirPedido(pedidoAberto, { acao }); };

  /* ─────────── Mudar situação ─────────── */
  async function mudarStatus(numero, status, extras = {}) {
    const p = pedidoPorNumero(numero);
    if (!p) return false;
    const { data: novo, error } = await A.sb.rpc('admin_atualizar_pedido', {
      p_numero: numero,
      p_status: status,
      p_descricao: extras.descricao || null,
      p_cidade: extras.cidade || null,
      p_uf: extras.uf || null,
      p_transportadora: extras.transportadora || null,
      p_codigo: extras.codigo || null
    });
    if (error) { toast(`Não foi possível atualizar: ${error.message}`, 'erro', 6000); return false; }
    const i = estado.pedidos.findIndex((x) => x.numero === numero);
    const linha = Array.isArray(novo) ? novo[0] : novo;
    if (i > -1 && linha) estado.pedidos[i] = linha;
    // Pagamento confirmado à mão ou pedido pago cancelado mexem no estoque: recarrega o estoque
    if (status === 'pago' || status === 'cancelado') {
      const est = await A.sb.from('estoque').select('*');
      if (!est.error) {
        estado.estoque = new Map();
        (est.data || []).forEach((l) => estado.estoque.set(`${l.produto_id}|${l.tamanho}`, Number(l.quantidade) || 0));
      }
    }
    A.atualizarContadores();
    return true;
  }

  /** Preenche o "Registrar envio" aberto com os dados lidos do QR Code da etiqueta */
  const preencherEnvio = (d) => {
    if (!d || !$('#ad-form-envio')) return false;
    // Etiqueta da ÆTHER sem rastreio de transportadora = entrega feita pela loja:
    // o código ÆTHER (nº do pedido) é o código de rastreio
    if (d.numero && !d.codigo) d = { ...d, codigo: d.numero.replace('#', ''), transportadora: 'Entrega própria' };
    const preenchidos = [];
    if (d.transportadora) {
      const sel = $('#ad-envio-transp');
      sel.value = TRANSPORTADORAS.includes(d.transportadora) ? d.transportadora : 'Outra';
      preenchidos.push('transportadora');
    }
    if (d.codigo) { $('#ad-envio-codigo').value = d.codigo; preenchidos.push('rastreio'); }
    if (d.cidade) { $('#ad-envio-cidade').value = d.cidade; preenchidos.push('cidade'); }
    if (d.uf) { $('#ad-envio-uf').value = d.uf; preenchidos.push('UF'); }
    // Cidade/UF vazias: usa as do último envio registrado
    const o = origemSalva();
    if (!$('#ad-envio-cidade').value.trim() && o.cidade) $('#ad-envio-cidade').value = o.cidade;
    if (!$('#ad-envio-uf').value && o.uf) $('#ad-envio-uf').value = o.uf;
    // Diz o que ainda falta (cidade/UF ficam guardadas do último envio)
    const falta = [];
    if (!$('#ad-envio-codigo').value.trim() && $('#ad-envio-transp').value !== 'Entrega própria') falta.push('o código de rastreio: escaneie o código de barras da etiqueta da transportadora');
    if (!$('#ad-envio-cidade').value.trim() || !$('#ad-envio-uf').value) falta.push('a cidade e a UF de saída');
    toast(falta.length ? `Preenchido. Falta ${falta.join(' e ')}.` : 'Tudo preenchido. Confira e toque em "Marcar como enviado".', falta.length ? 'info' : 'ok', falta.length ? 6000 : 3000);
    return preenchidos.length > 0;
  };

  /* ─────────── Formulários: envio e rastreio ─────────── */
  const opcoesUf = (marcada) => `<option value="">UF</option>${UFS.map((u) => `<option${u === marcada ? ' selected' : ''}>${u}</option>`).join('')}`;

  function mostrarFormEnvio(p) {
    const caixa = $('#ad-pedido-form');
    if (!caixa) return;
    const o = origemSalva();
    caixa.innerHTML = `
      <form class="ad-form ad-cartao ad-cartao--destaque" id="ad-form-envio">
        <h3><i data-lucide="send"></i> Registrar envio</h3>
        <label class="ad-campo"><span>Transportadora</span>
          <select id="ad-envio-transp">${TRANSPORTADORAS.map((t) => `<option${t === (o.transportadora || 'Correios') ? ' selected' : ''}>${t}</option>`).join('')}</select>
        </label>
        <label class="ad-campo"><span>Código de rastreio</span>
          <div class="ad-campo__linha">
            <input type="text" id="ad-envio-codigo" placeholder="Ex.: AB123456789BR" autocomplete="off" autocapitalize="characters">
            <button type="button" class="ad-btn" id="ad-envio-escanear"><i data-lucide="scan-barcode"></i> Escanear</button>
          </div>
          <small>Toque em "Escanear" e aponte para o código de barras do rastreio (etiqueta da transportadora). O código de barras ou o QR Code da etiqueta da ÆTHER também funcionam.</small>
        </label>
        <div class="ad-campo__duplo">
          <label class="ad-campo"><span>Cidade de saída</span><input type="text" id="ad-envio-cidade" value="${escapar(o.cidade || '')}" placeholder="Ex.: São Paulo"></label>
          <label class="ad-campo ad-campo--uf"><span>UF</span><select id="ad-envio-uf">${opcoesUf(o.uf || '')}</select></label>
        </div>
        <small class="ad-dica">A cidade de saída é o primeiro ponto do mapa que o cliente vê. Fica guardada para os próximos envios.</small>
        <p class="ad-erro" id="ad-envio-erro" role="alert"></p>
        <div class="ad-form__botoes">
          <button type="button" class="ad-btn" data-cancelar-form>Cancelar</button>
          <button type="submit" class="ad-btn ad-btn--forte"><i data-lucide="check"></i> Marcar como enviado</button>
        </div>
      </form>`;
    A.icones();
    caixa.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#ad-envio-escanear').addEventListener('click', async () => {
      // Aceita: código de barras do rastreio (transportadora), QR Code da etiqueta ÆTHER
      // (traz transportadora, rastreio, cidade e UF) ou código de barras da etiqueta ÆTHER (nº do pedido)
      const lido = await A.camera.ler({
        formato: 'ambos',
        titulo: 'Aponte para o código de barras do rastreio',
        aceitar: (t) => {
          const etiqueta = A.camera.dadosDaEtiqueta(t);
          if (etiqueta) return etiqueta;
          const txt = String(t || '').trim().toUpperCase();
          // Padrão dos Correios (AA123456789BR) antes de tudo: um código "AE…BR" não é nº de pedido
          const correios = /[A-Z]{2}\d{9}[A-Z]{2}/.exec(txt);
          if (correios) return { codigo: correios[0], transportadora: 'Correios' };
          if (/^#?AE\d{6,12}$/.test(txt)) return { numero: A.camera.numeroDoPedido(txt) }; // código de barras da nossa etiqueta
          const codigo = A.camera.codigoRastreio(txt);
          return codigo ? { codigo } : null;
        },
        recusado: 'Não reconheci esse código. Tente de novo, mais perto e com luz.'
      });
      if (!lido) return;
      const d = lido;
      if (!d.numero) { preencherEnvio(d); return; } // código da transportadora
      if (d.numero !== p.numero) {
        if (A.confirmar(`Essa etiqueta é do pedido ${d.numero}, não do ${p.numero}.\n\nAbrir o pedido ${d.numero}?`)) {
          abrirParaEnvio(d.numero);
          preencherEnvio(d);
        }
        return;
      }
      preencherEnvio(d);
    });
    $('#ad-form-envio').addEventListener('submit', async (e) => {
      e.preventDefault();
      const transportadora = $('#ad-envio-transp').value;
      const codigo = $('#ad-envio-codigo').value.trim().toUpperCase();
      const cidade = $('#ad-envio-cidade').value.trim();
      const uf = $('#ad-envio-uf').value;
      const erro = $('#ad-envio-erro');
      if (transportadora !== 'Entrega própria' && codigo.length < 6) { erro.textContent = 'Digite ou leia o código de rastreio.'; return; }
      if (!cidade || !uf) { erro.textContent = 'Informe a cidade e a UF de onde o pedido saiu.'; return; }
      erro.textContent = '';
      const botao = e.submitter || $('button[type="submit"]', e.target);
      botao.disabled = true;
      try { localStorage.setItem('aether_admin_origem', JSON.stringify({ cidade, uf, transportadora })); } catch (er) { /* sem armazenamento */ }
      const ok = await mudarStatus(p.numero, 'enviado', {
        descricao: `Pedido enviado${transportadora && transportadora !== 'Outra' ? ` (${transportadora})` : ''}`,
        cidade, uf, transportadora, codigo
      });
      botao.disabled = false;
      if (ok) { toast(`Pedido ${p.numero} marcado como enviado`, 'ok'); reabrirAtual(); A.redesenhar(); avisarCliente(p.numero); }
    });
  }

  function mostrarFormRastreio(p) {
    const caixa = $('#ad-pedido-form');
    if (!caixa) return;
    const ent = p.entrega || {};
    const proximo = p.status === 'enviado' ? 'em_transito' : p.status === 'em_transito' ? 'saiu_entrega' : 'entregue';
    caixa.innerHTML = `
      <form class="ad-form ad-cartao ad-cartao--destaque" id="ad-form-rastreio">
        <h3><i data-lucide="map-pin"></i> Atualizar rastreio</h3>
        <div class="ad-escolha" role="radiogroup" aria-label="Nova situação">
          ${['em_transito', 'saiu_entrega', 'entregue'].map((s) => `
            <label class="ad-escolha__op"><input type="radio" name="ad-rastreio-status" value="${s}"${s === proximo ? ' checked' : ''}><span><i data-lucide="${STATUS[s].icone}"></i> ${escapar(STATUS[s].nome)}</span></label>`).join('')}
        </div>
        <div class="ad-campo__duplo">
          <label class="ad-campo"><span>Cidade onde o pedido está</span><input type="text" id="ad-rastreio-cidade" placeholder="Ex.: Curitiba"></label>
          <label class="ad-campo ad-campo--uf"><span>UF</span><select id="ad-rastreio-uf">${opcoesUf('')}</select></label>
        </div>
        <label class="ad-campo"><span>Mensagem para o cliente (opcional)</span><input type="text" id="ad-rastreio-desc" maxlength="120" placeholder="Ex.: Chegou na unidade de distribuição"></label>
        <p class="ad-erro" id="ad-rastreio-erro" role="alert"></p>
        <div class="ad-form__botoes">
          <button type="button" class="ad-btn" data-cancelar-form>Cancelar</button>
          <button type="submit" class="ad-btn ad-btn--forte"><i data-lucide="check"></i> Salvar</button>
        </div>
      </form>`;
    A.icones();
    caixa.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const preencher = () => {
      const s = ($('input[name="ad-rastreio-status"]:checked') || {}).value;
      // "Saiu para entrega" e "Entregue" acontecem na cidade do cliente
      if (s === 'saiu_entrega' || s === 'entregue') { $('#ad-rastreio-cidade').value = ent.cidade || ''; $('#ad-rastreio-uf').value = ent.uf || ''; }
    };
    $$('input[name="ad-rastreio-status"]').forEach((r) => r.addEventListener('change', preencher));
    preencher();
    $('#ad-form-rastreio').addEventListener('submit', async (e) => {
      e.preventDefault();
      const status = ($('input[name="ad-rastreio-status"]:checked') || {}).value;
      const cidade = $('#ad-rastreio-cidade').value.trim();
      const uf = $('#ad-rastreio-uf').value;
      const erro = $('#ad-rastreio-erro');
      if (!status) { erro.textContent = 'Escolha a nova situação.'; return; }
      if (!cidade || !uf) { erro.textContent = 'Informe a cidade e a UF (é o que move o pedido no mapa).'; return; }
      erro.textContent = '';
      const botao = e.submitter || $('button[type="submit"]', e.target);
      botao.disabled = true;
      const ok = await mudarStatus(p.numero, status, { descricao: $('#ad-rastreio-desc').value.trim() || null, cidade, uf });
      botao.disabled = false;
      if (ok) { toast(`Rastreio do pedido ${p.numero} atualizado`, 'ok'); reabrirAtual(); A.redesenhar(); avisarCliente(p.numero); }
    });
  }

  /* ─────────── Etiqueta com QR Code ─────────── */
  async function imprimirEtiquetas(numeros) {
    const pedidos = numeros.map(pedidoPorNumero).filter(Boolean);
    if (!pedidos.length) return;
    const origem = origemSalva(); // cidade/UF/transportadora do último envio registrado
    try {
      await A.carregarScript(QRCODE);
      await A.carregarScript(CODIGO_BARRAS); // toda etiqueta tem código de barras
    } catch (e) {
      toast('Não foi possível gerar a etiqueta (sem internet?).', 'erro');
      return;
    }
    const svgQr = (texto) => {
      const qr = window.qrcode(0, 'M');
      qr.addData(texto);
      qr.make();
      return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    };
    $('#ad-etiquetas').innerHTML = pedidos.map((p) => {
      const ent = p.entrega || {};
      // O QR Code leva também os dados do envio: lido no "Registrar envio", preenche todos os campos
      const envio = {
        // Sem rastreio de transportadora, a etiqueta é de entrega própria (código ÆTHER = nº do pedido)
        transp: p.transportadora || (p.codigo_rastreio ? origem.transportadora || 'Correios' : 'Entrega própria'),
        rastreio: p.codigo_rastreio || '',
        cidade: origem.cidade || '',
        uf: origem.uf || ''
      };
      const params = new URLSearchParams({ pedido: p.numero.replace('#', '') });
      Object.entries(envio).forEach(([k, v]) => { if (v) params.set(k, v); });
      const link = `${SITE()}/admin#${params.toString()}`;
      const saida = envio.cidade ? ` · sai de ${envio.cidade}${envio.uf ? `/${envio.uf}` : ''}` : '';
      return `
        <section class="ad-etiqueta">
          <header><strong>ÆTHER</strong><span>Pedido ${escapar(p.numero)}</span></header>
          <div class="ad-etiqueta__meio">
            <div class="ad-etiqueta__qr">${svgQr(link)}<small>Escaneie no painel para registrar o envio</small></div>
            <div class="ad-etiqueta__dest">
              <p class="ad-etiqueta__rot">Destinatário</p>
              <p class="ad-etiqueta__nome">${escapar(p.nome || '')}</p>
              <p>${enderecoLinhas(ent).map(escapar).join('<br>')}</p>
              ${A.contatoDoPedido(p).telefone ? `<p>Tel.: ${escapar(A.telefoneFormatado(A.contatoDoPedido(p).telefone))}</p>` : ''}
            </div>
          </div>
          <div class="ad-etiqueta__rastreio">
            ${p.codigo_rastreio
              ? `<p class="ad-etiqueta__rot">Rastreio${p.transportadora ? ` · ${escapar(p.transportadora)}` : ''}</p>
            <svg class="ad-etiqueta__barras" data-codigo-barras="${escapar(p.codigo_rastreio)}"></svg>`
              : `<p class="ad-etiqueta__rot">Rastreio ÆTHER · ${escapar(envio.transp)}</p>
            <svg class="ad-etiqueta__barras" data-codigo-barras="${escapar(p.numero.replace('#', ''))}"></svg>`}
          </div>
          <div class="ad-etiqueta__itens">
            <p class="ad-etiqueta__rot">Conteúdo (${qtdPecas(p)} ${qtdPecas(p) === 1 ? 'peça' : 'peças'})</p>
            <ul>${(p.itens || []).map((i) => `<li>☐ ${Number(i.qtd) || 1}× ${escapar(i.nome)}${i.cor ? ` · ${escapar(i.cor)}` : ''}${i.tamanho && i.tamanho !== 'Único' ? ` · Tam. ${escapar(i.tamanho)}` : ''}</li>`).join('')}</ul>
          </div>
          <footer>${escapar(envio.transp)}${p.frete_tipo ? ` · ${escapar(p.frete_tipo)}` : ''}${escapar(saida)} · pedido feito em ${escapar(data(p.criado_em))}</footer>
        </section>`;
    }).join('');
    // Código de barras do rastreio (Code 128, o mesmo padrão das etiquetas dos Correios)
    $$('[data-codigo-barras]', $('#ad-etiquetas')).forEach((svg) => {
      try {
        window.JsBarcode(svg, svg.dataset.codigoBarras, { format: 'CODE128', width: 1.6, height: 46, margin: 0, fontSize: 13, textMargin: 2 });
      } catch (e) {
        svg.outerHTML = `<p class="ad-etiqueta__codigo">${escapar(svg.dataset.codigoBarras)}</p>`;
      }
    });
    document.body.classList.add('ad-imprimindo');
    const limpar = () => { document.body.classList.remove('ad-imprimindo'); window.removeEventListener('afterprint', limpar); };
    window.addEventListener('afterprint', limpar);
    setTimeout(() => { window.print(); setTimeout(limpar, 1500); }, 150);
  }

  /* ─────────── Cliques ─────────── */
  document.addEventListener('click', async (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;

    const filtroBtn = alvo.closest('[data-filtro-vendas]');
    if (filtroBtn) { filtro = filtroBtn.dataset.filtroVendas; desenharVendas(); return; }

    const etiqueta = alvo.closest('[data-etiqueta]');
    if (etiqueta) { e.stopPropagation(); imprimirEtiquetas([etiqueta.dataset.etiqueta]); return; }
    if (alvo.closest('[data-etiquetas-todas]')) {
      imprimirEtiquetas(estado.pedidos.filter((p) => PARA_ENVIAR.includes(p.status)).map((p) => p.numero));
      return;
    }

    const regEnvio = alvo.closest('[data-registrar-envio]');
    if (regEnvio) { e.stopPropagation(); abrirPedido(regEnvio.dataset.registrarEnvio, { acao: 'envio' }); return; }
    const atuRastreio = alvo.closest('[data-atualizar-rastreio]');
    if (atuRastreio) { e.stopPropagation(); abrirPedido(atuRastreio.dataset.atualizarRastreio, { acao: 'rastreio' }); return; }

    const linha = alvo.closest('[data-abrir-pedido]');
    if (linha && !alvo.closest('a, button')) { abrirPedido(linha.dataset.abrirPedido); return; }

    if (!pedidoAberto) return;
    const p = pedidoPorNumero(pedidoAberto);
    if (!p) return;

    if (alvo.closest('[data-form-envio]')) { mostrarFormEnvio(p); return; }
    if (alvo.closest('[data-form-rastreio]')) { mostrarFormRastreio(p); return; }
    if (alvo.closest('[data-cancelar-form]')) { $('#ad-pedido-form').innerHTML = ''; return; }

    const copiar = alvo.closest('[data-copiar]');
    if (copiar) {
      try { await navigator.clipboard.writeText(copiar.dataset.copiar); toast('Copiado', 'ok', 1800); } catch (er) { toast('Selecione e copie o código', 'info'); }
      return;
    }

    const mudar = alvo.closest('[data-mudar-status]');
    if (mudar) {
      const status = mudar.dataset.mudarStatus;
      const textos = {
        pago: `Confirmar o pagamento do pedido ${p.numero} manualmente?\n\nUse só se você recebeu o dinheiro por outro meio (o Pix pelo site confirma sozinho).`,
        separacao: null,
        cancelado: `Cancelar o pedido ${p.numero}?${A.PAGOS.includes(p.status) ? '\n\nEle já foi pago: lembre de devolver o dinheiro ao cliente no Mercado Pago. As peças voltam para o estoque.' : ''}`
      };
      if (textos[status] && !A.confirmar(textos[status])) return;
      mudar.disabled = true;
      const ok = await mudarStatus(p.numero, status);
      mudar.disabled = false;
      if (ok) { toast(`Pedido ${p.numero}: ${STATUS[status].nome}`, 'ok'); reabrirAtual(); A.redesenhar(); avisarCliente(); }
    }
  });
  // Enter abre a linha (acessibilidade)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const linha = e.target instanceof Element ? e.target.closest('[data-abrir-pedido]') : null;
    if (linha) abrirPedido(linha.dataset.abrirPedido);
  });

  /* ─────────── Enviar: escanear o QR da etiqueta ─────────── */
  const abrirParaEnvio = (numero) => {
    const p = pedidoPorNumero(numero);
    if (!p) { toast(`Pedido ${numero} não encontrado.`, 'erro'); return; }
    const acao = PARA_ENVIAR.includes(p.status) ? 'envio' : A_CAMINHO.includes(p.status) ? 'rastreio' : null;
    if (p.status === 'recebido') toast('Esse pedido ainda não foi pago.', 'info', 4500);
    abrirPedido(numero, { acao });
  };
  document.addEventListener('DOMContentLoaded', () => {
    $('#ad-busca-vendas').addEventListener('input', desenharVendas);
  });

  window.ADM.vendas = { abrirPedido, abrirParaEnvio, preencherEnvio, pedidoPorNumero, linhaPedido, vazio, resumoItens, qtdPecas, definirFiltro, pedidoAberto: () => pedidoAberto };
})();
