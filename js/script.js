/* =========================================================
   ÆTHER — Elegância que se veste.
   Script principal (JavaScript puro, sem frameworks)
   ========================================================= */

document.addEventListener('DOMContentLoaded', async () => {
  'use strict';
  // Espera os produtos cadastrados pelo painel (js/produtos-db.js; no máximo 2,5 s)
  try { await window.AETHER_PRODUTOS_DB_PRONTO; } catch (e) { /* segue com o catálogo fixo */ }
  const DURACAO_SLIDE = 6000;

  /* ─────────────────────────────────────────────
     1. CONFIGURAÇÕES E UTILITÁRIOS
     ───────────────────────────────────────────── */
  const FRETE_GRATIS = 399;
  const PARCELAS = 10;
  const PARCELA_MINIMA = 30; // igual ao checkout
  /** Texto das parcelas com a mesma regra do checkout (até 10x, parcela mínima de R$ 30) */
  const textoParcelas = (preco) => {
    const n = Math.max(1, Math.min(PARCELAS, Math.floor(preco / PARCELA_MINIMA)));
    return n > 1 ? `ou ${n}x de ${brl(preco / n)} sem juros` : 'à vista no cartão';
  };
  const CHAVE_SACOLA = 'aether_sacola';
  const CHAVE_FAVORITOS = 'aether_favoritos';

  const reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ponteiroFino = window.matchMedia('(hover: hover) and (pointer: fine)');

  const $ = (seletor, contexto = document) => contexto.querySelector(seletor);
  const $$ = (seletor, contexto = document) => Array.from(contexto.querySelectorAll(seletor));

  /** Formata número como moeda brasileira: R$ 1.299,90 */
  const brl = (valor) =>
    valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/ /g, ' ');

  /** Foto local (ex.: img/produtos/terno.jpg) é usada como está; senão, monta a URL do Unsplash */
  const ehLocal = (id) => /[\/.]/.test(String(id));
  const foto = (id, largura = 800) =>
    ehLocal(id) ? id : `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${largura}&q=75`;

  /** Bloco de "peças chegando" para listas vazias */
  const htmlVazio = (titulo, texto) => `
    <div class="vazio glass">
      <i data-lucide="sparkles"></i>
      <p class="vazio__titulo">${titulo}</p>
      <p class="vazio__texto">${texto}</p>
    </div>`;

  /** Remove acentos e deixa minúsculo (para a busca) */
  const normalizar = (texto) =>
    String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  /** Escapa texto antes de inserir como HTML */
  const escapar = (texto) =>
    String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Lê e grava no localStorage com segurança */
  const armazenamento = {
    ler(chave, padrao) {
      try {
        const valor = localStorage.getItem(chave);
        return valor ? JSON.parse(valor) : padrao;
      } catch (erro) {
        return padrao;
      }
    },
    gravar(chave, valor) {
      try {
        localStorage.setItem(chave, JSON.stringify(valor));
      } catch (erro) {
        /* armazenamento indisponível: segue sem salvar */
      }
    }
  };

  /** Recria os ícones Lucide (se a biblioteca carregou) */
  const atualizarIcones = () => {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  };

  /* ─────────────────────────────────────────────
     2. DADOS: CATEGORIAS, OCASIÕES E PRODUTOS
     Todas as fotos mostram a peça sendo usada.
     ───────────────────────────────────────────── */
  const categorias = [
    { nome: 'Ternos', img: 'img/produtos/terno-120s-preto-1.jpg', alt: 'Homem de terno alfaiataria super 120s preto' },
    { nome: 'Blazers', img: 'img/produtos/blazer-live-preto-1.jpg', alt: 'Homem de blazer live liso preto' },
    { nome: 'Camisas Sociais', img: 'img/produtos/camisa-austin-branco-1.jpg', alt: 'Homem de camisa social manga longa Austin branca' },
    { nome: 'Calças Sociais', img: 'img/produtos/calca-cos-invertido-preto-2.jpg', alt: 'Homem de calça social preta' },
    { nome: 'Sapatos Sociais', img: 'img/produtos/sapato-oxford-preto-1.jpg', alt: 'Sapato oxford de couro preto' },
    { nome: 'Gravatas', img: 'img/produtos/gravata-seda-preto-1.jpg', alt: 'Gravata de seda preta' },
    { nome: 'Cintos', img: 'img/produtos/cinto-couro-liso-preto-1.jpg', alt: 'Cinto de couro liso preto' },
    { nome: 'Lenços de Bolso', img: 'img/produtos/lenco-cerimonial-texturizado-1.jpg', alt: 'Lenço de bolso cerimonial branco' },
    { nome: 'Sobretudos', img: 'img/produtos/casaco-ardow-preto-1.jpg', alt: 'Homem de casaco sobretudo preto' },
    { nome: 'Cabans', img: 'img/produtos/caban-curto-preto-1.jpg', alt: 'Homem de caban curto preto' },
    { nome: 'Jaquetas', img: 'img/produtos/jaqueta-regulador-preto-1.jpg', alt: 'Homem de jaqueta preta' },
    { nome: 'Tricôs', img: 'img/produtos/trico-polo-preto-1.jpg', alt: 'Homem de polo de tricô preta' },
    { nome: 'Moletons', img: 'img/produtos/moletom-gola-media-preto-1.jpg', alt: 'Homem de moletom gola média preto' },
    { nome: 'Polos', img: 'img/produtos/polo-interloque-preto-1.jpg', alt: 'Homem de camisa polo preta' },
    { nome: 'Camisetas', img: 'img/produtos/camiseta-gola-cruzada-branco-1.jpg', alt: 'Homem de camiseta branca' },
    { nome: 'Jeans', img: 'img/produtos/jeans-black-stone-preto-1.jpg', alt: 'Homem de calça jeans preta' },
    { nome: 'Bermudas', img: 'img/produtos/bermuda-live-branco-1.jpg', alt: 'Homem de bermuda branca' },
    { nome: 'Shorts', img: 'img/produtos/short-live-branco-1.jpg', alt: 'Homem de short branco' },
    { nome: 'Mocassins', img: 'img/produtos/mocassim-comfy-preto-1.jpg', alt: 'Mocassim de couro preto' },
    { nome: 'Botas', img: 'img/produtos/bota-chelsea-preto-1.jpg', alt: 'Bota chelsea de couro preta' },
    { nome: 'Tênis', img: 'img/produtos/tenis-floater-branco-1.jpg', alt: 'Tênis de couro branco' },
    { nome: 'Sandálias', img: 'img/produtos/sandalia-tiras-preto-1.jpg', alt: 'Sandália de couro de tiras preta' }
  ];

  const ocasioes = [
    { id: 'casamento', nome: 'Casamento', texto: 'Ternos, coletes e abotoaduras para o grande dia.', icone: 'gem', img: '', alt: '' },
    { id: 'trabalho', nome: 'Trabalho e Negócios', texto: 'Alfaiataria impecável do escritório à reunião.', icone: 'briefcase', img: '', alt: '' },
    { id: 'formatura', nome: 'Formatura', texto: 'Presença marcante para celebrar a conquista.', icone: 'graduation-cap', img: '', alt: '' },
    { id: 'gala', nome: 'Evento de Gala', texto: 'Ternos escuros e acessórios para noites especiais.', icone: 'wine', img: '', alt: '' }
  ];

  /** Tamanhos: roupas e cintos do M ao G3, calças do 36 ao 48, sapatos do 36 ao 46 */
  const TAMANHOS_ROUPA = ['M', 'G', 'GG', 'G1', 'G2', 'G3'];
  const TAMANHOS_CALCA = ['36', '38', '40', '42', '44', '46', '48'];
  const TAMANHOS_SAPATO = ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'];

  const tamanhosPorCategoria = (categoria) => {
    switch (categoria) {
      case 'Ternos':
      case 'Blazers':
      case 'Camisas Sociais':
      case 'Sobretudos':
      case 'Cintos':
      case 'Cabans':
      case 'Jaquetas':
      case 'Tricôs':
      case 'Moletons':
      case 'Polos':
      case 'Camisetas':
        return TAMANHOS_ROUPA;
      case 'Calças Sociais':
      case 'Jeans':
      case 'Bermudas':
      case 'Shorts':
        return TAMANHOS_CALCA;
      case 'Sapatos Sociais':
      case 'Mocassins':
      case 'Botas':
      case 'Tênis':
      case 'Sandálias':
        return TAMANHOS_SAPATO;
      default:
        return ['Único']; // gravatas e lenços
    }
  };

  /** Ocasiões padrão de cada categoria */
  const ocasioesPorCategoria = {
    'Ternos': ['casamento', 'trabalho', 'formatura'],
    'Blazers': ['trabalho', 'formatura'],
    'Camisas Sociais': ['trabalho', 'casamento', 'formatura'],
    'Calças Sociais': ['trabalho'],
    'Sapatos Sociais': ['casamento', 'trabalho', 'formatura'],
    'Gravatas': ['trabalho', 'casamento', 'formatura'],
    'Cintos': ['trabalho'],
    'Lenços de Bolso': ['casamento', 'gala'],
    'Sobretudos': ['trabalho'],
    'Cabans': ['trabalho'],
    'Jaquetas': ['trabalho'],
    'Tricôs': ['trabalho'],
    'Moletons': [],
    'Polos': ['trabalho'],
    'Camisetas': [],
    'Jeans': [],
    'Bermudas': [],
    'Shorts': [],
    'Mocassins': ['trabalho', 'formatura'],
    'Botas': ['trabalho'],
    'Tênis': [],
    'Sandálias': []
  };

  /*
   * Catálogo — as peças são adicionadas uma a uma, com as fotos da pasta img/produtos.
   * Cada linha: [nome, cor, cor em hex, preço, preço antigo (ou null), foto, descrição da foto, grupo]
   * grupo: 'promo' (Promoções, só com preço antigo real), 'mais' (Seleção ÆTHER), 'novo' (Nova Coleção) ou ''
   * Exemplo:
   *   ['Terno Slim Preto', 'Preto', '#141414', 1299.9, null, 'img/produtos/terno-slim-preto.jpg', 'Homem de terno slim preto', 'novo'],
   */
  // Catálogo principal: arquivo js/catalogo.js (o servidor também lê, para conferir os preços do Pix)
  const catalogo = window.CATALOGO_BASE || {};

  // Modelos extras (arquivo js/catalogo-extra.js) entram depois dos que já estavam aqui
  const catalogoExtra = window.CATALOGO_EXTRA || {};
  Object.keys(catalogoExtra).forEach((categoria) => {
    if (catalogo[categoria]) catalogo[categoria].push(...catalogoExtra[categoria]);
  });

  /** Nome do modelo = nome da peça sem a cor no final ("Caban Curto Preto" → "Caban Curto") */
  const modeloDe = (nome, cor) => {
    const sufixo = ` ${cor}`.toLowerCase();
    return cor && nome.toLowerCase().endsWith(sufixo) ? nome.slice(0, -sufixo.length) : nome;
  };

  // Gera a lista de produtos a partir do catálogo (IDs a partir de 201).
  // Cada cor é um produto; a primeira cor de cada modelo é a "principal" (a que aparece nas vitrines).
  const produtos = [];
  const modelosVistos = new Set();
  Object.keys(catalogo).forEach((categoria) => {
    catalogo[categoria].forEach((linha, i) => {
      const [nome, cor, corHex, preco, precoAntigo, img, alt, grupo] = linha;
      const modelo = modeloDe(nome, cor);
      const chaveModelo = `${categoria}|${modelo}`;
      const principal = !modelosVistos.has(chaveModelo);
      modelosVistos.add(chaveModelo);
      const ocasioesDoItem = [...ocasioesPorCategoria[categoria]];
      if (/smoking|borboleta|plastron|veludo|jacquard/i.test(nome) && !ocasioesDoItem.includes('gala')) ocasioesDoItem.push('gala');
      produtos.push({
        id: 201 + produtos.length,
        nome,
        modelo,
        principal,
        categoria,
        cor,
        corHex,
        preco,
        precoAntigo,
        imagens: Array.isArray(img) ? img : [img],
        alts: [alt],
        grupos: grupo === 'promo' ? ['promo'] : grupo === 'mais' ? ['maisvendido'] : grupo === 'novo' ? ['lancamento'] : [],
        ocasioes: ocasioesDoItem,
        tamanhos: tamanhosPorCategoria(categoria)
      });
    });
  });

  // Produtos cadastrados pelo painel (tabela "produtos"; números a partir de 100001, nunca coincidem com os de cima)
  (Array.isArray(window.AETHER_PRODUTOS_DB) ? window.AETHER_PRODUTOS_DB : []).forEach((d) => {
    if (!d || !catalogo[d.categoria] || !(Number(d.preco) > 0) || !d.modelo || !d.cor) return;
    const categoria = d.categoria;
    const modelo = String(d.modelo).trim();
    const cor = String(d.cor).trim();
    const nome = `${modelo} ${cor}`;
    const chaveModelo = `${categoria}|${modelo}`;
    const principal = !modelosVistos.has(chaveModelo);
    modelosVistos.add(chaveModelo);
    const fotos = (Array.isArray(d.fotos) ? d.fotos : []).filter((f) => /^https:\/\//.test(String(f)));
    const tamanhosProprios = (Array.isArray(d.tamanhos) ? d.tamanhos : []).map(String).filter(Boolean);
    const precoAntigo = Number(d.preco_antigo) > Number(d.preco) ? Number(d.preco_antigo) : null;
    produtos.push({
      id: Number(d.id),
      nome,
      modelo,
      principal,
      categoria,
      cor,
      corHex: /^#[0-9a-f]{6}$/i.test(String(d.cor_hex || '')) ? d.cor_hex : '#141414',
      preco: Number(d.preco),
      precoAntigo,
      imagens: fotos.length ? fotos : ['img/produtos/mini/sandalia-tiras-preto-1.jpg'],
      alts: [String(d.descricao || nome)],
      grupos: d.grupo === 'promo' && precoAntigo ? ['promo'] : d.grupo === 'mais' ? ['maisvendido'] : d.grupo === 'novo' ? ['lancamento'] : [],
      ocasioes: [...(ocasioesPorCategoria[categoria] || [])],
      tamanhos: tamanhosProprios.length ? tamanhosProprios : tamanhosPorCategoria(categoria)
    });
  });

  /** Todas as cores do mesmo modelo */
  const coresDoModelo = (p) => produtos.filter((o) => o.categoria === p.categoria && o.modelo === p.modelo);

  /** Deixa só uma peça por modelo (a primeira que aparecer na lista) */
  const umPorModelo = (lista) => {
    const vistos = new Set();
    return lista.filter((p) => {
      const chave = `${p.categoria}|${p.modelo}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    });
  };

  const principais = produtos.filter((p) => p.principal);

  // Quantidade de modelos em cada categoria
  categorias.forEach((c) => { c.qtd = principais.filter((p) => p.categoria === c.nome).length; });

  const buscarProduto = (id) => produtos.find((p) => p.id === Number(id));

  /** Miniatura nítida (img/produtos/mini) da primeira foto, feita para o carrinho e o checkout */
  const miniatura = (src) => (/^img\/produtos\/[^/]+-1\.jpg$/.test(src) ? src.replace('img/produtos/', 'img/produtos/mini/') : src);
  const desconto = (p) => (p.precoAntigo ? Math.round((1 - p.preco / p.precoAntigo) * 100) : 0);
  const ehTamanhoUnico = (p) => p.tamanhos.length === 1;

  /**
   * Estoque real (tabela "estoque" do Supabase, carregada por js/estoque.js).
   * Peça/tamanho sem linha na tabela = sem controle (nunca aparece esgotado: nada de escassez inventada).
   */
  const estoqueMapa = new Map();
  const tamanhoEsgotado = (p, tamanho) => {
    if (!p) return false;
    const q = estoqueMapa.get(`${p.id}|${tamanho}`);
    return q !== undefined && q <= 0;
  };
  const nomeOcasiao = (id) => {
    const o = ocasioes.find((x) => x.id === id);
    return o ? o.nome : '';
  };

  /* ─────────────────────────────────────────────
     3. ESTADO (SACOLA E FAVORITOS)
     Itens antigos ou inválidos são limpos automaticamente.
     ───────────────────────────────────────────── */
  let sacola = armazenamento.ler(CHAVE_SACOLA, []);
  if (!Array.isArray(sacola)) sacola = [];
  sacola = sacola.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const p = buscarProduto(item.id);
    return p && Number(item.qtd) > 0 && p.tamanhos.includes(String(item.tamanho));
  }).map((item) => ({ id: Number(item.id), tamanho: String(item.tamanho), qtd: Math.floor(Number(item.qtd)) }));

  let favoritos = armazenamento.ler(CHAVE_FAVORITOS, []);
  if (!Array.isArray(favoritos)) favoritos = [];
  favoritos = new Set(favoritos.filter((id) => buscarProduto(id)).map(Number));

  // Regrava já limpo (remove de vez os produtos antigos de streetwear)
  armazenamento.gravar(CHAVE_SACOLA, sacola);
  armazenamento.gravar(CHAVE_FAVORITOS, Array.from(favoritos));

  /* ─────────────────────────────────────────────
     4. FALLBACK DE IMAGENS
     Se uma imagem não carregar, ela some com elegância.
     ───────────────────────────────────────────── */
  document.addEventListener('error', (evento) => {
    const alvo = evento.target;
    if (alvo && alvo.tagName === 'IMG') alvo.classList.add('img-erro');
  }, true);

  /* ─────────────────────────────────────────────
     5. ANO AUTOMÁTICO NO FOOTER
     ───────────────────────────────────────────── */
  const ano = $('#ano');
  if (ano) ano.textContent = new Date().getFullYear();

  /* ─────────────────────────────────────────────
     6. TOAST DE VIDRO
     ───────────────────────────────────────────── */
  const containerToasts = $('#toasts');

  const mostrarToast = (mensagem, icone = 'check') => {
    if (!containerToasts) return;
    const toast = document.createElement('div');
    toast.className = 'toast glass';
    toast.setAttribute('role', 'status');
    toast.innerHTML = `<i data-lucide="${icone}"></i><span>${escapar(mensagem)}</span>`;
    containerToasts.appendChild(toast);
    atualizarIcones();

    requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('visivel')));

    setTimeout(() => {
      toast.classList.remove('visivel');
      setTimeout(() => toast.remove(), 700);
    }, 2600);
  };

  /* ─────────────────────────────────────────────
     7. RENDERIZAÇÃO: CARD DE PRODUTO
     ───────────────────────────────────────────── */
  const htmlCardProduto = (p, indice = 0) => {
    const pct = desconto(p);
    const ehFavorito = favoritos.has(p.id);

    // Os tamanhos ficam só na página da peça (abre ao tocar na foto ou em "Comprar")
    return `
      <article class="produto glass glass--interativo reveal" data-produto="${p.id}" style="--i:${indice % 4}">
        <div class="produto__midia" data-abrir tabindex="0" role="button" aria-label="Ver detalhes de ${escapar(p.nome)}">
          <span class="produto__ver glass" aria-hidden="true">Ver detalhes</span>
          ${pct > 0 ? `<span class="selo glass">-${pct}%</span>` : ''}
          <button type="button" class="fav icone-btn glass ${ehFavorito ? 'ativo' : ''}" data-fav="${p.id}"
            aria-pressed="${ehFavorito}" aria-label="${ehFavorito ? 'Remover dos' : 'Adicionar aos'} favoritos: ${escapar(p.nome)}">
            <i data-lucide="heart"></i>
          </button>
          <img class="img-1" src="${foto(p.imagens[0], 700)}" alt="${escapar(p.alts[0])}" loading="lazy" draggable="false" width="700" height="875">
          ${p.imagens[1]
            ? `<img class="img-2" src="${foto(p.imagens[1], 700)}" alt="${escapar(p.alts[1] || p.alts[0])}" loading="lazy" draggable="false" width="700" height="875">`
            : `<img class="img-2 img-detalhe" src="${foto(p.imagens[0], 700)}" alt="Detalhe ampliado: ${escapar(p.alts[0])}" loading="lazy" draggable="false" width="700" height="875">`}
        </div>
        <div class="produto__info">
          <p class="produto__cat">${escapar(p.categoria)}</p>
          <h3 class="produto__nome">${escapar(p.modelo)}</h3>
          ${p.cor ? (() => {
            const outras = coresDoModelo(p).length - 1;
            return `<p class="produto__cor"><span class="produto__swatch" style="background:${p.corHex}" aria-hidden="true"></span>${escapar(p.cor)}${outras > 0 ? ` · +${outras} ${outras === 1 ? 'cor' : 'cores'}` : ''}</p>`;
          })() : ''}
          <div class="precos">
            ${p.precoAntigo ? `<s aria-label="Preço anterior">${brl(p.precoAntigo)}</s>` : ''}
            <strong>${brl(p.preco)}</strong>
          </div>
          <p class="parcelas">${textoParcelas(p.preco)}</p>
          <div class="produto__acoes">
            <button type="button" class="btn btn--forte glass glass--interativo js-add" data-id="${p.id}" aria-label="${ehTamanhoUnico(p) ? `Adicionar ${escapar(p.nome)} ao carrinho` : `Comprar ${escapar(p.nome)}: escolher o tamanho`}">
              <i data-lucide="shopping-cart"></i> <span class="js-add__texto">Comprar</span>
            </button>
          </div>
        </div>
      </article>
    `;
  };

  /* ─────────────────────────────────────────────
     8. RENDERIZAÇÃO: CATEGORIAS
     ───────────────────────────────────────────── */
  /** Ícone mostrado no card enquanto a categoria não tem foto de capa */
  const iconesCategoria = {
    'Ternos': 'briefcase', 'Blazers': 'shirt', 'Camisas Sociais': 'shirt', 'Calças Sociais': 'ruler',
    'Sapatos Sociais': 'footprints', 'Gravatas': 'award', 'Cintos': 'circle-dot',
    'Lenços de Bolso': 'flower-2', 'Sobretudos': 'snowflake', 'Cabans': 'snowflake', 'Jaquetas': 'wind',
    'Tricôs': 'layers', 'Moletons': 'cloud', 'Polos': 'shirt', 'Camisetas': 'shirt', 'Jeans': 'ruler',
    'Bermudas': 'sun', 'Shorts': 'sun', 'Mocassins': 'footprints', 'Botas': 'footprints', 'Tênis': 'footprints',
    'Sandálias': 'footprints'
  };

  const gridCategorias = $('#grid-categorias');
  if (gridCategorias) {
    gridCategorias.innerHTML = categorias.map((c, i) => `
      <a href="#" class="categoria reveal" data-categoria="${escapar(c.nome)}" style="--i:${i % 4}"
         aria-label="Ver ${escapar(c.nome)} — ${c.qtd ? `${c.qtd} produto${c.qtd === 1 ? '' : 's'}` : 'em breve'}">
        <div class="categoria__card glass glass--interativo">
          <div class="categoria__img">
            ${c.img
              ? `<img src="${foto(c.img, 600)}" alt="${escapar(c.alt)}" loading="lazy" width="600" height="750">`
              : `<span class="capa-vazia" aria-hidden="true"><i data-lucide="${iconesCategoria[c.nome] || 'sparkles'}"></i></span>`}
          </div>
          <div class="categoria__info">
            <h3 class="categoria__nome">${escapar(c.nome)}</h3>
            <span class="categoria__qtd">${c.qtd ? `${c.qtd} produto${c.qtd === 1 ? '' : 's'}` : 'Em breve'}</span>
          </div>
        </div>
      </a>
    `).join('');
  }

  /* ─────────────────────────────────────────────
     9. RENDERIZAÇÃO: OCASIÕES
     ───────────────────────────────────────────── */
  const gridOcasioes = $('#grid-ocasioes');
  if (gridOcasioes) {
    gridOcasioes.innerHTML = ocasioes.map((o, i) => `
      <a href="#" class="ocasiao glass glass--interativo reveal" data-ocasiao="${o.id}" style="--i:${i}"
         aria-label="Ver peças para ${escapar(o.nome)}">
        <div class="ocasiao__img">
          <span class="ocasiao__icone glass" aria-hidden="true"><i data-lucide="${o.icone}"></i></span>
          ${o.img
            ? `<img src="${foto(o.img, 700)}" alt="${escapar(o.alt)}" loading="lazy" width="600" height="800">`
            : `<span class="capa-vazia" aria-hidden="true"><i data-lucide="${o.icone}"></i></span>`}
        </div>
        <div class="ocasiao__info">
          <h3 class="ocasiao__nome">${escapar(o.nome)}</h3>
          <p class="ocasiao__texto">${escapar(o.texto)}</p>
          <span class="ocasiao__link">Ver peças <i data-lucide="arrow-right"></i></span>
        </div>
      </a>
    `).join('');
  }

  let observadorReveal = null; // criado na seção 21

  /* ─────────────────────────────────────────────
     10. RENDERIZAÇÃO: PROMOÇÕES, MAIS VENDIDOS E NOVA COLEÇÃO
     ───────────────────────────────────────────── */
  const carrosselPromos = $('#carrossel-promos');
  if (carrosselPromos) {
    const promos = umPorModelo(produtos.filter((p) => p.grupos.includes('promo')));
    carrosselPromos.innerHTML = promos.length
      ? promos.map((p, i) => htmlCardProduto(p, i)).join('')
      : htmlVazio('Promoções em breve', 'As ofertas do dia aparecem aqui assim que as novas peças chegarem.');
  }

  const gridMaisVendidos = $('#grid-mais-vendidos');
  if (gridMaisVendidos) {
    const maisVendidos = umPorModelo(produtos.filter((p) => p.grupos.includes('maisvendido'))).slice(0, 4);
    gridMaisVendidos.innerHTML = maisVendidos.length
      ? maisVendidos.map((p, i) => htmlCardProduto(p, i)).join('')
      : htmlVazio('Em breve', 'Os mais desejados da ÆTHER aparecem aqui.');
  }

  const bento = $('#bento-lancamentos');
  if (bento && !produtos.some((p) => p.grupos.includes('lancamento'))) {
    bento.innerHTML = htmlVazio('Nova coleção em breve', 'Os lançamentos da temporada estão a caminho.');
  } else if (bento) {
    bento.innerHTML = umPorModelo(produtos.filter((p) => p.grupos.includes('lancamento')))
      .slice(0, 5)
      .map((p, i) => `
        <article class="bento__item glass glass--interativo reveal ${i === 0 ? 'bento__item--grande' : ''}" data-produto="${p.id}" data-abrir tabindex="0" aria-label="Ver detalhes de ${escapar(p.nome)}" style="--i:${i}">
          <img src="${foto(p.imagens[0], i === 0 ? 1200 : 700)}" alt="${escapar(p.alts[0])}" loading="lazy">
          <div class="bento__gradiente" aria-hidden="true"></div>
          <span class="selo selo--novo glass">Novo</span>
          <div class="bento__info">
            <div>
              <h3 class="bento__nome">${escapar(p.nome)}</h3>
              <p class="bento__preco"><strong>${brl(p.preco)}</strong><br>${textoParcelas(p.preco)}</p>
            </div>
            <button type="button" class="icone-btn glass glass--interativo js-add-rapido" data-id="${p.id}" aria-label="${ehTamanhoUnico(p) ? `Adicionar ${escapar(p.nome)} ao carrinho` : `Comprar ${escapar(p.nome)}: escolher o tamanho`}">
              <i data-lucide="plus"></i>
            </button>
          </div>
        </article>
      `).join('');
  }

  /* ─────────────────────────────────────────────
     11. PRELOADER
     Some quando a 1ª imagem do hero carregar ou após 2,5s.
     ───────────────────────────────────────────── */
  const preloader = $('#preloader');
  const heroTexto = $('#hero-texto');
  let preloaderEscondido = false;

  const esconderPreloader = () => {
    if (preloaderEscondido) return;
    preloaderEscondido = true;
    document.body.classList.remove('carregando');
    document.body.classList.add('pronto');
    if (heroTexto) heroTexto.classList.add('visivel');
    if (preloader) {
      preloader.classList.add('oculto');
      setTimeout(() => { preloader.style.display = 'none'; }, 900);
    }
  };

  setTimeout(esconderPreloader, 2500);

  /* ─────────────────────────────────────────────
     12. HERO: SLIDESHOW DE IMAGENS
     ───────────────────────────────────────────── */
  const hero = $('.hero');
  const slides = $$('.slide');
  const heroConteudo = $('#hero-conteudo');
  const heroTitulo = $('#hero-titulo');
  const heroSub = $('#hero-sub');
  const containerIndicadores = $('#hero-indicadores');
  let indicadores = [];
  let slideAtual = 0;
  let inicioSlide = performance.now();
  let pausadoEm = null;
  let trocaTexto = 0;

  const imagemDoSlide = (slide) => $('img', slide);

  /** Coloca o src real em uma imagem que ainda está só com data-src */
  const carregarImagem = (slide) => {
    const img = imagemDoSlide(slide);
    // Versão de celular (<source media>) também começa só com data-srcset
    $$('source[data-srcset]', slide).forEach((s) => { if (!s.getAttribute('srcset')) s.srcset = s.dataset.srcset; });
    if (img && !img.getAttribute('src') && img.dataset.src) img.src = img.dataset.src;
  };

  const slideValido = (i) => slides[i] && !slides[i].classList.contains('erro');

  /** Próximo slide válido na direção indicada (+1 ou -1) */
  const vizinho = (de, direcao) => {
    for (let passo = 1; passo <= slides.length; passo++) {
      const i = (de + direcao * passo + slides.length * passo) % slides.length;
      if (slideValido(i)) return i;
    }
    return de;
  };

  const atualizarTextoHero = (slide, imediato = false) => {
    if (!heroTexto || !heroTitulo || !heroSub) return;
    const aplicar = () => {
      heroTitulo.textContent = slide.dataset.titulo || '';
      heroSub.textContent = slide.dataset.sub || '';
      const direita = slide.dataset.lado === 'direita';
      if (heroConteudo) heroConteudo.classList.toggle('hero__conteudo--direita', direita);
      if (hero) hero.classList.toggle('lado-direita', direita);
    };
    if (imediato) { aplicar(); return; }

    const token = ++trocaTexto;
    heroTexto.classList.remove('visivel');
    setTimeout(() => {
      if (token !== trocaTexto) return;
      aplicar();
      requestAnimationFrame(() => {
        if (token === trocaTexto) heroTexto.classList.add('visivel');
      });
    }, 450);
  };

  const marcarIndicadores = () => {
    indicadores.forEach((ind, i) => {
      const ativo = i === slideAtual;
      ind.classList.toggle('ativo', ativo);
      ind.setAttribute('aria-selected', String(ativo));
      const barra = $('.indicador__barra', ind);
      if (barra) barra.style.transform = ativo ? 'scaleX(1)' : 'scaleX(0)';
    });
  };

  /** Vai para o slide i (ou reinicia o tempo se já estiver nele) */
  const irParaSlide = (i) => {
    if (!slideValido(i)) return;
    inicioSlide = performance.now();
    if (pausadoEm !== null) pausadoEm = inicioSlide;
    if (i === slideAtual) { marcarIndicadores(); return; }

    const anterior = slides[slideAtual];
    const proximo = slides[i];
    carregarImagem(proximo);

    anterior.classList.remove('ativo');
    anterior.classList.add('saindo');
    setTimeout(() => {
      if (!anterior.classList.contains('ativo')) anterior.classList.remove('saindo');
    }, 1300);

    proximo.classList.remove('saindo');
    void proximo.offsetWidth; // reinicia o Ken Burns
    proximo.classList.add('ativo');

    slideAtual = i;
    marcarIndicadores();
    atualizarTextoHero(proximo);
  };

  /** Esconde um slide cuja imagem falhou (e a barrinha dele) */
  const marcarErroSlide = (i) => {
    const slide = slides[i];
    if (!slide || slide.classList.contains('erro')) return;
    slide.classList.add('erro');
    if (indicadores[i]) indicadores[i].classList.add('erro');
    if (i === slideAtual) {
      const outro = vizinho(i, 1);
      if (outro !== i) {
        slide.classList.remove('ativo');
        slides[outro].classList.add('ativo');
        carregarImagem(slides[outro]);
        slideAtual = outro;
        inicioSlide = performance.now();
        marcarIndicadores();
        atualizarTextoHero(slides[outro], true);
      }
    }
  };

  if (hero && slides.length) {
    // Barrinhas de vidro (uma por slide)
    if (containerIndicadores) {
      containerIndicadores.innerHTML = slides.map((s, i) => `
        <button class="indicador glass" type="button" role="tab" data-slide="${i}"
          aria-label="Slide ${i + 1}: ${escapar(s.dataset.titulo || '')}" aria-selected="${i === 0}">
          <span class="indicador__barra"></span>
        </button>
      `).join('');
      indicadores = $$('.indicador', containerIndicadores);
      indicadores.forEach((ind) => {
        ind.addEventListener('click', () => irParaSlide(Number(ind.dataset.slide)));
      });
    }

    // Erros de imagem: esconde o slide sem quebrar nada
    slides.forEach((slide, i) => {
      const img = imagemDoSlide(slide);
      if (!img) return;
      img.addEventListener('error', () => marcarErroSlide(i));
      if (img.complete && img.getAttribute('src') && img.naturalWidth === 0) marcarErroSlide(i);
    });

    // Primeira imagem: libera o preloader e depois pré-carrega as outras
    const primeira = imagemDoSlide(slides[0]);
    const preCarregarRestantes = () => slides.forEach((s) => carregarImagem(s));
    const aoCarregarPrimeira = () => {
      setTimeout(esconderPreloader, 300);
      setTimeout(preCarregarRestantes, 500);
    };

    if (primeira && primeira.complete && primeira.naturalWidth > 0) {
      aoCarregarPrimeira();
    } else if (primeira) {
      primeira.addEventListener('load', aoCarregarPrimeira, { once: true });
      primeira.addEventListener('error', () => { esconderPreloader(); preCarregarRestantes(); }, { once: true });
    }
    // Garantia: pré-carrega as outras mesmo se a primeira demorar
    setTimeout(preCarregarRestantes, 3000);

    atualizarTextoHero(slides[0], true);
    marcarIndicadores();

    // Setas
    const btnAnterior = $('#hero-anterior');
    const btnProximo = $('#hero-proximo');
    if (btnAnterior) btnAnterior.addEventListener('click', () => irParaSlide(vizinho(slideAtual, -1)));
    if (btnProximo) btnProximo.addEventListener('click', () => irParaSlide(vizinho(slideAtual, 1)));

    // Swipe no celular
    let toqueX = 0;
    let toqueY = 0;
    hero.addEventListener('touchstart', (e) => {
      if (!e.touches[0]) return;
      toqueX = e.touches[0].clientX;
      toqueY = e.touches[0].clientY;
    }, { passive: true });
    hero.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - toqueX;
      const dy = t.clientY - toqueY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        irParaSlide(vizinho(slideAtual, dx < 0 ? 1 : -1));
      }
    }, { passive: true });

    // Pausa quando a aba não está visível
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        pausadoEm = performance.now();
        hero.classList.add('pausado');
      } else {
        if (pausadoEm !== null) inicioSlide += performance.now() - pausadoEm;
        pausadoEm = null;
        hero.classList.remove('pausado');
      }
    });

    // Troca automática a cada 6s (o cliente também pode passar pelas setas ou deslizando o dedo).
    // Confere 4x por segundo (antes rodava a cada quadro, 60–144x por segundo, sem necessidade)
    if (!reduzMovimento) {
      setInterval(() => {
        if (pausadoEm === null && performance.now() - inicioSlide >= DURACAO_SLIDE) {
          const proximo = vizinho(slideAtual, 1);
          if (proximo !== slideAtual) irParaSlide(proximo);
          else inicioSlide = performance.now();
        }
      }, 250);
    }
  } else {
    esconderPreloader();
  }

  /* ─────────────────────────────────────────────
     13. HEADER: VIRA VIDRO AO ROLAR
     ───────────────────────────────────────────── */
  const header = $('#header');
  const verificarRolagem = () => {
    if (header) header.classList.toggle('rolado', window.scrollY > 50);
  };
  verificarRolagem();
  window.addEventListener('scroll', verificarRolagem, { passive: true });

  /* ─────────────────────────────────────────────
     14. PAINÉIS: MENU MOBILE, SACOLA, FAVORITOS E BUSCA
     ───────────────────────────────────────────── */
  const menuMobile = $('#menu-mobile');
  const btnMenu = $('#btn-menu');
  const painelSacola = $('#sacola');
  const painelFavoritos = $('#painel-favoritos');
  const busca = $('#busca');
  const buscaInput = $('#busca-input');
  const fundoPainel = $('#fundo-painel');
  let ultimoFoco = null;
  let filtroOcasiao = null;

  const definirAberto = (elemento, aberto, classe) => {
    if (!elemento) return;
    elemento.classList.toggle(classe, aberto);
    elemento.setAttribute('aria-hidden', String(!aberto));
    elemento.inert = !aberto;
  };

  let pdpAberto = false; // página do produto (seção 25)
  let listaAberta = false; // página da categoria (seção 26)

  // Com a página do produto ou da categoria aberta, o fundo continua travado
  const travarRolagem = (travar) => document.body.classList.toggle('travado', travar || pdpAberto || listaAberta);

  const algumPainelAberto = () =>
    [menuMobile, painelSacola, painelFavoritos].some((el) => el && el.classList.contains('aberto')) ||
    Boolean(busca && busca.classList.contains('aberta'));

  const fecharTudo = () => {
    definirAberto(menuMobile, false, 'aberto');
    definirAberto(painelSacola, false, 'aberto');
    definirAberto(painelFavoritos, false, 'aberto');
    definirAberto(busca, false, 'aberta');
    if (fundoPainel) fundoPainel.classList.remove('ativo');
    if (btnMenu) btnMenu.setAttribute('aria-expanded', 'false');
    travarRolagem(false);
    if (ultimoFoco && typeof ultimoFoco.focus === 'function') {
      ultimoFoco.focus({ preventScroll: true });
      ultimoFoco = null;
    }
  };

  const abrirPainel = (painel) => {
    if (!painel) return;
    ultimoFoco = document.activeElement;
    definirAberto(painel, true, 'aberto');
    if (fundoPainel) fundoPainel.classList.add('ativo');
    travarRolagem(true);
    const fechar = $('.js-fechar-painel', painel);
    if (fechar) setTimeout(() => fechar.focus({ preventScroll: true }), 120);
  };

  const abrirMenu = () => {
    ultimoFoco = document.activeElement;
    definirAberto(menuMobile, true, 'aberto');
    if (btnMenu) btnMenu.setAttribute('aria-expanded', 'true');
    travarRolagem(true);
    const fechar = $('#btn-fechar-menu');
    if (fechar) setTimeout(() => fechar.focus({ preventScroll: true }), 120);
  };

  /** Abre a busca com um termo ou filtrada por ocasião */
  const abrirBusca = (termo = '', ocasiao = null) => {
    ultimoFoco = document.activeElement;
    filtroOcasiao = ocasiao;
    definirAberto(busca, true, 'aberta');
    travarRolagem(true);
    if (buscaInput) {
      buscaInput.value = termo;
      filtrarBusca(termo);
      setTimeout(() => buscaInput.focus({ preventScroll: true }), 120);
    }
  };

  // Botões do header
  const btnSacola = $('#btn-sacola');
  if (btnSacola) btnSacola.addEventListener('click', () => abrirPainel(painelSacola));

  const btnFavoritos = $('#btn-favoritos');
  if (btnFavoritos) btnFavoritos.addEventListener('click', () => { renderizarFavoritos(); abrirPainel(painelFavoritos); });

  const btnBusca = $('#btn-busca');
  if (btnBusca) btnBusca.addEventListener('click', () => abrirBusca());

  // O botão de conta (#btn-conta) é controlado por js/conta.js

  if (btnMenu) btnMenu.addEventListener('click', abrirMenu);

  const btnFecharMenu = $('#btn-fechar-menu');
  if (btnFecharMenu) btnFecharMenu.addEventListener('click', fecharTudo);

  const btnFecharBusca = $('#btn-fechar-busca');
  if (btnFecharBusca) btnFecharBusca.addEventListener('click', fecharTudo);

  $$('.js-fechar-painel').forEach((btn) => btn.addEventListener('click', fecharTudo));
  if (fundoPainel) fundoPainel.addEventListener('click', fecharTudo);

  // Links do menu mobile fecham o painel (o botão "Categorias" só abre a lista dentro do menu)
  $$('.menu-mobile__link:not(.menu-mobile__abrir)').forEach((link) => {
    link.addEventListener('click', () => {
      ultimoFoco = null;
      fecharTudo();
    });
  });

  // ESC fecha sacola, busca e menu; sem painel aberto, fecha a página do produto
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (megaAberto) fecharMega(true);
    else if (pdpAberto && !algumPainelAberto()) fecharPdp();
    else if (listaAberta && !algumPainelAberto()) fecharLista();
    else fecharTudo();
  });

  // Fecha o menu mobile se a tela aumentar
  window.addEventListener('resize', () => {
    if (window.innerWidth > 1180 && menuMobile && menuMobile.classList.contains('aberto')) fecharTudo();
  });

  /* ─────────────────────────────────────────────
     15. BUSCA EM TEMPO REAL (inclui categorias e ocasiões)
     ───────────────────────────────────────────── */
  const buscaResultados = $('#busca-resultados');
  const buscaInfo = $('#busca-info');

  const textoBusca = (p) => normalizar(`${p.nome} ${p.cor} ${p.categoria} ${p.ocasioes.map(nomeOcasiao).join(' ')}`);

  // Busca por palavras: cada palavra digitada é procurada separadamente, em qualquer ordem,
  // sem acento, sem diferença de plural ("calças" acha "calça") e aceitando o começo da palavra ("invert").
  const PALAVRAS_VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'em', 'para', 'a', 'o']);
  const raiz = (palavra) => {
    if (palavra.length > 4 && palavra.endsWith('oes')) return `${palavra.slice(0, -3)}ao`;
    if (palavra.length > 3 && palavra.endsWith('s')) return palavra.slice(0, -1);
    return palavra;
  };
  const palavrasDe = (texto) => normalizar(texto).split(/[^a-z0-9]+/).filter(Boolean).map(raiz);
  const palavrasDoProduto = new Map();
  const palavrasProduto = (p) => {
    if (!palavrasDoProduto.has(p.id)) palavrasDoProduto.set(p.id, palavrasDe(textoBusca(p)));
    return palavrasDoProduto.get(p.id);
  };
  /** Quantas palavras da busca aparecem no produto */
  const acertos = (p, termos) => {
    const doProduto = palavrasProduto(p);
    return termos.filter((t) => doProduto.some((w) => w.startsWith(t))).length;
  };

  function filtrarBusca(termo) {
    if (!buscaResultados || !buscaInfo) return;
    const t = normalizar(termo || '');
    let lista;

    if (filtroOcasiao && !t) {
      lista = principais.filter((p) => p.ocasioes.includes(filtroOcasiao));
      buscaInfo.textContent = `${lista.length} peças para ${nomeOcasiao(filtroOcasiao)}`;
    } else if (t) {
      const termos = palavrasDe(t).filter((w) => !PALAVRAS_VAZIAS.has(w));
      const busca = termos.length ? termos : palavrasDe(t);
      // 1º: peças que têm TODAS as palavras
      lista = umPorModelo(produtos.filter((p) => acertos(p, busca) === busca.length));
      if (lista.length) {
        buscaInfo.textContent = `${lista.length} resultado${lista.length === 1 ? '' : 's'} para “${termo.trim()}”`;
      } else {
        // Se nada tiver todas, mostra as que têm mais palavras em comum
        const parecidos = produtos
          .map((p) => ({ p, n: acertos(p, busca) }))
          .filter((x) => x.n > 0)
          .sort((a, b) => b.n - a.n);
        lista = umPorModelo(parecidos.map((x) => x.p)).slice(0, 12);
        buscaInfo.textContent = lista.length ? `Resultados parecidos com “${termo.trim()}”` : '';
      }
    } else {
      lista = principais.slice(0, 8);
      buscaInfo.textContent = 'Sugestões para você';
    }

    if (!lista.length) {
      buscaResultados.innerHTML = `
        <div class="painel__vazio" style="grid-column:1/-1">
          <i data-lucide="search-x"></i>
          <p>Nada encontrado. Tente “terno”, “gravata” ou “casamento”.</p>
        </div>`;
      atualizarIcones();
      return;
    }

    buscaResultados.innerHTML = lista.map((p, i) => `
      <button type="button" class="resultado glass glass--interativo" data-ir-produto="${p.id}" style="--i:${i}">
        <img src="${miniatura(p.imagens[0])}" data-original="${escapar(p.imagens[0])}" onerror="if(this.src.indexOf('/mini/')>-1)this.src=this.dataset.original" alt="${escapar(p.alts[0])}" loading="lazy" width="64" height="76">
        <span>
          <span class="resultado__nome">${escapar(p.nome)}</span>
          <span class="resultado__meta">${escapar(p.categoria)}</span>
          <span class="resultado__preco">${brl(p.preco)}</span>
        </span>
      </button>
    `).join('');
  }

  if (buscaInput) {
    buscaInput.addEventListener('input', () => {
      if (buscaInput.value.trim()) filtroOcasiao = null;
      filtrarBusca(buscaInput.value);
    });
  }

  /** Abre a página do produto (busca e favoritos) */
  const irParaProduto = (id) => {
    ultimoFoco = null;
    fecharTudo();
    abrirPdp(id);
  };

  /* ─────────────────────────────────────────────
     16. SACOLA
     ───────────────────────────────────────────── */
  const contadorSacola = $('#contador-sacola');
  const contadorFav = $('#contador-fav');
  const contadorSacolaPdp = $('#contador-sacola-pdp');
  const contadorSacolaLista = $('#contador-sacola-lista');
  const sacolaLista = $('#sacola-lista');
  const sacolaSubtotal = $('#sacola-subtotal');
  const sacolaQtdTitulo = $('#sacola-qtd-titulo');
  const freteTexto = $('#frete-texto');
  const freteProgresso = $('#frete-progresso');

  /** Marca a hora da última mudança (sacola/favoritos) e avisa a sincronização com a conta */
  const CHAVE_LOJA_ATUALIZADO = 'aether_loja_atualizado';
  const marcarAlteracao = () => {
    armazenamento.gravar(CHAVE_LOJA_ATUALIZADO, Date.now());
    document.dispatchEvent(new CustomEvent('aether:loja-mudou'));
  };

  const salvarSacola = () => { armazenamento.gravar(CHAVE_SACOLA, sacola); marcarAlteracao(); };

  const totalItens = () => sacola.reduce((soma, item) => soma + item.qtd, 0);
  const subtotal = () => sacola.reduce((soma, item) => {
    const p = buscarProduto(item.id);
    return p ? soma + p.preco * item.qtd : soma;
  }, 0);

  const animarContador = (el) => {
    if (!el) return;
    el.classList.remove('pulo');
    void el.offsetWidth;
    el.classList.add('pulo');
  };

  [contadorSacola, contadorFav, contadorSacolaPdp, contadorSacolaLista].forEach((el) => {
    if (el) el.addEventListener('animationend', () => el.classList.remove('pulo'));
  });

  const renderizarSacola = () => {
    const qtd = totalItens();
    const total = subtotal();

    [contadorSacola, contadorSacolaPdp, contadorSacolaLista].forEach((el) => {
      if (!el) return;
      el.textContent = qtd;
      el.classList.toggle('visivel', qtd > 0);
    });
    if (btnSacola) btnSacola.setAttribute('aria-label', `Abrir carrinho (${qtd} ${qtd === 1 ? 'item' : 'itens'})`);
    if (sacolaQtdTitulo) sacolaQtdTitulo.textContent = `(${qtd})`;
    if (sacolaSubtotal) sacolaSubtotal.textContent = brl(total);

    // Barra de frete grátis (R$ 399)
    const falta = Math.max(0, FRETE_GRATIS - total);
    if (freteTexto) {
      freteTexto.innerHTML = falta > 0
        ? `Faltam <strong>${brl(falta)}</strong> para frete grátis`
        : '<strong>Você ganhou frete grátis!</strong>';
    }
    if (freteProgresso) freteProgresso.style.transform = `scaleX(${Math.min(1, total / FRETE_GRATIS)})`;

    if (!sacolaLista) return;

    if (!sacola.length) {
      sacolaLista.innerHTML = `
        <div class="painel__vazio">
          <i data-lucide="shopping-cart"></i>
          <p>Seu carrinho está vazio.</p>
        </div>`;
      atualizarIcones();
      return;
    }

    sacolaLista.innerHTML = sacola.map((item, indice) => {
      const p = buscarProduto(item.id);
      if (!p) return '';
      return `
        <div class="item">
          <img src="${miniatura(p.imagens[0])}" data-original="${escapar(p.imagens[0])}" onerror="if(this.src.indexOf('/mini/')>-1)this.src=this.dataset.original" alt="${escapar(p.alts[0])}" loading="lazy" width="76" height="92">
          <div>
            <p class="item__nome">${escapar(p.nome)}</p>
            <p class="item__meta">${item.tamanho === 'Único' ? 'Tamanho único' : `Tamanho: ${escapar(item.tamanho)}`}</p>
            <p class="item__preco">${brl(p.preco * item.qtd)}</p>
          </div>
          <div class="item__lado">
            <div class="qtd glass">
              <button type="button" data-qtd="-1" data-indice="${indice}" aria-label="Diminuir quantidade de ${escapar(p.nome)}"><i data-lucide="minus"></i></button>
              <span aria-live="polite">${item.qtd}</span>
              <button type="button" data-qtd="1" data-indice="${indice}" aria-label="Aumentar quantidade de ${escapar(p.nome)}"><i data-lucide="plus"></i></button>
            </div>
            <button type="button" class="item__remover" data-remover="${indice}" aria-label="Remover ${escapar(p.nome)} do carrinho">Remover</button>
          </div>
        </div>`;
    }).join('');
    atualizarIcones();
  };

  function adicionarSacola(id, tamanho, qtd = 1) {
    const p = buscarProduto(id);
    if (!p || !p.tamanhos.includes(tamanho)) return false;
    if (tamanhoEsgotado(p, tamanho)) {
      mostrarToast(`Tamanho ${tamanho} esgotado`, 'ruler');
      return false;
    }
    const n = Math.max(1, Math.floor(qtd));
    const existente = sacola.find((item) => item.id === p.id && item.tamanho === tamanho);
    if (existente) existente.qtd += n;
    else sacola.push({ id: p.id, tamanho, qtd: n });
    salvarSacola();
    renderizarSacola();
    animarContador(contadorSacola);
    animarContador(contadorSacolaPdp);
    mostrarToast(n > 1 ? `${n} peças adicionadas ao carrinho` : 'Produto adicionado ao carrinho', 'shopping-cart');
    return true;
  }

  const alterarQtd = (indice, delta) => {
    const item = sacola[indice];
    if (!item) return;
    item.qtd += delta;
    if (item.qtd <= 0) sacola.splice(indice, 1);
    salvarSacola();
    renderizarSacola();
  };

  const removerItem = (indice) => {
    if (!sacola[indice]) return;
    sacola.splice(indice, 1);
    salvarSacola();
    renderizarSacola();
    mostrarToast('Item removido do carrinho', 'trash-2');
  };

  // Continuar comprando: fecha o carrinho (e a página do produto).
  // Se o cliente veio de uma categoria, volta para ela; senão, abre o menu de categorias.
  const btnContinuar = $('#btn-continuar');
  if (btnContinuar) {
    btnContinuar.addEventListener('click', () => {
      ultimoFoco = null;
      fecharTudo();
      if (pdpAberto) fecharPdp();
      setTimeout(() => {
        if (!listaAberta) abrirMenuCategorias();
      }, 350);
    });
  }

  // Finalizar compra: guarda um resumo do carrinho e abre a página de pagamento
  const CHAVE_CHECKOUT = 'aether_checkout';
  const btnFinalizar = $('#btn-finalizar');
  // Para finalizar é preciso estar logado: sem login, abre "Entrar" e segue para o checkout depois
  const CHAVE_FINALIZAR_APOS_LOGIN = 'aether_finalizar_apos_login';
  const lembrarFinalizar = (sim) => {
    try { if (sim) sessionStorage.setItem(CHAVE_FINALIZAR_APOS_LOGIN, String(Date.now())); else sessionStorage.removeItem(CHAVE_FINALIZAR_APOS_LOGIN); } catch (e) { /* sem armazenamento */ }
  };
  const querFinalizar = () => {
    try { return Date.now() - Number(sessionStorage.getItem(CHAVE_FINALIZAR_APOS_LOGIN) || 0) < 30 * 60000; } catch (e) { return false; }
  };
  const loginObrigatorio = () => {
    const conta = window.AETHER_CONTA;
    return Boolean(conta && conta.cliente); // sem Supabase configurado (modo demonstração) não exige
  };
  const estaLogado = () => Boolean(window.AETHER_CONTA && window.AETHER_CONTA.sessao && window.AETHER_CONTA.sessao());

  function irParaCheckout() {
    if (!sacola.length) {
      mostrarToast('Seu carrinho está vazio', 'shopping-cart');
      return;
    }
    if (loginObrigatorio() && !estaLogado()) {
      lembrarFinalizar(true);
      mostrarToast('Entre na sua conta para finalizar a compra', 'user');
      window.AETHER_CONTA.abrir('entrar');
      esperarLoginParaFinalizar();
      return;
    }
    lembrarFinalizar(false);
    const itens = sacola.map((item) => {
      const p = buscarProduto(item.id);
      return p ? {
        id: p.id, nome: p.modelo, cor: p.cor, tamanho: item.tamanho, qtd: item.qtd,
        preco: p.preco, img: miniatura(p.imagens[0]), imgOriginal: p.imagens[0], categoria: p.categoria
      } : null;
    }).filter(Boolean);
    armazenamento.gravar(CHAVE_CHECKOUT, { itens, criadoEm: Date.now() });
    window.location.href = 'checkout.html';
  }

  // Depois de entrar (e de completar o cadastro, se for o caso), segue sozinho para o checkout
  let timerLogin = null;
  function esperarLoginParaFinalizar() {
    clearInterval(timerLogin);
    const inicio = Date.now();
    timerLogin = setInterval(() => {
      if (!querFinalizar() || Date.now() - inicio > 30 * 60000) { clearInterval(timerLogin); return; }
      const conta = window.AETHER_CONTA;
      const modal = document.getElementById('conta');
      const janelaFechada = !modal || modal.hidden;
      const perfil = conta && conta.perfil ? conta.perfil() : null;
      if (estaLogado() && perfil && perfil.termos_versao && janelaFechada) {
        clearInterval(timerLogin);
        irParaCheckout();
      } else if (!estaLogado() && janelaFechada) {
        // Fechou o login sem entrar: desiste de seguir para o checkout
        clearInterval(timerLogin);
        lembrarFinalizar(false);
      }
    }, 500);
  }

  if (btnFinalizar) btnFinalizar.addEventListener('click', irParaCheckout);

  // Entrar com o Google recarrega a página: se a pessoa estava indo finalizar, continua esperando
  if (querFinalizar() && location.hash !== '#finalizar') setTimeout(esperarLoginParaFinalizar, 600);

  // Vindo do checkout sem login (index.html#finalizar): abre "Entrar" e segue depois
  if (location.hash === '#finalizar') {
    history.replaceState(history.state, '', location.pathname + location.search);
    setTimeout(() => {
      if (!loginObrigatorio()) return;
      if (estaLogado()) { irParaCheckout(); return; }
      lembrarFinalizar(true);
      window.AETHER_CONTA.abrir('entrar');
      esperarLoginParaFinalizar();
    }, 900);
  }

  /* ─────────────────────────────────────────────
     17. FAVORITOS
     ───────────────────────────────────────────── */
  const favoritosLista = $('#favoritos-lista');

  const salvarFavoritos = () => { armazenamento.gravar(CHAVE_FAVORITOS, Array.from(favoritos)); marcarAlteracao(); };

  const atualizarContadorFav = () => {
    if (!contadorFav) return;
    contadorFav.textContent = favoritos.size;
    contadorFav.classList.toggle('visivel', favoritos.size > 0);
  };

  function renderizarFavoritos() {
    if (!favoritosLista) return;
    if (!favoritos.size) {
      favoritosLista.innerHTML = `
        <div class="painel__vazio">
          <i data-lucide="heart"></i>
          <p>Você ainda não favoritou nenhuma peça.</p>
        </div>`;
      atualizarIcones();
      return;
    }
    favoritosLista.innerHTML = Array.from(favoritos).map((id) => {
      const p = buscarProduto(id);
      if (!p) return '';
      return `
        <div class="item">
          <img src="${miniatura(p.imagens[0])}" data-original="${escapar(p.imagens[0])}" onerror="if(this.src.indexOf('/mini/')>-1)this.src=this.dataset.original" alt="${escapar(p.alts[0])}" loading="lazy" width="76" height="92">
          <div>
            <p class="item__nome">${escapar(p.nome)}</p>
            <p class="item__meta">${escapar(p.categoria)}</p>
            <p class="item__preco">${brl(p.preco)}</p>
          </div>
          <div class="item__lado">
            <button type="button" class="icone-btn glass glass--interativo" data-ir-produto="${p.id}" aria-label="Ver ${escapar(p.nome)}"><i data-lucide="arrow-up-right"></i></button>
            <button type="button" class="item__remover" data-fav="${p.id}" aria-label="Remover ${escapar(p.nome)} dos favoritos">Remover</button>
          </div>
        </div>`;
    }).join('');
    atualizarIcones();
  }

  const alternarFavorito = (id) => {
    const p = buscarProduto(id);
    if (!p) return;
    const agora = !favoritos.has(p.id);
    if (agora) favoritos.add(p.id);
    else favoritos.delete(p.id);
    salvarFavoritos();
    atualizarContadorFav();
    animarContador(contadorFav);

    $$(`.fav[data-fav="${p.id}"], .pdp__fav[data-fav="${p.id}"]`).forEach((btn) => {
      btn.classList.toggle('ativo', agora);
      btn.setAttribute('aria-pressed', String(agora));
      btn.setAttribute('aria-label', `${agora ? 'Remover dos' : 'Adicionar aos'} favoritos: ${p.nome}`);
    });

    if (painelFavoritos && painelFavoritos.classList.contains('aberto')) renderizarFavoritos();
    mostrarToast(agora ? 'Adicionado aos favoritos' : 'Removido dos favoritos', 'heart');
  };

  /* ─────────────────────────────────────────────
     17b. CONTA: mesma sacola e mesmos favoritos em todos os aparelhos
     (a sincronização com o Supabase fica em js/sincronizar.js)
     ───────────────────────────────────────────── */
  const limparSacola = (lista) => (Array.isArray(lista) ? lista : []).filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const p = buscarProduto(item.id);
    return p && Number(item.qtd) > 0 && p.tamanhos.includes(String(item.tamanho));
  }).map((item) => ({ id: Number(item.id), tamanho: String(item.tamanho), qtd: Math.min(99, Math.floor(Number(item.qtd))) }));
  const limparFavoritos = (lista) => (Array.isArray(lista) ? lista : []).filter((id) => buscarProduto(id)).map(Number);

  window.AETHER_LOJA = {
    /** Estado atual deste aparelho */
    obter: () => ({
      sacola: sacola.map((i) => ({ ...i })),
      favoritos: Array.from(favoritos),
      atualizado: Number(armazenamento.ler(CHAVE_LOJA_ATUALIZADO, 0)) || 0
    }),
    /** Troca a sacola e os favoritos pelos da conta (sem marcar como mudança local) */
    aplicar(estado) {
      sacola = limparSacola(estado.sacola);
      favoritos = new Set(limparFavoritos(estado.favoritos));
      armazenamento.gravar(CHAVE_SACOLA, sacola);
      armazenamento.gravar(CHAVE_FAVORITOS, Array.from(favoritos));
      armazenamento.gravar(CHAVE_LOJA_ATUALIZADO, Number(estado.atualizado) || 0);
      renderizarSacola();
      atualizarContadorFav();
      $$('.fav[data-fav], .pdp__fav[data-fav]').forEach((btn) => {
        const p = buscarProduto(btn.dataset.fav);
        if (!p) return;
        const ativo = favoritos.has(p.id);
        btn.classList.toggle('ativo', ativo);
        btn.setAttribute('aria-pressed', String(ativo));
        btn.setAttribute('aria-label', `${ativo ? 'Remover dos' : 'Adicionar aos'} favoritos: ${p.nome}`);
      });
      if (painelFavoritos && painelFavoritos.classList.contains('aberto')) renderizarFavoritos();
    },
    limparSacola,
    limparFavoritos,
    /** Recebe o estoque do Supabase: [{ produto_id, tamanho, quantidade }] */
    definirEstoque(lista) {
      estoqueMapa.clear();
      (Array.isArray(lista) ? lista : []).forEach((l) => {
        if (l && Number(l.produto_id) > 0 && l.tamanho != null) estoqueMapa.set(`${Number(l.produto_id)}|${String(l.tamanho)}`, Number(l.quantidade) || 0);
      });
    }
  };
  document.dispatchEvent(new CustomEvent('aether:loja-pronta'));

  /* ─────────────────────────────────────────────
     18. CLIQUES (DELEGAÇÃO DE EVENTOS)
     ───────────────────────────────────────────── */
  document.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;

    // Seleção de tamanho
    const tam = alvo.closest('.tam');
    if (tam) {
      const grupo = tam.closest('.tamanhos');
      if (grupo) {
        $$('.tam', grupo).forEach((b) => {
          b.classList.toggle('ativo', b === tam);
          b.setAttribute('aria-pressed', String(b === tam));
        });
      }
      return;
    }

    // "Comprar" no card: tamanho único vai direto para a sacola; senão abre a peça para escolher o tamanho
    const add = alvo.closest('.js-add');
    if (add) {
      const p = buscarProduto(add.dataset.id);
      if (!p) return;
      if (ehTamanhoUnico(p)) {
        adicionarSacola(p.id, p.tamanhos[0]);
        return;
      }
      abrirPdp(p.id);
      return;
    }

    // Carrinho rápido (Nova Coleção): igual ao "Comprar" — tamanho único vai direto, senão abre a peça
    const addRapido = alvo.closest('.js-add-rapido');
    if (addRapido) {
      const p = buscarProduto(addRapido.dataset.id);
      if (!p) return;
      if (ehTamanhoUnico(p)) adicionarSacola(p.id, p.tamanhos[0]);
      else abrirPdp(p.id);
      return;
    }

    // Favoritar
    const fav = alvo.closest('[data-fav]');
    if (fav) {
      alternarFavorito(fav.dataset.fav);
      return;
    }

    // Quantidade na sacola
    const qtd = alvo.closest('[data-qtd]');
    if (qtd) {
      alterarQtd(Number(qtd.dataset.indice), Number(qtd.dataset.qtd));
      return;
    }

    // Remover da sacola
    const remover = alvo.closest('[data-remover]');
    if (remover) {
      removerItem(Number(remover.dataset.remover));
      return;
    }

    // Ir até o produto (busca e favoritos)
    const ir = alvo.closest('[data-ir-produto]');
    if (ir) {
      irParaProduto(ir.dataset.irProduto);
      return;
    }

    // Clique no card (ou na Nova Coleção) abre a página do produto
    const cardProduto = alvo.closest('[data-produto]');
    if (cardProduto && !alvo.closest('button, a, input, .tamanhos')) {
      abrirPdp(cardProduto.dataset.produto);
      return;
    }

    // Categoria leva à Coleção completa já filtrada
    const cat = alvo.closest('[data-categoria]');
    if (cat) {
      e.preventDefault();
      abrirLista(cat.dataset.categoria);
      return;
    }

    // Ocasião abre a busca filtrada pela ocasião
    const oc = alvo.closest('[data-ocasiao]');
    if (oc) {
      e.preventDefault();
      abrirBusca('', oc.dataset.ocasiao);
    }
  });

  /* ─────────────────────────────────────────────
     19. CARROSSEL: SETAS E ARRASTAR COM O MOUSE
     ───────────────────────────────────────────── */
  const setaEsq = $('#seta-esq');
  const setaDir = $('#seta-dir');

  if (carrosselPromos) {
    const passo = () => {
      const card = $('.produto', carrosselPromos);
      const gap = parseFloat(getComputedStyle(carrosselPromos).columnGap) || 20;
      return card ? card.getBoundingClientRect().width + gap : 300;
    };

    const atualizarSetas = () => {
      const max = carrosselPromos.scrollWidth - carrosselPromos.clientWidth - 2;
      if (setaEsq) setaEsq.disabled = carrosselPromos.scrollLeft <= 2;
      if (setaDir) setaDir.disabled = carrosselPromos.scrollLeft >= max;
    };

    if (setaEsq) setaEsq.addEventListener('click', () => carrosselPromos.scrollBy({ left: -passo(), behavior: 'smooth' }));
    if (setaDir) setaDir.addEventListener('click', () => carrosselPromos.scrollBy({ left: passo(), behavior: 'smooth' }));

    carrosselPromos.addEventListener('scroll', atualizarSetas, { passive: true });
    window.addEventListener('resize', atualizarSetas);
    atualizarSetas();

    // Teclado: setas esquerda/direita
    carrosselPromos.addEventListener('keydown', (e) => {
      if (e.target !== carrosselPromos) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); carrosselPromos.scrollBy({ left: passo(), behavior: 'smooth' }); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); carrosselPromos.scrollBy({ left: -passo(), behavior: 'smooth' }); }
    });

    // Arrastar com o mouse (no toque, o scroll nativo já resolve)
    let pressionado = false;
    let arrastou = false;
    let inicioX = 0;
    let inicioScroll = 0;

    carrosselPromos.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      pressionado = true;
      arrastou = false;
      inicioX = e.clientX;
      inicioScroll = carrosselPromos.scrollLeft;
    });

    window.addEventListener('pointermove', (e) => {
      if (!pressionado) return;
      const delta = e.clientX - inicioX;
      if (!arrastou && Math.abs(delta) > 6) {
        arrastou = true;
        carrosselPromos.classList.add('arrastando');
      }
      if (arrastou) carrosselPromos.scrollLeft = inicioScroll - delta;
    });

    const soltar = () => {
      if (!pressionado) return;
      pressionado = false;
      if (arrastou) {
        // Restaura o scroll-snap: o navegador encaixa no card mais próximo
        carrosselPromos.classList.remove('arrastando');
        // Libera cliques depois que o "click" do arraste for descartado
        setTimeout(() => { arrastou = false; }, 0);
      }
    };

    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);

    // Evita clique acidental após arrastar
    carrosselPromos.addEventListener('click', (e) => {
      if (arrastou) {
        e.preventDefault();
        e.stopPropagation();
        arrastou = false;
      }
    }, true);
  }

  /* ─────────────────────────────────────────────
     20. (sem cronômetro de oferta)
     ───────────────────────────────────────────── */
  // Removido: cronômetro de "oferta acaba em" (urgência falsa é prática enganosa — CDC, art. 37).

  /* ─────────────────────────────────────────────
     21. ANIMAÇÃO DE ENTRADA AO ROLAR (REVEAL)
     Funciona descendo e subindo a página.
     ───────────────────────────────────────────── */
  const elementosReveal = $$('.reveal');

  if ('IntersectionObserver' in window && !reduzMovimento) {
    observadorReveal = new IntersectionObserver((entradas) => {
      entradas.forEach((entrada) => {
        entrada.target.classList.toggle('visivel', entrada.isIntersecting);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    elementosReveal.forEach((el) => observadorReveal.observe(el));
  } else {
    elementosReveal.forEach((el) => el.classList.add('visivel'));
  }

  /* ─────────────────────────────────────────────
     22. TILT 3D NOS CARDS DE CATEGORIA (SÓ DESKTOP)
     ───────────────────────────────────────────── */
  const TILT_MAX = 6;
  const tiltAtivo = () => ponteiroFino.matches && window.innerWidth >= 1024 && !reduzMovimento;

  $$('.categoria').forEach((cat) => {
    const card = $('.categoria__card', cat);
    if (!card) return;

    cat.addEventListener('mousemove', (e) => {
      if (!tiltAtivo()) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${(-y * TILT_MAX * 2).toFixed(2)}deg) rotateY(${(x * TILT_MAX * 2).toFixed(2)}deg)`;
    });

    cat.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });

  /* ─────────────────────────────────────────────
     23. NEWSLETTER (VALIDAÇÃO SEM ENVIO)
     ───────────────────────────────────────────── */
  const formNews = $('#form-newsletter');
  const emailNews = $('#email-newsletter');
  const msgNews = $('#msg-newsletter');

  if (formNews && emailNews && msgNews) {
    const campo = emailNews.closest('.campo');
    const regexEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    emailNews.addEventListener('input', () => {
      if (campo) campo.classList.remove('erro');
      msgNews.textContent = '';
    });

    formNews.addEventListener('submit', (e) => {
      e.preventDefault();
      const valor = emailNews.value.trim();

      if (!valor) {
        msgNews.textContent = 'Digite seu e-mail para receber o desconto.';
        if (campo) campo.classList.add('erro');
        emailNews.focus();
        return;
      }
      if (!regexEmail.test(valor)) {
        msgNews.textContent = 'Esse e-mail não parece válido. Confira e tente de novo.';
        if (campo) campo.classList.add('erro');
        emailNews.focus();
        return;
      }

      formNews.innerHTML = `
        <div class="newsletter__sucesso glass" role="status">
          <i data-lucide="sparkles"></i>
          <div>
            <p>Bem-vindo ao Clube ÆTHER. Seu cupom:</p>
            <strong>ALFAIATARIA10</strong>
          </div>
        </div>`;
      atualizarIcones();
      mostrarToast('Inscrição confirmada. Bem-vindo à ÆTHER!', 'mail-check');
    });
  }

  /* ─────────────────────────────────────────────
     25. PÁGINA DO PRODUTO
     Abre ao clicar em qualquer produto: galeria com vários
     enquadramentos, cores (quadradinhos), tamanhos, quantidade e compra.
     O endereço vira #produto-ID, então o "voltar" do navegador fecha a página.
     ───────────────────────────────────────────── */
  const pdp = $('#pdp');
  const pdpConteudo = $('#pdp-conteudo');
  const pdpBarra = $('#pdp-barra');
  const fundoDoSite = [$('#header'), $('#conteudo'), $('.footer'), $('.whatsapp')].filter(Boolean);
  const tituloOriginal = document.title;

  let pdpBase = null;       // produto que abriu a página
  let pdpAtual = null;      // cor (variante) exibida no momento
  let pdpVariantes = [];
  let pdpVista = 0;
  let pdpTamanho = null;
  let pdpQtd = 1;
  let pdpEmpurrado = false; // a página entrou no histórico com pushState?
  let focoAntesPdp = null;
  let observadorBarra = null;

  /** Enquadramentos da galeria (recortes da foto feitos pelo CDN de imagens) */
  const RECORTES = [
    { nome: 'Look completo', recorte: '' },
    { nome: 'Caimento', recorte: '&crop=focalpoint&fp-x=0.5&fp-y=0.42&fp-z=1.35' },
    { nome: 'Detalhe superior', recorte: '&crop=focalpoint&fp-x=0.5&fp-y=0.28&fp-z=1.9' },
    { nome: 'Acabamento', recorte: '&crop=focalpoint&fp-x=0.46&fp-y=0.5&fp-z=2.6' },
    { nome: 'Detalhe inferior', recorte: '&crop=focalpoint&fp-x=0.5&fp-y=0.74&fp-z=1.9' }
  ];

  /** Vistas da galeria: as fotos do produto (se tiver várias) ou recortes da foto única */
  let VISTAS = RECORTES;
  const vistasDe = (p) => p.imagens.length > 1
    ? p.imagens.map((src, i) => ({ nome: `Foto ${i + 1}`, recorte: '', src }))
    : RECORTES.map((v) => ({ ...v, src: p.imagens[0] }));

  /** pushState/replaceState podem falhar em alguns contextos (ex.: arquivo aberto como snapshot) */
  const historicoSeguro = (metodo, estado, url) => {
    try {
      history[metodo](estado, '', url);
      return true;
    } catch (erro) {
      return false;
    }
  };

  const fotoVista = (id, largura, vista) => ehLocal(id) ? id :
    `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${largura}&h=${Math.round(largura * 1.25)}&q=80${vista.recorte}`;

  /** Cores disponíveis: as outras cores do mesmo modelo */
  const variantesDe = (p) => {
    const porCor = new Map();
    coresDoModelo(p).forEach((o) => {
      const chave = normalizar(o.cor);
      if (!porCor.has(chave)) porCor.set(chave, o);
    });
    porCor.set(normalizar(p.cor), p); // a cor do produto aberto aponta para ele mesmo
    return Array.from(porCor.values());
  };

  const complementos = {
    'Ternos': ['Camisas Sociais', 'Gravatas', 'Sapatos Sociais', 'Lenços de Bolso'],
    'Blazers': ['Camisas Sociais', 'Calças Sociais', 'Lenços de Bolso', 'Sapatos Sociais'],
    'Camisas Sociais': ['Ternos', 'Gravatas', 'Cintos', 'Calças Sociais'],
    'Calças Sociais': ['Camisas Sociais', 'Cintos', 'Blazers', 'Sapatos Sociais'],
    'Sapatos Sociais': ['Ternos', 'Cintos', 'Calças Sociais', 'Camisas Sociais'],
    'Gravatas': ['Camisas Sociais', 'Ternos', 'Lenços de Bolso', 'Blazers'],
    'Cintos': ['Calças Sociais', 'Sapatos Sociais', 'Camisas Sociais', 'Mocassins'],
    'Lenços de Bolso': ['Blazers', 'Ternos', 'Gravatas', 'Camisas Sociais'],
    'Sobretudos': ['Ternos', 'Sapatos Sociais', 'Camisas Sociais', 'Tricôs'],
    'Cabans': ['Tricôs', 'Jeans', 'Botas', 'Camisetas'],
    'Jaquetas': ['Camisetas', 'Jeans', 'Tênis', 'Cintos'],
    'Tricôs': ['Calças Sociais', 'Cabans', 'Mocassins', 'Cintos'],
    'Moletons': ['Jeans', 'Camisetas', 'Tênis', 'Jaquetas'],
    'Polos': ['Bermudas', 'Jeans', 'Mocassins', 'Cintos'],
    'Camisetas': ['Jeans', 'Bermudas', 'Tênis', 'Jaquetas'],
    'Jeans': ['Camisetas', 'Polos', 'Tênis', 'Cintos'],
    'Bermudas': ['Polos', 'Camisetas', 'Sandálias', 'Tênis'],
    'Shorts': ['Camisetas', 'Polos', 'Sandálias', 'Tênis'],
    'Mocassins': ['Calças Sociais', 'Polos', 'Cintos', 'Tricôs'],
    'Botas': ['Jeans', 'Cabans', 'Tricôs', 'Cintos'],
    'Tênis': ['Jeans', 'Camisetas', 'Moletons', 'Bermudas'],
    'Sandálias': ['Bermudas', 'Shorts', 'Polos', 'Camisetas']
  };

  const completeOLook = (p) => (complementos[p.categoria] || [])
    .map((cat, i) => {
      const lista = produtos.filter((o) => o.categoria === cat);
      return lista.length ? lista[(p.id + i * 5) % lista.length] : null;
    })
    .filter(Boolean);

  /*
   * Descrição e cuidados por categoria.
   * IMPORTANTE (Código de Defesa do Consumidor, art. 31): a composição de cada peça
   * precisa ser a real, igual à etiqueta. Aqui não afirmamos tecido, porcentagem ou
   * acabamento que não foi conferido. Quando tiver a ficha técnica real, troque o
   * primeiro item de "comp" pela composição verdadeira.
   */
  const COMPOSICAO_ETIQUETA = 'Composição: informada na etiqueta da peça (fale conosco se quiser saber antes da compra)';
  const detalhesCategoria = {
    'Ternos': {
      desc: 'Terno de alfaiataria com paletó e calça, corte ajustado ao corpo e caimento limpo. Combina com camisa social e gravata para eventos e trabalho.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Guarde em cabide largo, com capa', 'Vaporize para tirar vincos']
    },
    'Blazers': {
      desc: 'Blazer de alfaiataria que vai da reunião ao jantar. Usa com calça social, jeans ou por cima de uma camisa.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Guarde em cabide largo', 'Vaporize para tirar vincos']
    },
    'Camisas Sociais': {
      desc: 'Camisa social de colarinho estruturado, que fica bem com ou sem gravata.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Passe ainda levemente úmida']
    },
    'Calças Sociais': {
      desc: 'Calça social de corte reto e afunilado. A peça que segura qualquer look de alfaiataria.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Guarde dobrada no vinco ou pendurada']
    },
    'Sapatos Sociais': {
      desc: 'Sapato social para acompanhar o terno do dia a dia ou de eventos.',
      comp: [COMPOSICAO_ETIQUETA, 'Limpe com pano seco', 'Guarde em local arejado, de preferência com forma']
    },
    'Gravatas': {
      desc: 'Gravata de largura moderna, combina com lapelas finas e médias.',
      comp: [COMPOSICAO_ETIQUETA, 'Guarde enrolada', 'Não passe a ferro diretamente']
    },
    'Cintos': {
      desc: 'Cinto social com fivela de metal, para usar com calça social ou jeans.',
      comp: [COMPOSICAO_ETIQUETA, 'Limpe com pano seco']
    },
    'Lenços de Bolso': {
      desc: 'O detalhe que dá personalidade ao blazer. Tamanho certo para as dobras mais usadas.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta']
    },
    'Sobretudos': {
      desc: 'Sobretudo longo, feito para vestir por cima do terno nos dias frios.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Guarde em cabide largo, com capa']
    },
    'Cabans': {
      desc: 'Caban de corte curto, para usar por cima do tricô ou da camisa.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Guarde em cabide largo']
    },
    'Jaquetas': {
      desc: 'Jaqueta leve, que vai do fim de semana ao escritório casual.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta']
    },
    'Tricôs': {
      desc: 'Peça de tricô elegante sozinha ou por baixo do caban.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Seque na horizontal para não deformar']
    },
    'Moletons': {
      desc: 'Moletom de caimento reto. O casual com cara de alfaiataria.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Lave do avesso']
    },
    'Polos': {
      desc: 'Camisa polo de caimento limpo, para os dias mais leves.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Lave do avesso']
    },
    'Camisetas': {
      desc: 'Camiseta básica de caimento limpo, que combina com quase tudo.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Lave do avesso']
    },
    'Jeans': {
      desc: 'Calça jeans de modelagem ajustada, para usar com camisa, polo ou blazer.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta', 'Lave do avesso']
    },
    'Bermudas': {
      desc: 'Bermuda leve para os dias quentes, com acabamento de alfaiataria.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta']
    },
    'Shorts': {
      desc: 'Short mais curto que a bermuda, para os dias quentes.',
      comp: [COMPOSICAO_ETIQUETA, 'Siga as instruções de lavagem da etiqueta']
    },
    'Mocassins': {
      desc: 'Mocassim que vai bem com calça social ou jeans.',
      comp: [COMPOSICAO_ETIQUETA, 'Limpe com pano seco', 'Guarde em local arejado']
    },
    'Botas': {
      desc: 'Bota de cano curto, fácil de calçar e de combinar.',
      comp: [COMPOSICAO_ETIQUETA, 'Limpe com pano seco', 'Guarde em local arejado']
    },
    'Tênis': {
      desc: 'Tênis minimalista, combina com quase tudo.',
      comp: [COMPOSICAO_ETIQUETA, 'Limpe com pano úmido']
    },
    'Sandálias': {
      desc: 'Sandália para os dias quentes sem perder a elegância.',
      comp: [COMPOSICAO_ETIQUETA, 'Limpe com pano seco']
    }
  };

  /** Tabela do guia de medidas, conforme o tipo de peça */
  const htmlGuia = (p) => {
    if (ehTamanhoUnico(p)) return '';
    let cabecalho;
    let linhas;
    if (p.tamanhos === TAMANHOS_CALCA) {
      cabecalho = ['Tamanho', 'Cintura', 'Quadril'];
      linhas = p.tamanhos.map((t, i) => [t, `${74 + i * 4} cm`, `${92 + i * 4} cm`]);
    } else if (p.tamanhos === TAMANHOS_SAPATO) {
      cabecalho = ['Número', 'Comprimento do pé'];
      linhas = p.tamanhos.map((t) => [t, `${(26.5 + (Number(t) - 40) * 0.67).toFixed(1).replace('.', ',')} cm`]);
    } else if (p.categoria === 'Cintos') {
      cabecalho = ['Tamanho', 'Cintura'];
      linhas = p.tamanhos.map((t, i) => [t, `${82 + i * 6}–${86 + i * 6} cm`]);
    } else {
      const base = [[96, 82], [100, 86], [104, 90], [110, 96], [116, 102], [122, 108]];
      cabecalho = ['Tamanho', 'Tórax', 'Cintura'];
      linhas = p.tamanhos.map((t, i) => [t, `${base[i][0]}–${base[i][0] + 4} cm`, `${base[i][1]}–${base[i][1] + 4} cm`]);
    }
    return `
      <div class="pdp__guia-tabela" id="pdp-guia" hidden>
        <table>
          <thead><tr>${cabecalho.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead>
          <tbody>${linhas.map((l) => `<tr>${l.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${escapar(c)}</th>`)).join('')}</tr>`).join('')}</tbody>
        </table>
        <p>Medidas do corpo, em centímetros. Tabela de referência: as medidas podem variar conforme o modelo. Na dúvida, fale conosco antes de comprar.</p>
      </div>`;
  };

  const htmlPdp = (p) => {
    const pct = desconto(p);
    const ehFav = favoritos.has(p.id);
    const unico = ehTamanhoUnico(p);
    const det = detalhesCategoria[p.categoria] || detalhesCategoria['Ternos'];

    VISTAS = vistasDe(p);
    if (pdpVista >= VISTAS.length) pdpVista = 0;

    const slides = VISTAS.map((v, i) => `
      <div class="pdp__slide" role="group" aria-roledescription="imagem" aria-label="${i + 1} de ${VISTAS.length}: ${v.nome}">
        <img src="${fotoVista(v.src, 1100, v)}" alt="${escapar(p.alts[0])} (${v.nome.toLowerCase()})" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} draggable="false" width="1100" height="1375">
      </div>`).join('');

    const miniaturas = VISTAS.map((v, i) => `
      <button type="button" class="pdp__mini ${i === pdpVista ? 'ativo' : ''}" data-ir-vista="${i}" aria-label="Ver ${v.nome.toLowerCase()}" aria-current="${i === pdpVista}">
        <img src="${fotoVista(v.src, 200, v)}" alt="" draggable="false" width="200" height="250">
      </button>`).join('');

    const cores = pdpVariantes.map((v) => `
      <button type="button" class="cor ${v.id === p.id ? 'ativo' : ''}" data-variante="${v.id}" role="radio"
        aria-checked="${v.id === p.id}" aria-label="Cor ${escapar(v.cor)}" data-nome="${escapar(v.cor)}" style="--c:${v.corHex}">
        <span></span>
      </button>`).join('');

    const tamanhos = unico
      ? `<span class="tam-unico"><i data-lucide="check"></i> Tamanho único</span>`
      : p.tamanhos.map((t) => {
          const esgotado = tamanhoEsgotado(p, t);
          const ativo = !esgotado && t === pdpTamanho;
          return `<button type="button" class="tam ${ativo ? 'ativo' : ''}" data-tam="${escapar(t)}" aria-pressed="${ativo}"${esgotado ? ' disabled title="Esgotado"' : ''} aria-label="Tamanho ${escapar(t)}${esgotado ? ' (esgotado)' : ''}">${escapar(t)}</button>`;
        }).join('');

    const look = completeOLook(pdpBase || p);

    return `
      <div class="pdp__grid">
        <div class="pdp__galeria">
          <div class="pdp__miniaturas" role="group" aria-label="Imagens do produto">${miniaturas}</div>
          <div class="pdp__palco" id="pdp-palco">
            ${pct > 0 ? `<span class="selo glass">-${pct}%</span>` : ''}
            ${p.grupos.includes('lancamento') ? '<span class="selo selo--novo glass">Novo</span>' : ''}
            <div class="pdp__trilho" id="pdp-trilho" tabindex="0" aria-label="Galeria de imagens. Use as setas do teclado para navegar.">${slides}</div>
            <button type="button" class="pdp__seta pdp__seta--esq icone-btn glass glass--interativo" data-passo="-1" aria-label="Imagem anterior"><i data-lucide="chevron-left"></i></button>
            <button type="button" class="pdp__seta pdp__seta--dir icone-btn glass glass--interativo" data-passo="1" aria-label="Próxima imagem"><i data-lucide="chevron-right"></i></button>
            <span class="pdp__legenda glass" id="pdp-legenda" aria-live="polite">${VISTAS[pdpVista].nome} <em>${pdpVista + 1}/${VISTAS.length}</em></span>
            <div class="pdp__pontos" aria-hidden="true">${VISTAS.map((v, i) => `<span class="${i === pdpVista ? 'ativo' : ''}"></span>`).join('')}</div>
          </div>
        </div>

        <div class="pdp__info">
          <nav class="pdp__trilha" aria-label="Você está em">
            <button type="button" data-pdp-fechar>Início</button>
            <i data-lucide="chevron-right"></i>
            <button type="button" data-pdp-categoria="${escapar(p.categoria)}">${escapar(p.categoria)}</button>
          </nav>

          <h1 class="pdp__nome" id="pdp-titulo">${escapar(p.nome)}</h1>
          <p class="pdp__ref">Ref. AE-${String(p.id).padStart(4, '0')}</p>

          <div class="pdp__precos">
            ${p.precoAntigo ? `<s aria-label="Preço anterior">${brl(p.precoAntigo)}</s>` : ''}
            <strong>${brl(p.preco)}</strong>
            ${pct > 0 ? `<span class="pdp__off">-${pct}%</span>` : ''}
          </div>
          <p class="parcelas">${textoParcelas(p.preco)}</p>
          <p class="pdp__pix"><i data-lucide="zap"></i> <strong>${brl(p.preco * 0.9)}</strong> no Pix <span>(10% OFF)</span></p>

          <div class="pdp__bloco">
            <div class="pdp__rotulo">
              <span>Cor</span><strong aria-live="polite">${escapar(p.cor)}</strong>
              <em>${pdpVariantes.length} ${pdpVariantes.length === 1 ? 'opção' : 'opções'}</em>
            </div>
            <div class="pdp__cores" role="radiogroup" aria-label="Escolha a cor">${cores}</div>
          </div>

          <div class="pdp__bloco">
            <div class="pdp__rotulo">
              <span>Tamanho</span><strong id="pdp-tam-nome" aria-live="polite">${unico ? 'Único' : escapar(pdpTamanho || 'Selecione')}</strong>
              ${unico ? '' : '<button type="button" class="pdp__guia" data-pdp-guia aria-expanded="false" aria-controls="pdp-guia"><i data-lucide="ruler"></i> Guia de medidas</button>'}
            </div>
            <div class="tamanhos pdp__tamanhos" role="group" aria-label="Escolha o tamanho">${tamanhos}</div>
            ${htmlGuia(p)}
          </div>

          <div class="pdp__compra" id="pdp-compra">
            <div class="qtd glass pdp__qtd">
              <button type="button" data-pdp-qtd="-1" aria-label="Diminuir quantidade"><i data-lucide="minus"></i></button>
              <span id="pdp-qtd" aria-live="polite">${pdpQtd}</span>
              <button type="button" data-pdp-qtd="1" aria-label="Aumentar quantidade"><i data-lucide="plus"></i></button>
            </div>
            <button type="button" class="btn btn--forte glass glass--interativo pdp__add" data-pdp-acao="comprar">
              Comprar agora <i data-lucide="arrow-up-right"></i>
            </button>
            <button type="button" class="icone-btn glass glass--interativo pdp__fav ${ehFav ? 'ativo' : ''}" data-fav="${p.id}"
              aria-pressed="${ehFav}" aria-label="${ehFav ? 'Remover dos' : 'Adicionar aos'} favoritos: ${escapar(p.nome)}">
              <i data-lucide="heart"></i>
            </button>
          </div>

          <ul class="pdp__beneficios">
            <li><i data-lucide="truck"></i><span>Frete grátis na entrega padrão acima de ${brl(FRETE_GRATIS)}</span></li>
            <li><i data-lucide="undo-2"></i><span>7 dias para desistir da compra</span></li>
            <li><i data-lucide="credit-card"></i><span>Pix ou cartão de crédito</span></li>
            <li><i data-lucide="receipt"></i><span>Frete e total mostrados antes de pagar</span></li>
          </ul>

          <div class="pdp__detalhes">
            <details open>
              <summary>Descrição <i data-lucide="plus"></i></summary>
              <p>${det.desc}</p>
            </details>
            <details>
              <summary>Composição e cuidados <i data-lucide="plus"></i></summary>
              <ul>${det.comp.map((c) => `<li>${c}</li>`).join('')}</ul>
            </details>
            <details>
              <summary>Entrega e trocas <i data-lucide="plus"></i></summary>
              <p>O prazo e o valor do frete aparecem no checkout, antes do pagamento, conforme o seu CEP. Você pode desistir da compra em até 7 dias após o recebimento, com reembolso integral, incluindo o frete. Veja a <a href="trocas-e-devolucoes.html">Política de Trocas e Devoluções</a>.</p>
            </details>
          </div>
        </div>
      </div>

      ${look.length ? `
      <section class="pdp__look" aria-labelledby="pdp-look-titulo">
        <p class="eyebrow">Complete o look</p>
        <h2 class="titulo titulo--medio" id="pdp-look-titulo">Combina com</h2>
        <div class="grid-produtos pdp__look-grid">${look.map((o, i) => htmlCardProduto(o, i)).join('')}</div>
      </section>` : ''}
    `;
  };

  const htmlBarra = (p) => `
    <div class="pdp__barra-info">
      <span>${escapar(p.nome)}</span>
      <strong>${brl(p.preco)}</strong>
    </div>
    <button type="button" class="btn btn--forte glass glass--interativo" data-pdp-acao="comprar">
      Comprar agora <i data-lucide="arrow-up-right"></i>
    </button>`;

  /** Atualiza miniaturas, pontos e legenda sem redesenhar a galeria */
  const marcarVista = (i) => {
    pdpVista = i;
    if (!pdpConteudo) return;
    $$('.pdp__mini', pdpConteudo).forEach((m, j) => {
      m.classList.toggle('ativo', j === i);
      m.setAttribute('aria-current', String(j === i));
      if (j === i && m.parentElement) {
        const lista = m.parentElement;
        const alvo = lista.scrollTop + m.getBoundingClientRect().top - lista.getBoundingClientRect().top
          - (lista.clientHeight - m.offsetHeight) / 2;
        lista.scrollTo({ top: alvo, behavior: reduzMovimento ? 'auto' : 'smooth' });
      }
    });
    $$('.pdp__pontos span', pdpConteudo).forEach((s, j) => s.classList.toggle('ativo', j === i));
    const legenda = $('#pdp-legenda');
    if (legenda) legenda.innerHTML = `${VISTAS[i].nome} <em>${i + 1}/${VISTAS.length}</em>`;
  };

  const irParaVista = (i, suave = true) => {
    const trilho = $('#pdp-trilho');
    if (!trilho) return;
    const alvo = (i + VISTAS.length) % VISTAS.length;
    trilho.scrollTo({ left: alvo * trilho.clientWidth, behavior: suave && !reduzMovimento ? 'smooth' : 'auto' });
    marcarVista(alvo);
  };

  const ligarGaleria = () => {
    const trilho = $('#pdp-trilho');
    const palco = $('#pdp-palco');
    if (!trilho || !palco) return;

    // Abre na mesma vista em que estava (útil ao trocar de cor)
    if (pdpVista) requestAnimationFrame(() => { trilho.scrollLeft = pdpVista * trilho.clientWidth; });

    let espera = 0;
    trilho.addEventListener('scroll', () => {
      cancelAnimationFrame(espera);
      espera = requestAnimationFrame(() => {
        const i = Math.round(trilho.scrollLeft / Math.max(1, trilho.clientWidth));
        if (i !== pdpVista && i >= 0 && i < VISTAS.length) marcarVista(i);
      });
    }, { passive: true });

    trilho.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); irParaVista(pdpVista + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); irParaVista(pdpVista - 1); }
    });

    // Zoom que segue o mouse (só com mouse, em telas grandes)
    const imgAtiva = () => $$('.pdp__slide img', trilho)[pdpVista];
    palco.addEventListener('mousemove', (e) => {
      if (!ponteiroFino.matches || reduzMovimento || e.target.closest('button')) {
        palco.classList.remove('zoom');
        return;
      }
      const img = imgAtiva();
      if (!img) return;
      const r = trilho.getBoundingClientRect();
      img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
      palco.classList.add('zoom');
    });
    palco.addEventListener('mouseleave', () => palco.classList.remove('zoom'));
  };

  /** No celular, a barra fixa de compra aparece quando os botões principais saem da tela */
  const ligarBarra = () => {
    if (observadorBarra) observadorBarra.disconnect();
    const compra = $('#pdp-compra');
    if (!pdpBarra || !compra || !('IntersectionObserver' in window)) return;
    observadorBarra = new IntersectionObserver(([entrada]) => {
      pdpBarra.classList.toggle('visivel', !entrada.isIntersecting);
    }, { root: pdp });
    observadorBarra.observe(compra);
  };

  const renderizarPdp = () => {
    if (!pdpConteudo || !pdpAtual) return;
    pdpConteudo.innerHTML = htmlPdp(pdpAtual);
    if (pdpBarra) pdpBarra.innerHTML = htmlBarra(pdpAtual);
    $$('.reveal', pdpConteudo).forEach((el) => el.classList.add('visivel'));
    ligarGaleria();
    ligarBarra();
    atualizarIcones();
  };

  const definirFundoInerte = (inerte) => fundoDoSite.forEach((el) => { el.inert = inerte; });

  function abrirPdp(id, { historico = 'push' } = {}) {
    const p = buscarProduto(id);
    if (!pdp || !p) return;
    const jaAberto = pdpAberto;

    pdpBase = p;
    pdpAtual = p;
    pdpVariantes = variantesDe(p);
    pdpVista = 0;
    pdpQtd = 1;
    pdpTamanho = null;
    if (!jaAberto) focoAntesPdp = document.activeElement;

    renderizarPdp();

    if (jaAberto) {
      pdp.scrollTo({ top: 0, behavior: reduzMovimento ? 'auto' : 'smooth' });
    } else {
      pdp.scrollTop = 0;
      pdpAberto = true;
      definirAberto(pdp, true, 'aberto');
      definirFundoInerte(true);
      document.body.classList.add('pdp-aberto');
      travarRolagem(true);
      const voltar = $('.pdp__voltar', pdp);
      if (voltar) setTimeout(() => voltar.focus({ preventScroll: true }), 150);
    }

    const hash = `#produto-${p.id}`;
    if (historico === 'push' && !jaAberto) {
      pdpEmpurrado = historicoSeguro('pushState', { pdp: p.id }, hash);
    } else if (historico !== 'nenhum') {
      historicoSeguro('replaceState', { pdp: p.id }, hash);
    }
    document.title = `${p.nome} — ÆTHER`;
  }

  const esconderPdp = () => {
    if (!pdpAberto) return;
    pdpAberto = false;
    pdpEmpurrado = false;
    definirAberto(pdp, false, 'aberto');
    definirFundoInerte(listaAberta);
    document.body.classList.remove('pdp-aberto');
    if (pdpBarra) pdpBarra.classList.remove('visivel');
    if (observadorBarra) observadorBarra.disconnect();
    travarRolagem(algumPainelAberto());
    document.title = listaAberta ? tituloLista : tituloOriginal;
    if (focoAntesPdp && document.contains(focoAntesPdp) && typeof focoAntesPdp.focus === 'function') {
      focoAntesPdp.focus({ preventScroll: true });
    }
    focoAntesPdp = null;
  };

  function fecharPdp() {
    if (!pdpAberto) return;
    if (pdpEmpurrado && history.state && history.state.pdp) {
      history.back(); // o popstate esconde a página
    } else {
      if (idDoEndereco()) historicoSeguro('replaceState', null, location.pathname + location.search);
      esconderPdp();
    }
  }

  /** Troca a cor: mostra a variante escolhida mantendo tamanho, quantidade e vista */
  const trocarVariante = (id) => {
    const v = buscarProduto(id);
    if (!v || !pdpAtual || v.id === pdpAtual.id) return;
    if (pdpTamanho && (!v.tamanhos.includes(pdpTamanho) || tamanhoEsgotado(v, pdpTamanho))) pdpTamanho = null;
    pdpAtual = v;
    const rolagem = pdp.scrollTop;
    renderizarPdp();
    pdp.scrollTop = rolagem;
    const trilho = $('#pdp-trilho');
    if (trilho) trilho.classList.add('entrando');
    const corAtiva = $('.cor.ativo', pdpConteudo);
    if (corAtiva) corAtiva.focus({ preventScroll: true });
    historicoSeguro('replaceState', { pdp: v.id }, `#produto-${v.id}`);
    document.title = `${v.nome} — ÆTHER`;
  };

  const comprarPdp = (irParaSacola) => {
    const p = pdpAtual;
    if (!p) return;
    const tamanho = ehTamanhoUnico(p) ? p.tamanhos[0] : pdpTamanho;
    if (!tamanho) {
      mostrarToast('Escolha um tamanho', 'ruler');
      const grupo = $('.pdp__tamanhos', pdpConteudo);
      if (grupo) {
        grupo.scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth', block: 'center' });
        grupo.classList.remove('destaque');
        void grupo.offsetWidth;
        grupo.classList.add('destaque');
      }
      return;
    }
    const ok = adicionarSacola(p.id, tamanho, pdpQtd);
    if (ok && irParaSacola) abrirPainel(painelSacola);
  };

  if (pdp) {
    pdp.addEventListener('click', (e) => {
      const alvo = e.target instanceof Element ? e.target : null;
      if (!alvo) return;

      if (alvo.closest('[data-pdp-fechar]')) { fecharPdp(); return; }

      if (alvo.closest('[data-pdp-sacola]')) { abrirPainel(painelSacola); return; }

      const variante = alvo.closest('[data-variante]');
      if (variante) { trocarVariante(variante.dataset.variante); return; }

      const vista = alvo.closest('[data-ir-vista]');
      if (vista) { irParaVista(Number(vista.dataset.irVista)); return; }

      const passo = alvo.closest('[data-passo]');
      if (passo) { irParaVista(pdpVista + Number(passo.dataset.passo)); return; }

      const qtd = alvo.closest('[data-pdp-qtd]');
      if (qtd) {
        pdpQtd = Math.min(10, Math.max(1, pdpQtd + Number(qtd.dataset.pdpQtd)));
        const span = $('#pdp-qtd');
        if (span) span.textContent = pdpQtd;
        if (pdpQtd === 10 && Number(qtd.dataset.pdpQtd) > 0) mostrarToast('Máximo de 10 peças por vez', 'info');
        return;
      }

      const guia = alvo.closest('[data-pdp-guia]');
      if (guia) {
        const tabela = $('#pdp-guia');
        if (tabela) {
          tabela.hidden = !tabela.hidden;
          guia.setAttribute('aria-expanded', String(!tabela.hidden));
        }
        return;
      }

      const categoria = alvo.closest('[data-pdp-categoria]');
      if (categoria) {
        const nome = categoria.dataset.pdpCategoria;
        fecharPdp();
        setTimeout(() => abrirLista(nome), 120);
        return;
      }

      const acao = alvo.closest('[data-pdp-acao]');
      if (acao) { comprarPdp(acao.dataset.pdpAcao === 'comprar'); return; }

      // Tamanho: a marcação visual é feita na delegação geral (seção 18)
      const tam = alvo.closest('.pdp__tamanhos .tam');
      if (tam && !tam.disabled) {
        pdpTamanho = tam.dataset.tam;
        const rotulo = $('#pdp-tam-nome');
        if (rotulo) rotulo.textContent = pdpTamanho;
      }
    });
  }

  // Enter ou espaço no card abre a página do produto
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = e.target instanceof Element ? e.target : null;
    if (!el || !el.matches('[data-abrir]')) return;
    e.preventDefault();
    const card = el.closest('[data-produto]');
    if (card) abrirPdp(card.dataset.produto);
  });

  // Botões voltar/avançar do navegador
  const idDoEndereco = () => {
    const m = location.hash.match(/^#produto-(\d+)$/);
    return m && buscarProduto(m[1]) ? Number(m[1]) : null;
  };

  window.addEventListener('popstate', () => {
    const id = idDoEndereco();
    const chaveLista = listaDoEndereco();
    if (id) {
      if (!pdpAtual || pdpAtual.id !== id || !pdpAberto) abrirPdp(id, { historico: 'nenhum' });
      pdpEmpurrado = Boolean(history.state && history.state.pdp);
    } else {
      esconderPdp();
      if (chaveLista) {
        if (!listaAberta || listaAtual !== chaveLista) abrirLista(chaveLista, { historico: 'nenhum' });
        listaEmpurrada = Boolean(history.state && history.state.lista);
      } else {
        esconderLista();
      }
    }
  });

  /* ─────────────────────────────────────────────
     26. MENU "CATEGORIAS" E PÁGINA DA CATEGORIA
     ───────────────────────────────────────────── */
  const GRUPOS = [
    { nome: 'Roupas', itens: ['Ternos', 'Blazers', 'Camisas Sociais', 'Calças Sociais', 'Sobretudos', 'Cabans', 'Jaquetas', 'Tricôs', 'Moletons', 'Polos', 'Camisetas', 'Jeans', 'Bermudas', 'Shorts'] },
    { nome: 'Calçados', itens: ['Sapatos Sociais', 'Mocassins', 'Botas', 'Tênis', 'Sandálias'] },
    { nome: 'Acessórios', itens: ['Gravatas', 'Cintos', 'Lenços de Bolso'] }
  ].map((g) => ({ ...g, itens: g.itens.filter((n) => categorias.some((c) => c.nome === n && c.qtd > 0)) }));

  // Listas especiais (não são categorias)
  const ESPECIAIS = {
    'nova-colecao': { titulo: 'Nova Coleção', pecas: () => umPorModelo(produtos.filter((p) => p.grupos.includes('lancamento'))) },
    'selecao': { titulo: 'Seleção ÆTHER', pecas: () => umPorModelo(produtos.filter((p) => p.grupos.includes('maisvendido'))) },
    'promocoes': { titulo: 'Promoções', pecas: () => umPorModelo(produtos.filter((p) => p.grupos.includes('promo'))) }
  };
  const DESTAQUES = ['nova-colecao', 'selecao'];

  const slugLista = (chave) => normalizar(chave).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const chavePorSlug = new Map([
    ...categorias.map((c) => [slugLista(c.nome), c.nome]),
    ...Object.keys(ESPECIAIS).map((k) => [k, k])
  ]);
  const qtdModelos = (nome) => (categorias.find((c) => c.nome === nome) || {}).qtd || 0;

  function listaDoEndereco() {
    const m = location.hash.match(/^#categoria-([a-z0-9-]+)$/);
    return m ? chavePorSlug.get(m[1]) || null : null;
  }

  const listaEl = $('#lista');
  let listaAtual = null;
  let listaEmpurrada = false;
  let tituloLista = '';

  const dadosDaLista = (chave) => {
    if (ESPECIAIS[chave]) {
      const promo = chave === 'promocoes';
      return { titulo: ESPECIAIS[chave].titulo, grupo: promo ? 'Ofertas' : 'Destaques', pecas: ESPECIAIS[chave].pecas(), irmas: promo ? [] : DESTAQUES };
    }
    if (!categorias.some((c) => c.nome === chave)) return null;
    const grupo = GRUPOS.find((g) => g.itens.includes(chave));
    return {
      titulo: chave,
      grupo: grupo ? grupo.nome : 'Categorias',
      pecas: principais.filter((p) => p.categoria === chave),
      irmas: grupo ? grupo.itens : []
    };
  };

  const renderizarLista = (chave) => {
    const d = dadosDaLista(chave);
    if (!d || !listaEl) return null;
    $('#lista-titulo').textContent = d.titulo;
    $('#lista-grupo').textContent = d.grupo;
    $('#lista-info').textContent = d.pecas.length ? `${d.pecas.length} ${d.pecas.length === 1 ? 'modelo' : 'modelos'}` : '';
    $('#lista-irmas').innerHTML = d.irmas.map((k) => `
      <button type="button" class="${k === chave ? 'ativo' : ''}" data-lista="${escapar(k)}" aria-pressed="${k === chave}">
        ${escapar(ESPECIAIS[k] ? ESPECIAIS[k].titulo : k)}
      </button>`).join('');
    const grid = $('#lista-grid');
    grid.innerHTML = d.pecas.length
      ? d.pecas.map((p, i) => htmlCardProduto(p, i)).join('')
      : chave === 'promocoes'
        ? htmlVazio('Promoções em breve', 'As ofertas do dia aparecem aqui assim que as novas peças chegarem.')
        : htmlVazio('Peças chegando em breve', 'Volte em breve para conferir as novidades.');
    $$('.reveal', grid).forEach((el) => el.classList.add('visivel'));
    atualizarIcones();
    return d;
  };

  function abrirLista(chave, { historico = 'push' } = {}) {
    const d = renderizarLista(chave);
    if (!d) return;
    fecharMega();
    if (pdpAberto) esconderPdp();
    const jaAberta = listaAberta;
    listaAtual = chave;
    tituloLista = `${d.titulo} — ÆTHER`;
    listaEl.scrollTop = 0;
    if (!jaAberta) {
      listaAberta = true;
      definirAberto(listaEl, true, 'aberto');
      definirFundoInerte(true);
      travarRolagem(true);
      const voltar = $('.pdp__voltar', listaEl);
      if (voltar) setTimeout(() => voltar.focus({ preventScroll: true }), 150);
    }
    const hash = `#categoria-${slugLista(chave)}`;
    if (historico === 'push' && !jaAberta) {
      listaEmpurrada = historicoSeguro('pushState', { lista: chave }, hash);
    } else if (historico !== 'nenhum') {
      historicoSeguro('replaceState', { lista: chave }, hash);
    }
    document.title = tituloLista;
  }

  function esconderLista() {
    if (!listaAberta) return;
    listaAberta = false;
    listaEmpurrada = false;
    listaAtual = null;
    definirAberto(listaEl, false, 'aberto');
    definirFundoInerte(pdpAberto);
    travarRolagem(algumPainelAberto());
    if (!pdpAberto) document.title = tituloOriginal;
  }

  function fecharLista() {
    if (!listaAberta) return;
    if (listaEmpurrada && history.state && history.state.lista) {
      history.back(); // o popstate esconde a página
    } else {
      historicoSeguro('replaceState', null, location.pathname + location.search);
      esconderLista();
    }
  }

  if (listaEl) {
    listaEl.addEventListener('click', (e) => {
      const alvo = e.target instanceof Element ? e.target : null;
      if (!alvo) return;
      if (alvo.closest('[data-lista-fechar]')) { fecharLista(); return; }
      if (alvo.closest('[data-lista-busca]')) { abrirBusca(); return; }
      if (alvo.closest('[data-lista-sacola]')) abrirPainel(painelSacola);
    });
  }

  // Qualquer link/botão com data-lista abre a página da categoria (menu, rodapé, botões da home…)
  document.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target.closest('[data-lista]') : null;
    if (!alvo) return;
    e.preventDefault();
    if (menuMobile && menuMobile.classList.contains('aberto')) { ultimoFoco = null; fecharTudo(); }
    abrirLista(alvo.dataset.lista);
  });

  /* Painel "Categorias" (computador) */
  const mega = $('#mega');
  const megaColunas = $('#mega-colunas');
  const btnCategorias = $('#btn-categorias');
  let megaAberto = false;
  let megaTimer = 0;

  const itemMega = (k) => {
    const nome = ESPECIAIS[k] ? ESPECIAIS[k].titulo : k;
    const qtd = ESPECIAIS[k] ? ESPECIAIS[k].pecas().length : qtdModelos(k);
    return `<li><button type="button" class="mega__item" data-lista="${escapar(k)}">${escapar(nome)} <span>${qtd}</span></button></li>`;
  };
  const grupoMega = (titulo, chaves) => `
    <div class="mega__grupo">
      <p class="mega__titulo">${escapar(titulo)}</p>
      <ul class="mega__lista">${chaves.map(itemMega).join('')}</ul>
    </div>`;

  if (megaColunas) {
    const [roupas, calcados, acessorios] = GRUPOS;
    megaColunas.innerHTML = `
      <div>${grupoMega(roupas.nome, roupas.itens)}</div>
      <div>${grupoMega(calcados.nome, calcados.itens)}${grupoMega(acessorios.nome, acessorios.itens)}</div>
      <div>
        ${grupoMega('Destaques', DESTAQUES)}
        ${grupoMega('Ofertas', ['promocoes'])}
      </div>`;
  }

  function abrirMega() {
    if (!mega || megaAberto) return;
    clearTimeout(megaTimer);
    megaAberto = true;
    mega.hidden = false;
    if (btnCategorias) btnCategorias.setAttribute('aria-expanded', 'true');
    if (header) header.classList.add('mega-aberto');
  }

  function fecharMega(devolverFoco = false) {
    clearTimeout(megaTimer);
    if (!mega || !megaAberto) return;
    megaAberto = false;
    mega.hidden = true;
    if (btnCategorias) {
      btnCategorias.setAttribute('aria-expanded', 'false');
      if (devolverFoco) btnCategorias.focus({ preventScroll: true });
    }
    if (header) header.classList.remove('mega-aberto');
  }

  if (btnCategorias && mega) {
    const podePassarMouse = window.matchMedia('(hover: hover)').matches;
    btnCategorias.addEventListener('click', () => (megaAberto ? fecharMega() : abrirMega()));
    if (podePassarMouse) {
      [btnCategorias, mega].forEach((el) => {
        el.addEventListener('mouseenter', () => { clearTimeout(megaTimer); abrirMega(); });
        el.addEventListener('mouseleave', () => { megaTimer = setTimeout(() => fecharMega(), 220); });
      });
    }
    mega.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('[data-mega-fechar]')) fecharMega();
    });
    // Clique fora fecha
    document.addEventListener('click', (e) => {
      if (!megaAberto || !(e.target instanceof Element)) return;
      if (!e.target.closest('#mega') && !e.target.closest('#btn-categorias')) fecharMega();
    });
    // Ao rolar a página o painel some
    window.addEventListener('scroll', () => { if (megaAberto && window.scrollY > 120) fecharMega(); }, { passive: true });
  }

  /* Categorias dentro do menu do celular */
  const btnCategoriasMobile = $('#btn-categorias-mobile');
  const subCategoriasMobile = $('#menu-mobile-categorias');
  if (subCategoriasMobile) {
    const grupoMobile = (titulo, chaves) => `
      <div>
        <p class="menu-mobile__sub-titulo">${escapar(titulo)}</p>
        <div class="menu-mobile__sub-lista">
          ${chaves.map((k) => `<button type="button" data-lista="${escapar(k)}">${escapar(ESPECIAIS[k] ? ESPECIAIS[k].titulo : k)}</button>`).join('')}
        </div>
      </div>`;
    subCategoriasMobile.innerHTML = GRUPOS.map((g) => grupoMobile(g.nome, g.itens)).join('') + grupoMobile('Destaques', DESTAQUES);
  }
  const alternarCategoriasMobile = (abrir) => {
    if (!btnCategoriasMobile || !subCategoriasMobile) return;
    const aberto = typeof abrir === 'boolean' ? abrir : btnCategoriasMobile.getAttribute('aria-expanded') !== 'true';
    btnCategoriasMobile.setAttribute('aria-expanded', String(aberto));
    subCategoriasMobile.hidden = !aberto;
  };
  if (btnCategoriasMobile) btnCategoriasMobile.addEventListener('click', () => alternarCategoriasMobile());

  /** Abre as categorias: o painel no computador ou o menu no celular */
  function abrirMenuCategorias() {
    if (window.matchMedia('(min-width: 1181px)').matches && mega) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      abrirMega();
      if (btnCategorias) btnCategorias.focus({ preventScroll: true });
    } else {
      abrirMenu();
      alternarCategoriasMobile(true);
    }
  }

  // Link direto para um produto (ex.: index.html#produto-201) ou categoria (#categoria-ternos)
  const idInicial = idDoEndereco();
  const listaInicial = listaDoEndereco();
  if (idInicial) abrirPdp(idInicial, { historico: 'nenhum' });
  else if (listaInicial) abrirLista(listaInicial, { historico: 'nenhum' });

  /* ─────────────────────────────────────────────
     24. INICIALIZAÇÃO FINAL
     ───────────────────────────────────────────── */
  renderizarSacola();
  atualizarContadorFav();
  atualizarIcones();
});
