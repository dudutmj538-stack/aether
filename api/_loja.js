/* =========================================================
   ÆTHER — Regras da loja no servidor (preços, frete, descontos)
   Lê o MESMO catálogo do site (js/catalogo.js + js/catalogo-extra.js)
   e refaz a conta do checkout. O valor do Pix sai daqui, nunca do
   navegador: assim ninguém consegue pagar menos alterando a página.
   ========================================================= */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Mesmas regras do js/checkout.js
const FRETE_GRATIS = 399;
const FRETES = {
  padrao: { nome: 'Entrega padrão', prazo: '5 a 8 dias úteis', valor: (subtotal) => (subtotal >= FRETE_GRATIS ? 0 : 29.9) },
  expressa: { nome: 'Entrega expressa', prazo: '2 a 3 dias úteis', valor: () => 49.9 }
};
const CUPONS = { AETHER10: 0.1 };
const DESCONTO_PIX = 0.1;

const centavos = (v) => Math.round(v * 100) / 100;

let produtosCache = null;

/** Monta a lista de produtos com os mesmos IDs do site (a partir de 201) */
function produtos() {
  if (produtosCache) return produtosCache;
  const raiz = process.cwd();
  const janela = {};
  const contexto = vm.createContext({ window: janela });
  vm.runInContext(fs.readFileSync(path.join(raiz, 'js', 'catalogo.js'), 'utf8'), contexto);
  vm.runInContext(fs.readFileSync(path.join(raiz, 'js', 'catalogo-extra.js'), 'utf8'), contexto);

  // Cópia, para não mexer no original (igual ao js/script.js)
  const catalogo = JSON.parse(JSON.stringify(janela.CATALOGO_BASE || {}));
  const extra = janela.CATALOGO_EXTRA || {};
  Object.keys(extra).forEach((categoria) => {
    if (catalogo[categoria]) catalogo[categoria].push(...extra[categoria]);
  });

  const lista = new Map();
  let n = 0;
  Object.keys(catalogo).forEach((categoria) => {
    catalogo[categoria].forEach((linha) => {
      const [nome, cor, , preco] = linha;
      const id = 201 + n;
      n += 1;
      lista.set(id, { id, nome, cor, categoria, preco: Number(preco) });
    });
  });

  // Produtos cadastrados pelo painel (tabela "produtos"; números a partir de 100001)
  produtosDb.lista.forEach((d) => {
    const id = Number(d.id);
    if (!(id > 0) || lista.has(id) || !catalogo[d.categoria] || !(Number(d.preco) > 0) || d.ativo === false) return;
    lista.set(id, { id, nome: `${String(d.modelo).trim()} ${String(d.cor).trim()}`, cor: String(d.cor).trim(), categoria: d.categoria, preco: Number(d.preco) });
  });

  produtosCache = lista;
  return lista;
}

/* Produtos do painel: lidos do Supabase e guardados por 60 s */
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://nffryfysiootycaackaj.supabase.co';
const produtosDb = { quando: 0, lista: [] };

/** Atualiza os produtos do painel antes de calcular um Pix ou conferir um pagamento */
async function prepararCatalogo() {
  if (Date.now() - produtosDb.quando < 60000) return;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!chave) return;
  const h = { apikey: chave, Accept: 'application/json' };
  if (!chave.startsWith('sb_')) h.Authorization = `Bearer ${chave}`;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/produtos?select=id,categoria,modelo,cor,preco,ativo&ativo=eq.true`, { headers: h });
    if (!r.ok) return; // tabela ainda não criada: só o catálogo fixo
    const lista = await r.json();
    produtosDb.lista = Array.isArray(lista) ? lista : [];
    produtosDb.quando = Date.now();
    produtosCache = null; // remonta a lista com os produtos novos
  } catch (e) {
    /* sem conexão: segue com o que já tinha */
  }
}

/**
 * Acha o produto de um item: pelo id ou, em pedidos antigos (feitos antes de o id ser
 * guardado), pelo nome do modelo + cor, do jeito que o checkout grava ("Terno X" + "Preto").
 */
function produtoDoItem(item) {
  if (!item || typeof item !== 'object') return null;
  const tabela = produtos();
  const porId = tabela.get(Number(item.id));
  if (porId) return porId;
  const nome = String(item.nome || '').trim();
  const cor = String(item.cor || '').trim();
  if (!nome) return null;
  const baixa = (t) => String(t || '').trim().toLowerCase();
  const completo = baixa(`${nome} ${cor}`);
  for (const p of tabela.values()) {
    if (baixa(p.nome) === completo || (baixa(p.nome) === baixa(nome) && baixa(p.cor) === baixa(cor))) return p;
  }
  return null;
}

/** Itens com o id certo (resolvido pelo nome e cor quando faltar) — usado na conferência do pagamento */
const itensComId = (itens) => (Array.isArray(itens) ? itens : []).map((i) => {
  const p = produtoDoItem(i);
  return { id: p ? p.id : Number(i && i.id), qtd: i && i.qtd };
});

/**
 * Refaz a conta do pedido pago com Pix.
 * itens: [{ id, tamanho, qtd }] (ou { nome, cor, tamanho, qtd } em pedidos antigos)
 * frete: 'padrao' | 'expressa' · cupom: 'AETHER10' | null
 * Devolve null se algo não for válido.
 */
function calcularPix({ itens, frete, cupom }) {
  if (!Array.isArray(itens) || !itens.length || itens.length > 50) return null;
  const limpos = [];
  for (const item of itens) {
    const p = produtoDoItem(item);
    const qtd = Math.floor(Number(item && item.qtd));
    if (!p || !(qtd >= 1 && qtd <= 99) || !(p.preco > 0)) return null;
    limpos.push({ id: p.id, nome: p.nome, tamanho: String(item.tamanho || '').slice(0, 10), qtd, preco: p.preco });
  }
  const tipoFrete = FRETES[frete] ? frete : null;
  if (!tipoFrete) return null;

  const subtotal = limpos.reduce((s, i) => s + i.preco * i.qtd, 0);
  const cupomValido = cupom && CUPONS[String(cupom).toUpperCase()] ? String(cupom).toUpperCase() : null;
  const descontoCupom = cupomValido ? subtotal * CUPONS[cupomValido] : 0;
  const produtosValor = subtotal - descontoCupom;
  const descontoPix = produtosValor * DESCONTO_PIX;
  const valorFrete = FRETES[tipoFrete].valor(subtotal);
  const total = centavos(Math.max(0, produtosValor - descontoPix + valorFrete));

  return {
    itens: limpos,
    subtotal: centavos(subtotal),
    frete: centavos(valorFrete),
    freteTipo: FRETES[tipoFrete].nome,
    prazo: FRETES[tipoFrete].prazo,
    desconto: centavos(descontoCupom + descontoPix),
    cupom: cupomValido,
    total
  };
}

/** "Assinatura" dos itens (id x quantidade), para conferir se o pedido é o mesmo que foi pago */
const assinaturaItens = (itens) => (Array.isArray(itens) ? itens : [])
  .map((i) => `${Number(i && i.id)}x${Math.floor(Number(i && i.qtd))}`)
  .sort()
  .join(',');

/**
 * Referência enviada ao Mercado Pago: número do pedido + resumo (hash) das peças.
 * Ex.: "AE12345678-3f9a1c0b7d2e4a61". Só letras, números e hífen.
 */
const referenciaPedido = (numero, itens) => {
  const resumo = require('crypto').createHash('sha256').update(assinaturaItens(itens)).digest('hex').slice(0, 16);
  return `${String(numero).replace('#', '')}-${resumo}`;
};

/** Lê a referência de volta: { numero: '#AE12345678', resumo: '3f9a…' } */
const lerReferencia = (ref) => {
  const m = /^(AE\d{6,12})-([0-9a-f]{16})$/.exec(String(ref || ''));
  return m ? { numero: `#${m[1]}`, resumo: m[2] } : null;
};

module.exports = { calcularPix, prepararCatalogo, assinaturaItens, centavos, referenciaPedido, lerReferencia, itensComId, CUPONS };
