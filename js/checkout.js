/* =========================================================
   ÆTHER — Página de finalizar compra
   Fluxo em etapas: Dados e entrega → Frete → Pagamento → Confirmação.
   Lê o resumo do carrinho salvo pela loja (localStorage).
   Loja de demonstração: nada é cobrado nem enviado para lugar nenhum.
   ========================================================= */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const CHAVE_CHECKOUT = 'aether_checkout';
  const CHAVE_CARRINHO = 'aether_sacola';
  const FRETE_GRATIS = 399;
  const DESCONTO_PIX = 0.1;
  const MAX_PARCELAS = 10;
  const PARCELA_MINIMA = 30;
  const CUPONS = { AETHER10: 0.1 };
  const ORDEM = ['dados', 'frete', 'pagamento'];
  const TITULOS = { dados: 'Dados e entrega', frete: 'Frete', pagamento: 'Pagamento' };

  const reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const soDigitos = (v) => String(v || '').replace(/\D/g, '');
  const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icones = () => { if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); };
  const valor = (id) => document.getElementById(id).value.trim();

  const ler = (chave) => {
    try { return JSON.parse(localStorage.getItem(chave)); } catch (e) { return null; }
  };
  const apagar = (chave) => {
    try { localStorage.removeItem(chave); } catch (e) { /* sem armazenamento */ }
  };

  /* Modo "pagar pedido": aberto por Minhas compras (checkout.html#pagar) para pagar
     o Pix de um pedido já feito, na mesma tela final da compra */
  const modoPagar = (() => {
    if (location.hash !== '#pagar') return null;
    let pedido = null;
    try { pedido = JSON.parse(sessionStorage.getItem('aether_pagar') || 'null'); } catch (e) { pedido = null; }
    const pix = pedido && (ler('aether_pix') || {})[pedido.numero];
    return pedido && Array.isArray(pedido.itens) && pix && pix.copiaECola ? { pedido, pix } : null;
  })();

  /* ─────────── Itens do pedido ─────────── */
  const dados = modoPagar ? { itens: modoPagar.pedido.itens } : ler(CHAVE_CHECKOUT);
  const itens = dados && Array.isArray(dados.itens)
    ? dados.itens.filter((i) => i && i.nome && Number(i.preco) > 0 && Number(i.qtd) > 0)
    : [];

  if (!itens.length) {
    $('#ck-vazio').hidden = false;
    $('#ck-etapas').closest('nav').hidden = true;
    icones();
    return;
  }
  // Com o Supabase ligado, só finaliza quem está logado (conferido no "Início", lá embaixo)
  const CFG_CONTA = window.AETHER_SUPABASE || {};
  const exigeLogin = !modoPagar && Boolean(CFG_CONTA.url && CFG_CONTA.chavePublica && window.supabase && window.supabase.createClient);
  if (!modoPagar && !exigeLogin) $('#ck-principal').hidden = false;

  const subtotal = itens.reduce((s, i) => s + i.preco * i.qtd, 0);
  const qtdTotal = itens.reduce((s, i) => s + i.qtd, 0);

  $('#ck-qtd').textContent = `(${qtdTotal} ${qtdTotal === 1 ? 'item' : 'itens'})`;
  $('#ck-itens').innerHTML = itens.map((i) => `
    <li class="ck-item">
      <div class="ck-item__foto">
        <img src="${escapar(i.img)}" ${i.imgOriginal ? `data-original="${escapar(i.imgOriginal)}"` : ''} alt="${escapar(i.nome)}" width="78" height="98" decoding="async">
        <span class="ck-item__qtd" aria-label="Quantidade: ${i.qtd}">${i.qtd}</span>
      </div>
      <div>
        <p class="ck-item__nome">${escapar(i.nome)}</p>
        <p class="ck-item__meta">${[i.cor, i.tamanho && i.tamanho !== 'Único' ? `Tam. ${i.tamanho}` : 'Tamanho único'].filter(Boolean).map(escapar).join(' · ')}</p>
      </div>
      <span class="ck-item__preco">${brl(i.preco * i.qtd)}</span>
    </li>`).join('');

  // Se alguma miniatura faltar, usa a foto original
  $$('.ck-item__foto img[data-original]').forEach((img) => {
    img.addEventListener('error', () => { if (img.src.indexOf('/mini/') > -1) img.src = img.dataset.original; }, { once: true });
  });

  /* ─────────── Estado ─────────── */
  const estado = { etapa: 'dados', liberadas: new Set(['dados']), frete: 'padrao', metodo: 'cartao', cupom: null };

  const fretes = () => [
    { id: 'padrao', nome: 'Entrega padrão', prazo: '5 a 8 dias úteis', valor: subtotal >= FRETE_GRATIS ? 0 : 29.9 },
    { id: 'expressa', nome: 'Entrega expressa', prazo: '2 a 3 dias úteis', valor: 49.9 }
  ];
  const freteAtual = () => fretes().find((f) => f.id === estado.frete);

  const calcular = () => {
    const descontoCupom = estado.cupom ? subtotal * CUPONS[estado.cupom] : 0;
    const produtos = subtotal - descontoCupom;
    const descontoPix = estado.metodo === 'pix' ? produtos * DESCONTO_PIX : 0;
    // Antes de escolher o frete, o total mostra só os produtos
    const frete = estado.liberadas.has('frete') ? freteAtual().valor : 0;
    const total = Math.max(0, produtos - descontoPix + frete);
    return { descontoCupom, descontoPix, frete, total };
  };

  const maxParcelas = (v) => Math.max(1, Math.min(MAX_PARCELAS, Math.floor(v / PARCELA_MINIMA)));

  const atualizarTotais = () => {
    const c = calcular();
    $('#ck-subtotal').textContent = brl(subtotal);
    $('#ck-frete').textContent = !estado.liberadas.has('frete') ? 'Calculado na próxima etapa' : c.frete === 0 ? 'Grátis' : brl(c.frete);
    $('#ck-frete').classList.toggle('ck-pendente', !estado.liberadas.has('frete'));
    $('#ck-linha-cupom').hidden = !c.descontoCupom;
    $('#ck-cupom-valor').textContent = `− ${brl(c.descontoCupom)}`;
    $('#ck-linha-pix').hidden = !c.descontoPix;
    $('#ck-pix-valor').textContent = `− ${brl(c.descontoPix)}`;
    $$('[data-total]').forEach((el) => { el.textContent = brl(c.total); });

    const n = maxParcelas(c.total);
    $('#ck-parcelamento').textContent = estado.metodo === 'pix'
      ? 'À vista no Pix, já com 10% de desconto'
      : `ou em até ${n}x de ${brl(c.total / n)} sem juros`;

    const select = $('#parcelas');
    const escolhida = Number(select.value) || 1;
    select.innerHTML = Array.from({ length: n }, (_, k) => {
      const x = k + 1;
      return `<option value="${x}">${x}x de ${brl(c.total / x)} sem juros${x === 1 ? ' (à vista)' : ''}</option>`;
    }).join('');
    select.value = String(Math.min(escolhida, n));
    select.classList.add('preenchido');
  };

  /* ─────────── Etapas ─────────── */
  const marcarTopo = () => {
    const atualIdx = estado.etapa === 'confirmacao' ? 3 : ORDEM.indexOf(estado.etapa);
    $$('#ck-etapas li[data-etapa]').forEach((li) => {
      const nome = li.dataset.etapa;
      const idx = nome === 'confirmacao' ? 3 : ORDEM.indexOf(nome);
      const feita = idx < atualIdx;
      li.classList.toggle('feita', feita);
      li.classList.toggle('atual', idx === atualIdx);
      const alvo = li.querySelector('.ck-etapa');
      if (idx === atualIdx) alvo.setAttribute('aria-current', 'step'); else alvo.removeAttribute('aria-current');
      if (alvo.tagName === 'BUTTON') alvo.disabled = !(feita && estado.etapa !== 'confirmacao');
    });
  };

  const resumoEtapas = () => {
    const linhas = [];
    const idx = ORDEM.indexOf(estado.etapa);
    if (idx > 0) {
      linhas.push(['Contato', valor('email'), 'dados']);
      const endereco = `${valor('endereco')}, ${valor('numero')}${valor('complemento') ? ` — ${valor('complemento')}` : ''} · ${valor('cidade')}/${valor('estado')}`;
      linhas.push(['Entrega', endereco, 'dados']);
    }
    if (idx > 1) {
      const f = freteAtual();
      linhas.push(['Frete', `${f.nome} · ${f.prazo} · ${f.valor === 0 ? 'Grátis' : brl(f.valor)}`, 'frete']);
    }
    const caixa = $('#ck-feitas');
    caixa.hidden = !linhas.length;
    caixa.innerHTML = linhas.map(([rotulo, texto, etapa]) => `
      <div class="ck-feita">
        <span class="ck-feita__rotulo">${rotulo}</span>
        <span class="ck-feita__valor" title="${escapar(texto)}">${escapar(texto)}</span>
        <button type="button" class="ck-feita__alterar" data-ir="${etapa}">Alterar</button>
      </div>`).join('');
  };

  const irPara = (etapa, rolar = true) => {
    if (!estado.liberadas.has(etapa)) return;
    estado.etapa = etapa;
    $$('[data-passo]').forEach((s) => { s.hidden = s.dataset.passo !== etapa; });
    $('#ck-titulo').textContent = TITULOS[etapa];
    document.title = `${TITULOS[etapa]} — ÆTHER`;
    resumoEtapas();
    marcarTopo();
    atualizarTotais();
    if (rolar) {
      window.scrollTo({ top: 0, behavior: reduzMovimento ? 'auto' : 'smooth' });
      const primeiro = $(`[data-passo="${etapa}"] input:not([type="checkbox"]):not([type="radio"])`);
      if (primeiro && etapa !== 'frete') setTimeout(() => primeiro.focus({ preventScroll: true }), 350);
    }
  };

  document.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target.closest('[data-ir]') : null;
    if (alvo && !alvo.disabled) irPara(alvo.dataset.ir);
  });

  /* ─────────── Frete ─────────── */
  const renderizarFretes = () => {
    $('#ck-fretes').innerHTML = fretes().map((f) => `
      <label class="ck-opcao ${f.id === estado.frete ? 'ativa' : ''}">
        <input type="radio" name="frete" value="${f.id}" ${f.id === estado.frete ? 'checked' : ''}>
        <span class="ck-opcao__radio" aria-hidden="true"></span>
        <span><strong>${f.nome}</strong><small>${f.prazo}</small></span>
        <span class="ck-opcao__preco ${f.valor === 0 ? 'gratis' : ''}">${f.valor === 0 ? 'Grátis' : brl(f.valor)}</span>
      </label>`).join('');
  };
  $('#ck-fretes').addEventListener('change', (e) => {
    if (e.target.name !== 'frete') return;
    estado.frete = e.target.value;
    $$('.ck-opcao', $('#ck-fretes')).forEach((o) => o.classList.toggle('ativa', o.querySelector('input').checked));
    atualizarTotais();
  });

  /* ─────────── Forma de pagamento ─────────── */
  $$('.ck-metodo').forEach((b) => {
    b.addEventListener('click', () => {
      estado.metodo = b.dataset.metodo;
      $$('.ck-metodo').forEach((x) => {
        const ativo = x === b;
        x.classList.toggle('ativo', ativo);
        x.setAttribute('aria-selected', String(ativo));
      });
      $$('.ck-painel').forEach((p) => { p.hidden = p.dataset.painel !== estado.metodo; });
      atualizarTotais();
    });
  });

  /* ─────────── Cupom ─────────── */
  const msgCupom = $('#ck-cupom-msg');
  const aplicarCupom = () => {
    const codigo = $('#cupom').value.trim().toUpperCase();
    msgCupom.className = 'ck-cupom__msg';
    if (!codigo) {
      estado.cupom = null;
      msgCupom.textContent = '';
    } else if (CUPONS[codigo]) {
      estado.cupom = codigo;
      msgCupom.textContent = `Cupom ${codigo} aplicado: ${Math.round(CUPONS[codigo] * 100)}% de desconto.`;
      msgCupom.classList.add('ok');
    } else {
      estado.cupom = null;
      msgCupom.textContent = 'Cupom inválido ou expirado.';
      msgCupom.classList.add('erro');
    }
    atualizarTotais();
  };
  $('#ck-aplicar-cupom').addEventListener('click', aplicarCupom);
  $('#cupom').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); aplicarCupom(); }
  });

  /* ─────────── Resumo no celular ─────────── */
  const toggle = $('#ck-resumo-toggle');
  toggle.addEventListener('click', () => {
    const aberto = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(aberto));
    $('#ck-resumo').classList.toggle('aberto', aberto);
    $('#ck-toggle-texto').textContent = aberto ? 'Ocultar resumo' : 'Ver resumo';
  });

  /* ─────────── Estados (UF) ─────────── */
  const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
  const selectUf = $('#estado');
  selectUf.insertAdjacentHTML('beforeend', UFS.map((uf) => `<option value="${uf}">${uf}</option>`).join(''));
  selectUf.addEventListener('change', () => selectUf.classList.toggle('preenchido', !!selectUf.value));

  /* ─────────── Máscaras ─────────── */
  const mascaras = {
    cpf: (d) => d.slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'),
    telefone: (d) => {
      d = d.slice(0, 11);
      if (d.length <= 2) return d.length ? `(${d}` : '';
      if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
      if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
      return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    },
    cep: (d) => d.slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2'),
    'cartao-numero': (d) => d.slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 '),
    'cartao-validade': (d) => d.slice(0, 4).replace(/(\d{2})(\d)/, '$1/$2'),
    'cartao-cvv': (d) => d.slice(0, 4),
    numero: (d) => d.slice(0, 6)
  };
  Object.keys(mascaras).forEach((id) => {
    const campo = document.getElementById(id);
    campo.addEventListener('input', () => {
      campo.value = mascaras[id](soDigitos(campo.value));
      limparErro(id);
    });
  });

  /* ─────────── Busca de endereço pelo CEP (ViaCEP) ─────────── */
  const cepStatus = $('#cep-status');
  let ultimoCep = '';
  $('#cep').addEventListener('input', async (e) => {
    const cep = soDigitos(e.target.value);
    if (cep.length !== 8 || cep === ultimoCep) return;
    ultimoCep = cep;
    cepStatus.className = 'ck-ajuda';
    cepStatus.textContent = 'Buscando endereço…';
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json();
      if (d.erro) throw new Error('CEP não encontrado');
      const preencher = (id, v) => {
        const campo = document.getElementById(id);
        if (v && campo) { campo.value = v; limparErro(id); }
      };
      preencher('endereco', d.logradouro);
      preencher('bairro', d.bairro);
      preencher('cidade', d.localidade);
      if (d.uf) { selectUf.value = d.uf; selectUf.classList.add('preenchido'); limparErro('estado'); }
      cepStatus.textContent = `${d.localidade} / ${d.uf}`;
      cepStatus.classList.add('ok');
      if (!valor('numero')) $('#numero').focus();
    } catch (err) {
      cepStatus.textContent = 'Não encontramos esse CEP. Preencha o endereço manualmente.';
    }
  });

  /* ─────────── Cartão em pré-visualização ─────────── */
  const bandeira = (n) => {
    if (/^(4011|4312|4389|4514|4576|5041|5066|5067|509|6277|6362|6363|650|6516|6550)/.test(n)) return 'ELO';
    if (/^(606282|3841)/.test(n)) return 'HIPERCARD';
    if (/^4/.test(n)) return 'VISA';
    if (/^(5[1-5]|2[2-7])/.test(n)) return 'MASTERCARD';
    if (/^3[47]/.test(n)) return 'AMEX';
    return 'ÆTHER';
  };
  const atualizarCartaoVisual = () => {
    const n = soDigitos($('#cartao-numero').value);
    $('#cv-numero').textContent = (n + '•'.repeat(Math.max(0, 16 - n.length))).replace(/(.{4})(?=.)/g, '$1 ');
    $('#cv-bandeira').textContent = bandeira(n);
    $('#cv-nome').textContent = valor('cartao-nome').toUpperCase() || 'NOME NO CARTÃO';
    $('#cv-validade').textContent = $('#cartao-validade').value || 'MM/AA';
  };
  ['cartao-numero', 'cartao-nome', 'cartao-validade'].forEach((id) => {
    document.getElementById(id).addEventListener('input', atualizarCartaoVisual);
  });

  /* ─────────── Validação ─────────── */
  const cpfValido = (v) => {
    const d = soDigitos(v);
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    const digito = (fim) => {
      let soma = 0;
      for (let i = 0; i < fim; i++) soma += Number(d[i]) * (fim + 1 - i);
      const resto = (soma * 10) % 11;
      return resto === 10 ? 0 : resto;
    };
    return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
  };
  const luhn = (v) => {
    const d = soDigitos(v);
    if (d.length < 13 || d.length > 19) return false;
    let soma = 0;
    for (let i = 0; i < d.length; i++) {
      let n = Number(d[d.length - 1 - i]);
      if (i % 2) { n *= 2; if (n > 9) n -= 9; }
      soma += n;
    }
    return soma % 10 === 0;
  };
  const validadeOk = (v) => {
    const m = v.match(/^(\d{2})\/(\d{2})$/);
    if (!m) return false;
    const mes = Number(m[1]);
    const ano = 2000 + Number(m[2]);
    if (mes < 1 || mes > 12) return false;
    const agora = new Date();
    return ano > agora.getFullYear() || (ano === agora.getFullYear() && mes >= agora.getMonth() + 1);
  };

  const regrasDados = {
    email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || 'Digite um e-mail válido.',
    nome: (v) => v.trim().length >= 2 || 'Digite seu nome.',
    sobrenome: (v) => v.trim().length >= 2 || 'Digite seu sobrenome.',
    cpf: (v) => cpfValido(v) || 'CPF inválido.',
    telefone: (v) => [10, 11].includes(soDigitos(v).length) || 'Digite um celular com DDD.',
    cep: (v) => soDigitos(v).length === 8 || 'CEP deve ter 8 números.',
    endereco: (v) => v.trim().length >= 3 || 'Digite o endereço.',
    numero: (v) => v.trim().length >= 1 || 'Digite o número.',
    bairro: (v) => v.trim().length >= 2 || 'Digite o bairro.',
    cidade: (v) => v.trim().length >= 2 || 'Digite a cidade.',
    estado: (v) => !!v || 'Escolha o estado.'
  };
  const regrasCartao = {
    'cartao-numero': (v) => luhn(v) || 'Número de cartão inválido.',
    'cartao-nome': (v) => v.trim().length >= 3 || 'Digite o nome como está no cartão.',
    'cartao-validade': (v) => validadeOk(v) || 'Validade inválida.',
    'cartao-cvv': (v) => /^\d{3,4}$/.test(v) || 'CVV inválido.'
  };

  function limparErro(id) {
    const campo = document.getElementById(id);
    const caixa = campo && campo.closest('.ck-campo');
    if (caixa) caixa.classList.remove('invalido');
    const msg = $(`[data-erro="${id}"]`);
    if (msg) msg.textContent = '';
    if (campo) campo.removeAttribute('aria-invalid');
  }
  const marcarErro = (id, texto) => {
    const campo = document.getElementById(id);
    const caixa = campo && campo.closest('.ck-campo');
    if (caixa) caixa.classList.add('invalido');
    const msg = $(`[data-erro="${id}"]`);
    if (msg) msg.textContent = texto;
    if (campo) campo.setAttribute('aria-invalid', 'true');
  };
  const validarCampo = (id, regra) => {
    const resultado = regra(document.getElementById(id).value);
    if (resultado === true) { limparErro(id); return true; }
    marcarErro(id, resultado);
    return false;
  };
  const validarGrupo = (regras) => {
    let primeiro = null;
    Object.entries(regras).forEach(([id, regra]) => {
      if (!validarCampo(id, regra) && !primeiro) primeiro = document.getElementById(id);
    });
    if (primeiro) {
      primeiro.focus({ preventScroll: true });
      primeiro.scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth', block: 'center' });
      return false;
    }
    return true;
  };

  // Valida ao sair do campo (só depois que a pessoa digitou algo)
  [...Object.entries(regrasDados), ...Object.entries(regrasCartao)].forEach(([id, regra]) => {
    const campo = document.getElementById(id);
    campo.addEventListener('blur', () => { if (campo.value) validarCampo(id, regra); });
    if (!mascaras[id]) campo.addEventListener('input', () => limparErro(id));
  });
  selectUf.addEventListener('change', () => limparErro('estado'));

  /* ─────────── Avançar entre etapas ─────────── */
  const avancar = (destino) => {
    if (destino === 'frete') {
      if (!validarGrupo(regrasDados)) return;
      const cidade = valor('cidade');
      $('#ck-frete-destino').textContent = `Entrega para ${valor('cep')} · ${cidade}/${valor('estado')}`;
    }
    estado.liberadas.add(destino);
    irPara(destino);
  };
  $$('[data-avancar]').forEach((b) => b.addEventListener('click', () => avancar(b.dataset.avancar)));

  // Se o dado de uma etapa anterior mudar, as seguintes precisam ser revistas
  $('[data-passo="dados"]').addEventListener('input', () => {
    if (estado.etapa === 'dados') { estado.liberadas = new Set(['dados']); marcarTopo(); }
  });

  /* ─────────── Aceite dos termos e consentimento de ofertas ─────────── */
  const caixaAceite = $('#ck-aceite');
  const rotuloAceite = $('#ck-aceite-rotulo');
  const erroAceite = $('#ck-aceite-erro');
  const validarAceite = () => {
    if (caixaAceite.checked) return true;
    rotuloAceite.classList.add('invalido');
    caixaAceite.setAttribute('aria-invalid', 'true');
    erroAceite.textContent = 'Para finalizar, confirme que tem 18 anos ou mais e aceita os Termos de Uso.';
    caixaAceite.focus({ preventScroll: true });
    rotuloAceite.scrollIntoView({ behavior: reduzMovimento ? 'auto' : 'smooth', block: 'center' });
    return false;
  };
  caixaAceite.addEventListener('change', () => {
    if (!caixaAceite.checked) return;
    rotuloAceite.classList.remove('invalido');
    caixaAceite.removeAttribute('aria-invalid');
    erroAceite.textContent = '';
  });

  /** Guarda a prova do aceite (data, hora, versões e o texto exibido) e a escolha sobre ofertas */
  const registrarAceites = (pedido, email) => {
    const L = window.AETHER_LEGAL;
    if (!L) return;
    const textoDe = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    L.registrarAceite({
      tipo: 'aceite-termos-compra',
      pedido,
      email,
      maiorDeIdade: true,
      versoes: { termos: L.VERSOES.termos, trocas: L.VERSOES.trocas, privacidade: L.VERSOES.privacidade },
      textoExibido: textoDe(rotuloAceite)
    });
    const marketing = $('#ck-marketing');
    L.registrarConsentimento({
      tipo: 'marketing',
      concedido: !!(marketing && marketing.checked),
      email,
      pedido,
      origem: 'checkout',
      textoExibido: textoDe(marketing && marketing.closest('label'))
    });
  };

  /* ─────────── Finalizar ─────────── */
  const form = $('#ck-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    // Enter nas etapas anteriores avança em vez de finalizar
    if (estado.etapa !== 'pagamento') {
      avancar(ORDEM[ORDEM.indexOf(estado.etapa) + 1]);
      return;
    }
    if (estado.metodo === 'cartao' && !validarGrupo(regrasCartao)) return;
    if (!validarAceite()) return;

    const botao = $('#ck-finalizar');
    const textoBotao = botao.innerHTML;
    const erroPix = $('#ck-pix-erro');
    if (erroPix) erroPix.textContent = '';
    botao.disabled = true;
    botao.innerHTML = `<i data-lucide="loader"></i> ${estado.metodo === 'pix' ? 'Gerando o Pix…' : 'Processando pedido…'}`;
    icones();

    const numero = novoNumeroPedido();
    if (estado.metodo !== 'pix') {
      setTimeout(() => confirmarPedido(numero, null), 1200);
      return;
    }
    // Pix: o Mercado Pago gera o código; o valor é conferido no servidor
    gerarPix(numero).then((pix) => {
      guardarPix(numero, pix);
      confirmarPedido(numero, pix);
    }).catch((erro) => {
      botao.disabled = false;
      botao.innerHTML = textoBotao;
      atualizarTotais();
      icones();
      if (erroPix) erroPix.textContent = erro.message || 'Não foi possível gerar o Pix agora. Tente de novo em instantes.';
    });
  });

  /* ─────────── Pix (Mercado Pago) ─────────── */
  const novoNumeroPedido = () => `#AE${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;

  /** Pede ao servidor da loja um Pix de verdade (copia e cola + QR Code) */
  const gerarPix = async (numero) => {
    let r;
    try {
      r = await fetch('/api/pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero,
          itens: itens.map((i) => ({ id: i.id, tamanho: i.tamanho, qtd: i.qtd })),
          frete: estado.frete,
          cupom: estado.cupom,
          uf: valor('estado'),
          cliente: { email: valor('email'), nome: valor('nome'), sobrenome: valor('sobrenome'), cpf: valor('cpf') }
        })
      });
    } catch (e) {
      throw new Error('Sem conexão. Confira a internet e tente de novo.');
    }
    let dados = null;
    try { dados = await r.json(); } catch (e) { dados = null; }
    if (!r.ok || !dados || !dados.copiaECola || !dados.id) {
      throw new Error((dados && dados.erro) || 'Não foi possível gerar o Pix agora. Tente de novo em instantes.');
    }
    return dados;
  };

  /** Guarda o Pix deste aparelho para pagar depois em "Minhas compras" (mesma chave em js/pedidos.js) */
  const guardarPix = (numero, pix) => {
    try {
      const mapa = JSON.parse(localStorage.getItem('aether_pix') || '{}');
      mapa[numero] = { id: pix.id, copiaECola: pix.copiaECola, qrBase64: pix.qrBase64 || '', expiraEm: pix.expiraEm || null };
      // Guarda só os 10 mais recentes
      const chaves = Object.keys(mapa);
      chaves.slice(0, Math.max(0, chaves.length - 10)).forEach((k) => { delete mapa[k]; });
      localStorage.setItem('aether_pix', JSON.stringify(mapa));
    } catch (e) { /* sem armazenamento */ }
  };

  /** Atualiza a situação do pedido salvo só neste aparelho (compra sem conta) */
  const marcarPedidoLocalPago = (numero) => {
    try {
      const lista = JSON.parse(localStorage.getItem('aether_pedidos') || '[]');
      const p = lista.find((x) => x && x.numero === numero);
      if (!p || p.status !== 'recebido') return;
      p.status = 'pago';
      p.eventos = [...(Array.isArray(p.eventos) ? p.eventos : []), { data: new Date().toISOString(), status: 'pago', descricao: 'Pagamento confirmado (Pix)' }];
      localStorage.setItem('aether_pedidos', JSON.stringify(lista));
    } catch (e) { /* sem armazenamento */ }
  };

  /* QR Code ampliado (toque no QR ou em "Ampliar QR Code") */
  const zoomQr = $('#ck-qr-zoom');
  let focoAntesDoZoom = null;
  const abrirQrAmpliado = () => {
    focoAntesDoZoom = document.activeElement;
    zoomQr.hidden = false;
    document.body.classList.add('ck-sem-rolagem');
    icones();
    $('#ck-qr-fechar').focus();
  };
  function fecharQrAmpliado() {
    if (zoomQr.hidden) return;
    zoomQr.hidden = true;
    document.body.classList.remove('ck-sem-rolagem');
    if (focoAntesDoZoom && focoAntesDoZoom.focus) focoAntesDoZoom.focus();
  }
  $('#ck-pix-ampliar').addEventListener('click', abrirQrAmpliado);
  $('#ck-qr-fechar').addEventListener('click', fecharQrAmpliado);
  zoomQr.addEventListener('click', (e) => { if (e.target === zoomQr) fecharQrAmpliado(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharQrAmpliado(); });

  /** Pergunta ao servidor se o Pix já foi pago, até ser aprovado ou vencer */
  const acompanharPix = (pix, numero) => {
    const statusEl = $('#ck-pix-status');
    const fim = pix.expiraEm ? new Date(pix.expiraEm).getTime() : Date.now() + 30 * 60000;
    let parado = false;

    const mostrar = (texto, classe) => {
      statusEl.className = `ck-pix__status${classe ? ` ck-pix__status--${classe}` : ''}`;
      statusEl.innerHTML = texto;
      icones();
    };

    const pago = () => {
      parado = true;
      fecharQrAmpliado();
      // A parte do Pix some: fica só o pedido confirmado
      $('#ck-pix').hidden = true;
      $('#ck-confirmado').hidden = false;
      $('#ck-pedido-num').textContent = `${numero} · confirmado`;
      $('#ck-sucesso-pagamento').textContent = 'Pix · pago';
      marcarPedidoLocalPago(numero);
      $('#ck-sucesso-texto').textContent = `Recebemos o seu pagamento. Os detalhes do pedido foram enviados para ${valor('email')}.`;
      document.title = 'Pedido confirmado — ÆTHER';
      icones();
      window.scrollTo({ top: 0, behavior: reduzMovimento ? 'auto' : 'smooth' });
    };

    const perguntar = async () => {
      if (parado) return;
      if (Date.now() > fim + 60000) {
        parado = true;
        mostrar('<i data-lucide="clock"></i> Este Pix venceu. Se você já pagou, ele aparece em Minhas compras em instantes; senão, faça o pedido de novo.', 'vencido');
        return;
      }
      if (document.visibilityState === 'visible') {
        try {
          const r = await fetch(`/api/pix-status?id=${encodeURIComponent(pix.id)}`, { cache: 'no-store' });
          const d = r.ok ? await r.json() : null;
          if (d && d.status === 'aprovado') { pago(); return; }
          if (d && d.status === 'cancelado') {
            parado = true;
            mostrar('<i data-lucide="circle-x"></i> Este Pix venceu ou foi cancelado. Faça o pedido de novo para gerar outro.', 'vencido');
            return;
          }
        } catch (e) { /* sem conexão: tenta de novo */ }
      }
      setTimeout(perguntar, 4000);
    };
    setTimeout(perguntar, 4000);
  };

  /* ─────────── Conta do cliente (Supabase) e "Minhas compras" ─────────── */
  const CHAVE_PEDIDOS_LOCAIS = 'aether_pedidos';
  const CFG = window.AETHER_SUPABASE || {};
  const sb = (CFG.url && CFG.chavePublica && window.supabase && window.supabase.createClient)
    ? window.supabase.createClient(CFG.url, CFG.chavePublica, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'aether_sessao' } })
    : null;
  let sessaoCliente = null;

  // Se a pessoa está logada, já preenche nome e e-mail
  if (sb) {
    sb.auth.getSession().then(async ({ data }) => {
      sessaoCliente = data && data.session;
      if (!sessaoCliente) return;
      const preencher = (id, v) => {
        const campo = document.getElementById(id);
        if (campo && !campo.value && v) campo.value = v;
      };
      preencher('email', sessaoCliente.user.email);
      const { data: p } = await sb.from('perfis').select('nome, sobrenome').eq('id', sessaoCliente.user.id).maybeSingle();
      if (p) { preencher('nome', p.nome); preencher('sobrenome', p.sobrenome); }
    }).catch(() => {});
  }

  /** Guarda o pedido: na conta (Supabase) se estiver logado; senão, só neste aparelho */
  const salvarPedido = async (dados) => {
    const acompanhar = $('#ck-acompanhar');
    if (sb) {
      // Confere o login na hora de salvar (a sessão pode ter sido renovada desde que a página abriu)
      try {
        const { data } = await sb.auth.getSession();
        if (data && data.session) sessaoCliente = data.session;
      } catch (e) { /* segue com a sessão que já tinha */ }
    }
    if (sb && sessaoCliente) {
      try {
        const linha = { ...dados, usuario_id: sessaoCliente.user.id, status: 'recebido' };
        let { error } = await sb.from('pedidos').insert(linha);
        // Banco ainda sem as colunas novas (telefone, cpf, pagamento_id): salva sem elas
        if (error && /column|coluna|schema cache/i.test(String(error.message || ''))) {
          const { telefone, cpf, pagamento_id: idPagamento, ...basico } = linha;
          ({ error } = await sb.from('pedidos').insert(basico));
        }
        if (!error) {
          if (acompanhar) acompanhar.hidden = false;
          return;
        }
      } catch (e) { /* sem conexão: guarda neste aparelho e envia para a conta depois */ }
    }
    try {
      const lista = JSON.parse(localStorage.getItem(CHAVE_PEDIDOS_LOCAIS) || '[]');
      lista.unshift({ ...dados, status: 'recebido', criado_em: new Date().toISOString(), local: true,
        eventos: [{ data: new Date().toISOString(), status: 'recebido', descricao: 'Pedido recebido' }] });
      localStorage.setItem(CHAVE_PEDIDOS_LOCAIS, JSON.stringify(lista.slice(0, 20)));
    } catch (e) { /* sem armazenamento */ }
    if (acompanhar) acompanhar.hidden = false;
    const dica = $('#ck-acompanhar-dica');
    if (dica) dica.hidden = false;
  };

  /** Carrinho vazio também na conta, para os outros aparelhos (os favoritos ficam como estão) */
  const esvaziarCarrinhoDaConta = async () => {
    const agora = Date.now();
    try { localStorage.setItem('aether_loja_atualizado', JSON.stringify(agora)); } catch (e) { /* sem armazenamento */ }
    if (!sb) return;
    try {
      const { data } = await sb.auth.getUser();
      if (!data || !data.user) return;
      const atual = data.user.user_metadata && data.user.user_metadata.aether_loja;
      if (!atual || typeof atual !== 'object' || !Array.isArray(atual.favoritos)) return; // conta ainda sem carrinho salvo
      await sb.auth.updateUser({ data: { aether_loja: { ...atual, sacola: [], atualizado: agora } } });
    } catch (e) { /* a loja termina de sincronizar quando a pessoa voltar para ela */ }
  };

  /** Mostra o Pix (QR Code, copia e cola, validade) e começa a acompanhar o pagamento */
  const exibirPix = (pix, pedido) => {
    $('#ck-pix').hidden = false;
    $('#ck-pix-codigo').textContent = pix.copiaECola;
    if (pix.qrBase64) {
      const imagemQr = `data:image/png;base64,${pix.qrBase64}`;
      $('#ck-pix-qr').src = imagemQr;
      $('#ck-qr-zoom-img').src = imagemQr;
      $('#ck-pix-ampliar').hidden = false;
    }
    const validade = pix.expiraEm ? new Date(pix.expiraEm) : null;
    $('#ck-pix-validade').textContent = validade && !Number.isNaN(validade.getTime())
      ? `Válido até ${validade.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${validade.toDateString() === new Date().toDateString() ? ' de hoje' : ` de ${validade.toLocaleDateString('pt-BR')}`}.`
      : '';
    const demo = $('.ck-demo');
    if (demo) demo.textContent = 'Pagamento processado pelo Mercado Pago.';
    acompanharPix(pix, pedido);
  };

  /** Modo "pagar pedido" (vindo de Minhas compras): tela final com o Pix do pedido */
  const mostrarPagamentoDoPedido = () => {
    const { pedido: p, pix } = modoPagar;
    const ent = p.entrega || {};
    const primeiroNome = String(p.nome || '').trim().split(/\s+/)[0] || '';
    // Nome e e-mail ficam nos campos do formulário (usados nas mensagens da confirmação)
    $('#email').value = p.email || '';
    $('#nome').value = primeiroNome;
    $('#ck-pedido-num').textContent = p.numero;
    $('#ck-sucesso-nome').textContent = primeiroNome || 'cliente';
    $('#ck-sucesso-endereco').textContent = [`${ent.endereco || ''}${ent.numero ? `, ${ent.numero}` : ''}`, `${ent.cidade || ''}/${ent.uf || ''}`].filter((x) => x && x !== '/').join(' — ');
    $('#ck-sucesso-prazo').textContent = p.prazo || '—';
    $('#ck-sucesso-total').textContent = brl(Number(p.total) || 0);
    $('#ck-sucesso-pagamento').textContent = 'Pix';
    $('#ck-sucesso-texto').textContent = 'Pague o Pix abaixo: a confirmação é automática.';
    $('#ck-acompanhar').hidden = false;
    exibirPix(pix, p.numero);
    estado.etapa = 'confirmacao';
    marcarTopo();
    document.title = `Pagar pedido ${p.numero} — ÆTHER`;
    $('#ck-principal').hidden = true;
    $('#ck-sucesso').hidden = false;
    icones();
  };

  /**
   * Registra o pedido e mostra a tela final.
   * pix: resposta do servidor (/api/pix) — os valores dele são os que valem, porque foram conferidos lá.
   */
  const confirmarPedido = (pedido, pix) => {
    const calc = calcular();
    const c = pix && pix.conta
      ? { frete: pix.conta.frete, desconto: pix.conta.desconto, total: pix.conta.total, subtotal: pix.conta.subtotal }
      : { frete: calc.frete, desconto: calc.descontoCupom + calc.descontoPix, total: calc.total, subtotal };
    const f = freteAtual();
    const email = valor('email');
    const endereco = `${valor('endereco')}, ${valor('numero')} — ${valor('cidade')}/${valor('estado')}`;
    registrarAceites(pedido, email);
    salvarPedido({
      numero: pedido,
      email,
      nome: `${valor('nome')} ${valor('sobrenome')}`.trim(),
      telefone: valor('telefone'),
      cpf: valor('cpf'),
      itens: itens.map((i) => ({ id: i.id, nome: i.nome, cor: i.cor || '', tamanho: i.tamanho || '', qtd: i.qtd, preco: i.preco, img: i.img || '' })),
      subtotal: Number(c.subtotal.toFixed(2)),
      frete: Number(c.frete.toFixed(2)),
      desconto: Number(c.desconto.toFixed(2)),
      total: Number(c.total.toFixed(2)),
      pagamento: estado.metodo === 'pix' ? 'Pix' : `Cartão · ${Number($('#parcelas').value) || 1}x`,
      ...(pix && pix.id ? { pagamento_id: pix.id } : {}),
      frete_tipo: f.nome,
      prazo: f.prazo,
      entrega: {
        cep: valor('cep'), endereco: valor('endereco'), numero: valor('numero'), complemento: valor('complemento'),
        bairro: valor('bairro'), cidade: valor('cidade'), uf: valor('estado')
      }
    });

    $('#ck-pedido-num').textContent = pedido;
    $('#ck-sucesso-nome').textContent = valor('nome').split(' ')[0];
    $('#ck-sucesso-endereco').textContent = endereco;
    $('#ck-sucesso-prazo').textContent = f.prazo;
    $('#ck-sucesso-total').textContent = brl(c.total);

    if (estado.metodo === 'cartao') {
      const parcelas = Number($('#parcelas').value) || 1;
      const final = soDigitos($('#cartao-numero').value).slice(-4);
      $('#ck-sucesso-pagamento').textContent = `${bandeira(soDigitos($('#cartao-numero').value))} final ${final} · ${parcelas}x`;
      $('#ck-sucesso-texto').textContent = `Recebemos o seu pedido. A confirmação será enviada para ${email}.`;
    } else {
      $('#ck-sucesso-pagamento').textContent = 'Pix · 10% de desconto';
      $('#ck-sucesso-texto').textContent = `Recebemos o seu pedido. Pague o Pix abaixo: a confirmação é automática e os detalhes serão enviados para ${email}.`;
      exibirPix(pix, pedido);
    }

    // Pedido feito: esvazia o carrinho (neste aparelho e na conta)
    apagar(CHAVE_CHECKOUT);
    apagar(CHAVE_CARRINHO);
    esvaziarCarrinhoDaConta();

    estado.etapa = 'confirmacao';
    marcarTopo();
    document.title = 'Pedido recebido — ÆTHER';
    $('#ck-principal').hidden = true;
    $('#ck-sucesso').hidden = false;
    window.scrollTo({ top: 0, behavior: reduzMovimento ? 'auto' : 'smooth' });
    icones();
  };

  // Copiar o Pix copia e cola (com plano B para navegadores sem a área de transferência moderna)
  const botaoCopiar = $('#ck-copiar');
  const textoCopiar = botaoCopiar.innerHTML;
  let timerCopiar = null;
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
  botaoCopiar.addEventListener('click', async () => {
    const ok = await copiarTexto($('#ck-pix-codigo').textContent);
    botaoCopiar.classList.toggle('copiado', ok);
    botaoCopiar.innerHTML = ok ? '<i data-lucide="check"></i> Copiado<span class="ck-so-cel">! Agora pague no app do banco</span>' : 'Selecione e copie';
    icones();
    clearTimeout(timerCopiar);
    timerCopiar = setTimeout(() => { botaoCopiar.classList.remove('copiado'); botaoCopiar.innerHTML = textoCopiar; icones(); }, 4000);
  });

  /* ─────────── Início ─────────── */
  renderizarFretes();
  irPara('dados', false);
  if (modoPagar) mostrarPagamentoDoPedido();
  if (exigeLogin) {
    const mostrarCheckout = (logado) => {
      $('#ck-principal').hidden = !logado;
      $('#ck-login').hidden = logado;
      $('#ck-etapas').closest('nav').hidden = !logado;
      icones();
    };
    if (!sb) mostrarCheckout(true);
    else sb.auth.getSession().then(({ data }) => mostrarCheckout(Boolean(data && data.session))).catch(() => mostrarCheckout(false));
  }
  icones();
});
