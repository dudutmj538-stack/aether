/* =========================================================
   ÆTHER — Painel: base (dados, utilidades, navegação, gaveta, avisos)
   Todo o painel usa o objeto global ADM.
   Segurança: tudo o que o painel lê ou altera passa pelas regras do
   Supabase (supabase/admin.sql). Quem não é administrador não vê nada.
   ========================================================= */
(function () {
  'use strict';

  const CFG = window.AETHER_SUPABASE || {};
  const sb = (CFG.url && CFG.chavePublica && window.supabase && window.supabase.createClient)
    ? window.supabase.createClient(CFG.url, CFG.chavePublica, {
        // Sessão própria do painel (separada da conta de cliente na loja)
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'aether_painel_sessao' }
      })
    : null;

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const escapar = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const numero = (v) => Number(v || 0).toLocaleString('pt-BR');
  const icones = () => { if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); };
  const soDigitos = (v) => String(v || '').replace(/\D/g, '');

  /**
   * Busca usada em todas as abas: cada palavra digitada precisa aparecer em algum campo
   * (sem diferenciar acento/maiúscula, em qualquer ordem). Números também são achados
   * sem pontuação: "123.456" acha o CPF 123.456.789-00, "11 98888" acha o celular.
   */
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const combinaBusca = (busca, campos) => {
    const q = semAcento(busca).trim();
    if (!q) return true;
    const lista = (campos || []).filter((c) => c !== null && c !== undefined && c !== '');
    const texto = semAcento(lista.join(' | '));
    const digitos = lista.map(soDigitos).filter(Boolean).join('|');
    const digitosDe = (s) => soDigitos(s);
    // Só números (CPF, celular, nº do pedido digitados com espaços/pontos): compara os dígitos juntos
    if (!/[a-z]/.test(q) && digitosDe(q).length >= 3 && digitos.includes(digitosDe(q))) return true;
    return q.split(/\s+/).every((p) => {
      if (texto.includes(p)) return true;
      const d = digitosDe(p);
      return d.length >= 3 && d.length === p.replace(/[^0-9a-z]/g, '').length && digitos.includes(d);
    });
  };

  const data = (iso, opcoes) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR', opcoes || { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  const dataHora = (iso) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} · ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  };
  const tempoAtras = (iso) => {
    const ms = Date.now() - new Date(iso).getTime();
    if (Number.isNaN(ms)) return '';
    const min = Math.round(ms / 60000);
    if (min < 1) return 'agora';
    if (min < 60) return `há ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `há ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'ontem' : `há ${d} dias`;
  };
  const mesmoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  /** CPF sempre mascarado no painel: só os 4 primeiros dígitos aparecem (123.4**.***-**) */
  const cpfFormatado = (v) => {
    const c = soDigitos(v);
    if (!c) return '—';
    const m = c.slice(0, 4) + '*'.repeat(Math.max(0, c.length - 4));
    return m.length === 11 ? `${m.slice(0, 3)}.${m.slice(3, 6)}.${m.slice(6, 9)}-${m.slice(9)}` : m;
  };
  /**
   * Celular e CPF do pedido; se o pedido não tiver (pedidos antigos), usa os do
   * pedido mais recente do mesmo cliente (mesma conta ou mesmo e-mail).
   */
  const contatoDoPedido = (p) => {
    const mesmo = (x) => x !== p && ((p.usuario_id && x.usuario_id === p.usuario_id) || (p.email && String(x.email || '').toLowerCase() === String(p.email).toLowerCase()));
    const outros = estado.pedidos.filter(mesmo);
    const achar = (campo) => p[campo] || (outros.find((x) => x[campo]) || {})[campo] || '';
    return { telefone: achar('telefone'), cpf: achar('cpf') };
  };
  const telefoneFormatado = (v) => {
    const t = soDigitos(v);
    if (t.length === 11) return `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}`;
    if (t.length === 10) return `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`;
    return v || '—';
  };
  const linkWhats = (tel, texto) => {
    const t = soDigitos(tel);
    if (t.length < 10) return '';
    return `https://wa.me/55${t}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
  };

  /* ─────────── Situações dos pedidos ─────────── */
  const STATUS = {
    recebido: { nome: 'Aguardando pagamento', curto: 'Aguardando', classe: 'aguardando', icone: 'hourglass' },
    pago: { nome: 'Pago · separar', curto: 'Pago', classe: 'pago', icone: 'badge-check' },
    separacao: { nome: 'Em separação', curto: 'Separando', classe: 'pago', icone: 'package' },
    enviado: { nome: 'Enviado', curto: 'Enviado', classe: 'caminho', icone: 'package-check' },
    em_transito: { nome: 'Em trânsito', curto: 'Em trânsito', classe: 'caminho', icone: 'truck' },
    saiu_entrega: { nome: 'Saiu para entrega', curto: 'Saiu p/ entrega', classe: 'caminho', icone: 'map-pin' },
    entregue: { nome: 'Entregue', curto: 'Entregue', classe: 'entregue', icone: 'house' },
    cancelado: { nome: 'Cancelado', curto: 'Cancelado', classe: 'cancelado', icone: 'circle-x' }
  };
  const PAGOS = ['pago', 'separacao', 'enviado', 'em_transito', 'saiu_entrega', 'entregue'];
  const PARA_ENVIAR = ['pago', 'separacao'];
  const A_CAMINHO = ['enviado', 'em_transito', 'saiu_entrega'];
  const selo = (status) => {
    const s = STATUS[status] || STATUS.recebido;
    return `<span class="ad-selo ad-selo--${s.classe}">${escapar(s.curto)}</span>`;
  };
  const dataPagamento = (p) => {
    const ev = (Array.isArray(p.eventos) ? p.eventos : []).find((e) => e && e.status === 'pago');
    return ev ? ev.data : (PAGOS.includes(p.status) ? p.criado_em : null);
  };

  /* ─────────── Catálogo (fixo + cadastrado pelo painel) ─────────── */
  // Tamanhos por categoria: os mesmos de js/script.js (tamanhosPorCategoria)
  const TAMANHOS_ROUPA = ['M', 'G', 'GG', 'G1', 'G2', 'G3'];
  const TAMANHOS_CALCA = ['36', '38', '40', '42', '44', '46', '48'];
  const TAMANHOS_SAPATO = ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'];
  const tamanhosPorCategoria = (categoria) => {
    if (['Ternos', 'Blazers', 'Camisas Sociais', 'Sobretudos', 'Cintos', 'Cabans', 'Jaquetas', 'Tricôs', 'Moletons', 'Polos', 'Camisetas'].includes(categoria)) return TAMANHOS_ROUPA;
    if (['Calças Sociais', 'Jeans', 'Bermudas', 'Shorts'].includes(categoria)) return TAMANHOS_CALCA;
    if (['Sapatos Sociais', 'Mocassins', 'Botas', 'Tênis', 'Sandálias'].includes(categoria)) return TAMANHOS_SAPATO;
    return ['Único'];
  };
  const modeloDe = (nome, cor) => {
    const sufixo = ` ${cor}`.toLowerCase();
    return cor && nome.toLowerCase().endsWith(sufixo) ? nome.slice(0, -sufixo.length) : nome;
  };
  const miniatura = (src) => (/^img\/produtos\/[^/]+-1\.jpg$/.test(src) ? src.replace('img/produtos/', 'img/produtos/mini/') : src);

  /** Lista fixa: mesmos números do site (201 em diante, na ordem de js/catalogo.js + js/catalogo-extra.js) */
  const catalogoFixo = (() => {
    const base = JSON.parse(JSON.stringify(window.CATALOGO_BASE || {}));
    const extra = window.CATALOGO_EXTRA || {};
    Object.keys(extra).forEach((c) => { if (base[c]) base[c].push(...extra[c]); });
    const lista = [];
    Object.keys(base).forEach((categoria) => {
      base[categoria].forEach((linha) => {
        const [nome, cor, corHex, preco, precoAntigo, img] = linha;
        const fotos = Array.isArray(img) ? img : [img];
        lista.push({
          id: 201 + lista.length, nome, modelo: modeloDe(nome, cor), cor, corHex, categoria,
          preco: Number(preco), precoAntigo, foto: miniatura(fotos[0]), tamanhos: tamanhosPorCategoria(categoria), origem: 'fixo'
        });
      });
    });
    return lista;
  })();
  const CATEGORIAS = Object.keys(window.CATALOGO_BASE || {});

  /** Produto cadastrado no painel → mesmo formato da lista fixa */
  const doBanco = (d) => ({
    id: Number(d.id),
    nome: `${d.modelo} ${d.cor}`,
    modelo: d.modelo,
    cor: d.cor,
    corHex: d.cor_hex,
    categoria: d.categoria,
    preco: Number(d.preco),
    precoAntigo: d.preco_antigo ? Number(d.preco_antigo) : null,
    foto: (Array.isArray(d.fotos) && d.fotos[0]) || '',
    tamanhos: Array.isArray(d.tamanhos) && d.tamanhos.length ? d.tamanhos : tamanhosPorCategoria(d.categoria),
    origem: 'painel',
    ativo: d.ativo !== false,
    bruto: d
  });

  /* ─────────── Estado e carregamento ─────────── */
  const estado = {
    usuario: null,
    pedidos: [],
    clientes: [],
    estoque: new Map(), // "id|tamanho" → quantidade
    produtosDb: [],
    carregadoEm: null,
    erros: {}
  };
  const todosProdutos = () => [...catalogoFixo, ...estado.produtosDb.map(doBanco)];
  const produtoPorId = (id) => todosProdutos().find((p) => p.id === Number(id)) || null;
  const produtoDoItem = (item) => {
    if (!item) return null;
    const porId = Number(item.id) > 0 ? produtoPorId(item.id) : null;
    if (porId) return porId;
    const alvo = `${item.nome || ''} ${item.cor || ''}`.trim().toLowerCase();
    return todosProdutos().find((p) => p.nome.toLowerCase() === alvo || (p.modelo.toLowerCase() === String(item.nome || '').toLowerCase() && String(p.cor).toLowerCase() === String(item.cor || '').toLowerCase())) || null;
  };

  const carregar = async () => {
    if (!sb) return;
    const [ped, cli, est, prod] = await Promise.all([
      sb.from('pedidos').select('*').order('criado_em', { ascending: false }).limit(2000),
      sb.rpc('admin_clientes'),
      sb.from('estoque').select('*'),
      sb.from('produtos').select('*').order('id', { ascending: true })
    ]);
    estado.erros = {};
    if (ped.error) estado.erros.pedidos = ped.error.message; else estado.pedidos = ped.data || [];
    if (cli.error) estado.erros.clientes = cli.error.message; else estado.clientes = cli.data || [];
    if (est.error) estado.erros.estoque = est.error.message;
    else {
      estado.estoque = new Map();
      (est.data || []).forEach((l) => estado.estoque.set(`${l.produto_id}|${l.tamanho}`, Number(l.quantidade) || 0));
    }
    if (prod.error) estado.erros.produtos = prod.error.message; else estado.produtosDb = prod.data || [];
    estado.carregadoEm = new Date();
    const erros = Object.keys(estado.erros);
    if (erros.length) {
      console.warn('Painel: algumas partes não carregaram', estado.erros);
      toast(`Não foi possível carregar: ${erros.join(', ')}. Confira se o supabase/admin.sql foi rodado.`, 'erro', 7000);
    }
  };

  /* ─────────── Avisos ─────────── */
  function toast(texto, tipo = 'ok', ms = 3500) {
    const caixa = $('#ad-toasts');
    const el = document.createElement('div');
    el.className = `ad-toast ad-toast--${tipo}`;
    el.innerHTML = `<i data-lucide="${tipo === 'erro' ? 'circle-alert' : tipo === 'info' ? 'info' : 'check'}"></i><span>${escapar(texto)}</span>`;
    caixa.appendChild(el);
    icones();
    requestAnimationFrame(() => el.classList.add('visivel'));
    setTimeout(() => { el.classList.remove('visivel'); setTimeout(() => el.remove(), 300); }, ms);
  }

  /** Confirmação simples (usa o confirm do navegador: claro e confiável no celular) */
  const confirmar = (texto) => window.confirm(texto);

  /* ─────────── Navegação entre telas ─────────── */
  const telas = {};
  const TITULOS = { inicio: 'Início', vendas: 'Vendas', estoque: 'Estoque', produtos: 'Produtos', clientes: 'Clientes' };
  let telaAtual = 'inicio';
  const registrarTela = (nome, desenhar) => { telas[nome] = desenhar; };
  const irPara = (nome) => {
    if (!TITULOS[nome]) nome = 'inicio';
    telaAtual = nome;
    $$('.ad-tela').forEach((t) => { t.hidden = t.dataset.telaConteudo !== nome; });
    $$('.ad-aba').forEach((b) => b.classList.toggle('ativa', b.dataset.tela === nome));
    $('#ad-titulo').textContent = TITULOS[nome];
    document.title = `${TITULOS[nome]} — Painel ÆTHER`;
    if (telas[nome]) telas[nome]();
    icones();
    window.scrollTo({ top: 0 });
    try { sessionStorage.setItem('aether_admin_tela', nome); } catch (e) { /* sem armazenamento */ }
  };
  const redesenhar = () => { if (telas[telaAtual]) telas[telaAtual](); atualizarContadores(); icones(); };

  const atualizarContadores = () => {
    // Número na aba Vendas = pedidos pagos esperando envio (o que precisa de você agora)
    const enviar = estado.pedidos.filter((p) => PARA_ENVIAR.includes(p.status)).length;
    const nv = $('#ad-num-vendas');
    if (nv) { nv.textContent = enviar; nv.hidden = !enviar; nv.title = `${enviar} para enviar`; }
    const s = $('#ad-sincronia');
    if (estado.carregadoEm) s.textContent = `Atualizado ${estado.carregadoEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  };

  /* ─────────── Gaveta (detalhes) ─────────── */
  let aoFecharGaveta = null;
  const abrirGaveta = (titulo, html, opcoes = {}) => {
    const g = $('#ad-gaveta');
    $('#ad-gaveta-titulo').textContent = titulo;
    $('#ad-gaveta-acoes').innerHTML = opcoes.acoes || '';
    const corpo = $('#ad-gaveta-corpo');
    corpo.innerHTML = html;
    corpo.scrollTop = 0;
    aoFecharGaveta = opcoes.aoFechar || null;
    if (g.hidden) {
      g.hidden = false;
      document.documentElement.classList.add('ad-travado');
      requestAnimationFrame(() => g.classList.add('aberta'));
    }
    icones();
    return corpo;
  };
  const fecharGaveta = () => {
    const g = $('#ad-gaveta');
    if (g.hidden) return;
    g.classList.remove('aberta');
    document.documentElement.classList.remove('ad-travado');
    if (aoFecharGaveta) { const f = aoFecharGaveta; aoFecharGaveta = null; f(); }
    setTimeout(() => { g.hidden = true; $('#ad-gaveta-corpo').innerHTML = ''; }, 260);
    if (location.hash.startsWith('#pedido')) history.replaceState(history.state, '', location.pathname);
  };
  const gavetaAberta = () => !$('#ad-gaveta').hidden;

  /* ─────────── Imagens: reduz antes de enviar (fotos de celular são enormes) ─────────── */
  const reduzirImagem = (arquivo, maximo = 1600, qualidade = 0.86) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, maximo / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * escala);
      c.height = Math.round(img.height * escala);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('imagem'))), 'image/jpeg', qualidade);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagem')); };
    img.src = url;
  });

  /* ─────────── Planilha (CSV que abre certo no Excel) ─────────── */
  const baixarCsv = (nome, linhas) => {
    const celula = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const texto = '﻿' + linhas.map((l) => l.map(celula).join(';')).join('\r\n');
    const blob = new Blob([texto], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /** Carrega um script de fora só quando for usado (QR Code, leitor de código de barras) */
  const scriptsCarregados = {};
  const carregarScript = (src) => {
    if (!scriptsCarregados[src]) {
      scriptsCarregados[src] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = () => { delete scriptsCarregados[src]; reject(new Error(`Não carregou ${src}`)); };
        document.head.appendChild(s);
      });
    }
    return scriptsCarregados[src];
  };

  window.ADM = {
    sb, $, $$, escapar, brl, numero, icones, soDigitos, combinaBusca, data, dataHora, tempoAtras, mesmoDia,
    cpfFormatado, telefoneFormatado, contatoDoPedido, linkWhats, STATUS, PAGOS, PARA_ENVIAR, A_CAMINHO, selo, dataPagamento,
    tamanhosPorCategoria, CATEGORIAS, catalogoFixo, todosProdutos, produtoPorId, produtoDoItem, doBanco,
    estado, carregar, toast, confirmar, registrarTela, irPara, redesenhar, atualizarContadores,
    abrirGaveta, fecharGaveta, gavetaAberta, reduzirImagem, baixarCsv, carregarScript,
    telaAtual: () => telaAtual
  };
})();
