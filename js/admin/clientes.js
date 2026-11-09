/* =========================================================
   ÆTHER — Painel: clientes (contas da loja + o que compraram)
   Dados pessoais: use só para atender e entregar (LGPD).
   ========================================================= */
(function () {
  'use strict';
  const A = window.ADM;
  const { $, escapar, brl, data, estado, toast } = A;

  const nomeCompleto = (c) => `${c.nome || ''} ${c.sobrenome || ''}`.trim() || '(sem nome)';
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  /** Cliente de venda na loja (sem conta no site): identificado pelo celular, ou pelo nome */
  const chaveLoja = (p) => `loja:${A.soDigitos(p.telefone) || semAcento(p.nome).replace(/\s+/g, ' ')}`;
  const pedidosDe = (c) => (c.loja
    ? estado.pedidos.filter((p) => p.origem === 'loja' && chaveLoja(p) === c.id)
    : estado.pedidos.filter((p) => p.usuario_id === c.id));

  /** Clientes das vendas na loja, montados a partir dos pedidos (o mais recente manda no nome) */
  const clientesLoja = () => {
    const mapa = new Map();
    estado.pedidos.filter((p) => p.origem === 'loja').forEach((p) => {
      const id = chaveLoja(p);
      let c = mapa.get(id);
      if (!c) {
        const [nome, ...resto] = String(p.nome || '').trim().split(/\s+/);
        c = { id, loja: true, nome: nome || '', sobrenome: resto.join(' '), email: '', data_nascimento: null, marketing: false,
          cadastrado_em: p.criado_em, pedidos: 0, total_gasto: 0, ultimo_pedido: p.criado_em };
        mapa.set(id, c);
      }
      c.pedidos += 1;
      if (p.status !== 'cancelado' && p.status !== 'recebido') c.total_gasto += Number(p.total) || 0;
      if (!c.data_nascimento && p.data_nascimento) c.data_nascimento = p.data_nascimento;
      if (new Date(p.criado_em) < new Date(c.cadastrado_em)) c.cadastrado_em = p.criado_em;
      if (new Date(p.criado_em) > new Date(c.ultimo_pedido)) c.ultimo_pedido = p.criado_em;
    });
    return [...mapa.values()];
  };
  const todosClientes = () => [...estado.clientes, ...clientesLoja()];
  /** Celular, CPF e endereço vêm do pedido mais recente da pessoa */
  const contatoDe = (c) => {
    const ps = pedidosDe(c);
    const achar = (campo) => (ps.find((x) => x[campo]) || {})[campo] || '';
    return { telefone: achar('telefone'), cpf: achar('cpf'), entrega: achar('entrega') || null };
  };
  /** Nome, e-mail, CPF e celular (de todos os pedidos da pessoa), cidade e nº dos pedidos */
  const camposDeBusca = (c) => {
    const campos = [nomeCompleto(c), c.email];
    pedidosDe(c).forEach((p) => {
      const ent = p.entrega && typeof p.entrega === 'object' ? p.entrega : {};
      campos.push(p.numero, p.cpf, p.telefone, p.nome, p.email, ent.cidade, ent.uf, ent.cep);
    });
    return campos;
  };
  const aniversarioNoMes = (c) => {
    if (!c.data_nascimento) return false;
    return Number(String(c.data_nascimento).slice(5, 7)) === new Date().getMonth() + 1;
  };

  const FILTROS = [
    { id: 'todos', nome: 'Todos', teste: () => true },
    { id: 'compradores', nome: 'Já compraram', teste: (c) => Number(c.total_gasto) > 0 },
    { id: 'sem', nome: 'Sem compras', teste: (c) => !(Number(c.total_gasto) > 0) },
    { id: 'ofertas', nome: 'Aceitam ofertas', teste: (c) => c.marketing },
    { id: 'aniversario', nome: 'Aniversário no mês', teste: aniversarioNoMes }
  ];
  let filtro = 'todos';

  function desenhar() {
    if (estado.erros.clientes) {
      $('#ad-kpis-clientes').innerHTML = '';
      $('#ad-lista-clientes').innerHTML = A.vendas.vazio('Não foi possível carregar os clientes. Rode o supabase/admin.sql.', 'circle-alert');
      $('#ad-filtro-clientes').innerHTML = '';
      A.icones();
      return;
    }
    const todos = todosClientes();
    const compradores = todos.filter((c) => Number(c.total_gasto) > 0);
    const receita = compradores.reduce((s, c) => s + Number(c.total_gasto), 0);
    $('#ad-kpis-clientes').innerHTML = `
      <div class="ad-kpi"><span>Clientes cadastrados</span><strong>${A.numero(todos.length)}</strong></div>
      <div class="ad-kpi"><span>Já compraram</span><strong>${A.numero(compradores.length)}</strong><small>${todos.length ? Math.round((compradores.length / todos.length) * 100) : 0}% dos cadastrados</small></div>
      <div class="ad-kpi"><span>Gasto médio por cliente</span><strong>${brl(compradores.length ? receita / compradores.length : 0)}</strong></div>`;
    $('#ad-filtro-clientes').innerHTML = FILTROS.map((f) => `<button type="button" class="ad-chip ${f.id === filtro ? 'ativo' : ''}" data-filtro-clientes="${f.id}">${escapar(f.nome)} <em>${todos.filter(f.teste).length}</em></button>`).join('');

    const busca = $('#ad-busca-clientes').value.trim();
    const f = FILTROS.find((x) => x.id === filtro) || FILTROS[0];
    const lista = todos.filter(f.teste).filter((c) => !busca || A.combinaBusca(busca, camposDeBusca(c)));
    $('#ad-lista-clientes').innerHTML = lista.length
      ? lista.slice(0, 300).map((c) => `
        <article class="ad-linha" data-abrir-cliente="${escapar(c.id)}" tabindex="0" role="button">
          <div class="ad-linha__a"><span class="ad-avatar">${escapar(nomeCompleto(c).charAt(0).toUpperCase())}</span></div>
          <div class="ad-linha__b">
            <span class="ad-linha__nome">${escapar(nomeCompleto(c))}${c.marketing ? ' <i data-lucide="mail-check" class="ad-mini-icone" title="Aceita ofertas"></i>' : ''}${aniversarioNoMes(c) ? ' <i data-lucide="cake" class="ad-mini-icone" title="Faz aniversário este mês"></i>' : ''}</span>
            <span class="ad-linha__sub">${c.loja ? `Cliente da loja${contatoDe(c).telefone ? ` · ${escapar(A.telefoneFormatado(contatoDe(c).telefone))}` : ''}` : escapar(c.email || '')} · desde ${escapar(data(c.cadastrado_em))}</span>
          </div>
          <div class="ad-linha__c">
            <strong>${Number(c.total_gasto) > 0 ? brl(c.total_gasto) : '—'}</strong>
            <span class="ad-linha__sub">${Number(c.pedidos) || 0} ${Number(c.pedidos) === 1 ? 'pedido' : 'pedidos'}</span>
          </div>
        </article>`).join('')
      : A.vendas.vazio('Nenhum cliente encontrado.', 'users');
    A.icones();
  }
  A.registrarTela('clientes', desenhar);

  function abrirCliente(id) {
    const c = todosClientes().find((x) => x.id === id);
    if (!c) { toast('Cliente não encontrado.', 'erro'); return; }
    const contato = contatoDe(c);
    const pedidos = pedidosDe(c);
    const ent = contato.entrega || {};
    const whats = A.linkWhats(contato.telefone, `Olá, ${c.nome || ''}! Aqui é da ÆTHER.`);
    A.abrirGaveta(nomeCompleto(c), `
      <div class="ad-pedido">
        <div class="ad-pedido__cab">
          <span class="ad-avatar ad-avatar--grande">${escapar(nomeCompleto(c).charAt(0).toUpperCase())}</span>
          <strong class="ad-pedido__total">${Number(c.total_gasto) > 0 ? brl(c.total_gasto) : 'Ainda não comprou'}</strong>
          <span class="ad-dica">${Number(c.pedidos) || 0} ${Number(c.pedidos) === 1 ? 'pedido' : 'pedidos'}${c.ultimo_pedido ? ` · último em ${escapar(data(c.ultimo_pedido))}` : ''}</span>
        </div>
        <section class="ad-bloco">
          <h3><i data-lucide="contact-round"></i> Dados</h3>
          <dl class="ad-dados">
            <div><dt>Nome</dt><dd>${escapar(nomeCompleto(c))}</dd></div>
            ${c.loja ? '<div><dt>Origem</dt><dd>Cliente da loja (vendas feitas no painel)</dd></div>' : `<div><dt>E-mail</dt><dd>${c.email ? `<a href="mailto:${escapar(c.email)}">${escapar(c.email)}</a>` : '—'}</dd></div>`}
            <div><dt>Celular</dt><dd>${contato.telefone ? escapar(A.telefoneFormatado(contato.telefone)) : 'não informado'}${whats ? ` <a class="ad-link" href="${escapar(whats)}" target="_blank" rel="noopener"><i data-lucide="message-circle"></i> WhatsApp</a>` : ''}</dd></div>
            <div><dt>CPF</dt><dd>${contato.cpf ? escapar(A.cpfFormatado(contato.cpf)) : 'não informado'}</dd></div>
            <div><dt>Nascimento</dt><dd>${c.data_nascimento ? escapar(data(`${c.data_nascimento}T12:00:00`)) : '—'}${aniversarioNoMes(c) ? ' 🎂' : ''}</dd></div>
            <div><dt>Endereço</dt><dd>${ent.cidade ? [[ent.endereco, ent.numero].filter(Boolean).join(', '), [ent.bairro, `${ent.cidade}/${ent.uf || ''}`].filter(Boolean).join(' · '), ent.cep ? `CEP ${ent.cep}` : ''].filter(Boolean).map(escapar).join('<br>') : '—'}</dd></div>
            ${c.loja ? '' : `<div><dt>Ofertas por e-mail</dt><dd>${c.marketing ? 'Aceita' : 'Não aceita'}</dd></div>`}
            <div><dt>${c.loja ? 'Primeira compra' : 'Cadastro'}</dt><dd>${escapar(data(c.cadastrado_em))}${c.ultimo_acesso ? ` · último acesso ${escapar(A.tempoAtras(c.ultimo_acesso))}` : ''}</dd></div>
          </dl>
        </section>
        <section class="ad-bloco">
          <h3><i data-lucide="receipt"></i> Compras</h3>
          <div class="ad-tabela">${pedidos.length ? pedidos.map((p) => A.vendas.linhaPedido(p)).join('') : A.vendas.vazio('Nenhum pedido ainda.', 'receipt')}</div>
        </section>
      </div>`);
  }

  function exportar() {
    const linhas = [['Nome', 'Sobrenome', 'E-mail', 'Celular', 'CPF', 'Cidade', 'UF', 'Pedidos', 'Total gasto', 'Último pedido', 'Cadastro', 'Nascimento', 'Aceita ofertas']];
    todosClientes().forEach((c) => {
      const ct = contatoDe(c);
      const e = ct.entrega || {};
      linhas.push([c.nome, c.sobrenome, c.email, A.telefoneFormatado(ct.telefone), A.cpfFormatado(ct.cpf), e.cidade || '', e.uf || '',
        Number(c.pedidos) || 0, String((Number(c.total_gasto) || 0).toFixed(2)).replace('.', ','), c.ultimo_pedido ? data(c.ultimo_pedido) : '',
        data(c.cadastrado_em), c.data_nascimento || '', c.marketing ? 'sim' : 'não']);
    });
    A.baixarCsv(`clientes-aether-${new Date().toISOString().slice(0, 10)}.csv`, linhas);
    toast('Planilha baixada. Guarde com cuidado: tem dados pessoais.', 'info', 5000);
  }

  document.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    const f = alvo.closest('[data-filtro-clientes]');
    if (f) { filtro = f.dataset.filtroClientes; desenhar(); return; }
    const c = alvo.closest('[data-abrir-cliente]');
    if (c && !alvo.closest('a')) { abrirCliente(c.dataset.abrirCliente); return; }
    if (alvo.closest('#ad-exportar-clientes')) exportar();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const c = e.target instanceof Element ? e.target.closest('[data-abrir-cliente]') : null;
    if (c) abrirCliente(c.dataset.abrirCliente);
  });
  document.addEventListener('DOMContentLoaded', () => {
    $('#ad-busca-clientes').addEventListener('input', desenhar);
  });

  window.ADM.clientes = { abrirCliente, idDaVendaLoja: chaveLoja };
})();
