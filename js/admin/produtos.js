/* =========================================================
   ÆTHER — Painel: produtos
   Produtos cadastrados aqui ficam na tabela "produtos" do Supabase e
   aparecem na loja na hora (js/produtos-db.js). Fotos vão para o
   Supabase Storage (pasta pública "produtos").
   ========================================================= */
(function () {
  'use strict';
  const A = window.ADM;
  const { $, $$, escapar, brl, estado, toast } = A;

  const GRUPOS = [
    { id: '', nome: 'Nenhuma' },
    { id: 'novo', nome: 'Nova coleção' },
    { id: 'mais', nome: 'Seleção ÆTHER' },
    { id: 'promo', nome: 'Promoção' }
  ];
  const linkLoja = (id) => `index.html#produto-${id}`;

  /* ─────────── Listas ─────────── */
  function desenhar() {
    const busca = $('#ad-busca-produtos').value.trim();
    const achou = (p) => !busca || A.combinaBusca(busca, [p.nome, p.modelo, p.cor, p.categoria, p.id, p.tamanhos && p.tamanhos.join(' ')]);
    const doPainel = estado.produtosDb.map(A.doBanco).filter(achou);
    $('#ad-lista-produtos').innerHTML = estado.erros.produtos
      ? A.vendas.vazio('Não foi possível carregar os produtos. Rode o supabase/admin.sql.', 'circle-alert')
      : doPainel.length
        ? doPainel.map((p) => `
          <article class="ad-prod">
            ${p.foto ? `<img src="${escapar(p.foto)}" alt="" width="64" height="80" loading="lazy">` : '<span class="ad-itens__sem"></span>'}
            <div class="ad-prod__info">
              <strong>${escapar(p.nome)}</strong>
              <span class="ad-dica">nº ${p.id} · ${escapar(p.categoria)} · ${brl(p.preco)}${p.precoAntigo ? ` <s>${brl(p.precoAntigo)}</s>` : ''}</span>
              <span class="ad-dica">Tamanhos: ${escapar(p.tamanhos.join(', '))}</span>
              ${p.ativo ? '<span class="ad-selo ad-selo--entregue">Na loja</span>' : '<span class="ad-selo ad-selo--cancelado">Oculto</span>'}
            </div>
            <div class="ad-prod__acoes">
              <button type="button" class="ad-btn ad-btn--mini" data-editar-produto="${p.id}"><i data-lucide="pencil"></i> Editar</button>
              <button type="button" class="ad-btn ad-btn--mini" data-nova-cor="${p.id}"><i data-lucide="palette"></i> Nova cor</button>
              <button type="button" class="ad-btn ad-btn--mini" data-alternar-produto="${p.id}"><i data-lucide="${p.ativo ? 'eye-off' : 'eye'}"></i> ${p.ativo ? 'Ocultar' : 'Mostrar'}</button>
              ${p.ativo ? `<a class="ad-btn ad-btn--mini" href="${linkLoja(p.id)}" target="_blank" rel="noopener"><i data-lucide="external-link"></i> Ver</a>` : ''}
            </div>
          </article>`).join('')
        : A.vendas.vazio(busca ? 'Nenhum produto encontrado.' : 'Você ainda não cadastrou produtos pelo painel. Toque em "Novo produto".', 'shirt');

    const fixos = A.catalogoFixo.filter(achou);
    $('#ad-catalogo-total').textContent = `${fixos.length} peças · fixas no código do site`;
    $('#ad-lista-catalogo').innerHTML = fixos.slice(0, busca ? 120 : 60).map((p) => `
      <a class="ad-prod ad-prod--mini" href="${linkLoja(p.id)}" target="_blank" rel="noopener">
        <img src="${escapar(p.foto)}" alt="" width="44" height="55" loading="lazy">
        <div class="ad-prod__info"><strong>${escapar(p.nome)}</strong><span class="ad-dica">nº ${p.id} · ${brl(p.preco)}</span></div>
      </a>`).join('') + (fixos.length > (busca ? 120 : 60) ? `<p class="ad-dica ad-centro">Use a busca para ver as outras ${fixos.length - (busca ? 120 : 60)}.</p>` : '');
    A.icones();
  }
  A.registrarTela('produtos', desenhar);

  /* ─────────── Formulário ─────────── */
  let edicao = null; // produto do banco em edição (ou null para novo)
  let fotos = [];    // [{ url } | { arquivo, previa }]
  let tamanhosEscolhidos = [];
  let estoqueInicial = {}; // tamanho → texto digitado

  function abrirFormulario(base = null, modo = 'novo') {
    edicao = modo === 'editar' ? base : null;
    const d = base || {};
    fotos = modo === 'editar' ? (d.fotos || []).map((url) => ({ url })) : [];
    const categoria = d.categoria || A.CATEGORIAS[0];
    tamanhosEscolhidos = (Array.isArray(d.tamanhos) && d.tamanhos.length ? d.tamanhos : A.tamanhosPorCategoria(categoria)).slice();
    estoqueInicial = {};
    if (modo === 'editar') tamanhosEscolhidos.forEach((t) => { const v = estado.estoque.get(`${d.id}|${t}`); if (v !== undefined) estoqueInicial[t] = String(v); });

    const titulo = modo === 'editar' ? `Editar nº ${d.id}` : modo === 'cor' ? 'Nova cor do modelo' : 'Novo produto';
    A.abrirGaveta(titulo, `
      <form class="ad-form" id="ad-form-produto" novalidate>
        <section class="ad-bloco">
          <h3><i data-lucide="tag"></i> Peça</h3>
          <label class="ad-campo"><span>Categoria</span>
            <select id="ad-p-categoria">${A.CATEGORIAS.map((c) => `<option${c === categoria ? ' selected' : ''}>${escapar(c)}</option>`).join('')}</select>
          </label>
          <label class="ad-campo"><span>Nome do modelo <small>(sem a cor)</small></span>
            <input type="text" id="ad-p-modelo" maxlength="120" value="${escapar(d.modelo || '')}" placeholder="Ex.: Blazer Alfaiataria Lã Fria"${modo === 'cor' ? ' readonly' : ''}>
          </label>
          <div class="ad-campo__duplo">
            <label class="ad-campo"><span>Cor</span><input type="text" id="ad-p-cor" maxlength="40" value="${escapar(modo === 'cor' ? '' : d.cor || '')}" placeholder="Ex.: Azul-marinho"></label>
            <label class="ad-campo ad-campo--cor"><span>Tom</span><input type="color" id="ad-p-hex" value="${escapar(modo === 'cor' ? '#141414' : d.cor_hex || '#141414')}"></label>
          </div>
          <p class="ad-dica" id="ad-p-previa-nome"></p>
          <label class="ad-campo"><span>Descrição <small>(aparece para quem usa leitor de tela e nas buscas)</small></span>
            <textarea id="ad-p-desc" maxlength="400" rows="2" placeholder="Ex.: Homem de blazer alfaiataria azul-marinho">${escapar(d.descricao || '')}</textarea>
          </label>
        </section>

        <section class="ad-bloco">
          <h3><i data-lucide="badge-dollar-sign"></i> Preço e vitrine</h3>
          <div class="ad-campo__duplo">
            <label class="ad-campo"><span>Preço (R$)</span><input type="text" inputmode="decimal" id="ad-p-preco" value="${d.preco ? String(d.preco).replace('.', ',') : ''}" placeholder="1.299,90"></label>
            <label class="ad-campo"><span>Preço antigo <small>(promoção)</small></span><input type="text" inputmode="decimal" id="ad-p-antigo" value="${d.preco_antigo ? String(d.preco_antigo).replace('.', ',') : ''}" placeholder="opcional"></label>
          </div>
          <div class="ad-escolha ad-escolha--linha" role="radiogroup" aria-label="Vitrine">
            ${GRUPOS.map((g) => `<label class="ad-escolha__op"><input type="radio" name="ad-p-grupo" value="${g.id}"${(d.grupo || '') === g.id ? ' checked' : ''}><span>${escapar(g.nome)}</span></label>`).join('')}
          </div>
        </section>

        <section class="ad-bloco">
          <h3><i data-lucide="images"></i> Fotos <span class="ad-dica">a primeira é a capa</span></h3>
          <div class="ad-fotos" id="ad-p-fotos"></div>
          <label class="ad-btn ad-btn--cheio"><i data-lucide="image-plus"></i> Adicionar fotos<input type="file" accept="image/*" multiple id="ad-p-arquivos" hidden></label>
        </section>

        <section class="ad-bloco">
          <h3><i data-lucide="ruler"></i> Tamanhos e estoque</h3>
          <p class="ad-dica">Toque para ligar ou desligar um tamanho. Em cada tamanho, diga quantas peças tem (em branco = vende sem limite).</p>
          <div class="ad-tam-escolha" id="ad-p-tamanhos"></div>
          <div class="ad-campo__linha">
            <input type="text" id="ad-p-novo-tam" maxlength="10" placeholder="Outro tamanho (ex.: P, 50, Único)">
            <button type="button" class="ad-btn" id="ad-p-add-tam"><i data-lucide="plus"></i> Incluir</button>
          </div>
          <div class="ad-estoque-inicial" id="ad-p-estoque"></div>
        </section>

        <label class="ad-alternar"><input type="checkbox" id="ad-p-ativo"${d.ativo === false ? '' : ' checked'}><span></span> Mostrar na loja</label>
        <p class="ad-dica" id="ad-p-ativo-dica"></p>
        <p class="ad-erro" id="ad-p-erro" role="alert"></p>
        <div class="ad-form__botoes ad-form__botoes--fixos">
          ${edicao ? '<button type="button" class="ad-btn ad-btn--perigo" id="ad-p-apagar"><i data-lucide="trash-2"></i> Apagar</button>' : '<button type="button" class="ad-btn" data-fechar-gaveta>Cancelar</button>'}
          <button type="submit" class="ad-btn ad-btn--forte" id="ad-p-salvar"></button>
        </div>
      </form>`);

    desenharFotos();
    desenharTamanhos();
    atualizarPreviaNome();
    atualizarBotaoSalvar();
    $('#ad-p-ativo').addEventListener('change', atualizarBotaoSalvar);
    $('#ad-p-modelo').addEventListener('input', atualizarPreviaNome);
    $('#ad-p-cor').addEventListener('input', atualizarPreviaNome);
    $('#ad-p-categoria').addEventListener('change', () => {
      // Trocar a categoria troca os tamanhos padrão
      tamanhosEscolhidos = A.tamanhosPorCategoria($('#ad-p-categoria').value).slice();
      desenharTamanhos();
    });
    $('#ad-p-arquivos').addEventListener('change', (e) => {
      Array.from(e.target.files || []).forEach((arquivo) => {
        if (!/^image\//.test(arquivo.type)) return;
        fotos.push({ arquivo, previa: URL.createObjectURL(arquivo) });
      });
      e.target.value = '';
      desenharFotos();
    });
    $('#ad-p-add-tam').addEventListener('click', adicionarTamanho);
    $('#ad-p-novo-tam').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); adicionarTamanho(); } });
    $('#ad-form-produto').addEventListener('submit', salvar);
    const apagar = $('#ad-p-apagar');
    if (apagar) apagar.addEventListener('click', apagarProduto);
  }

  /** O botão e a dica dizem o que vai acontecer: publicar ou só guardar oculto */
  const atualizarBotaoSalvar = () => {
    const ativo = $('#ad-p-ativo').checked;
    const [icone, texto] = ativo
      ? (edicao ? ['save', 'Salvar alterações'] : ['upload', 'Publicar na loja'])
      : ['eye-off', edicao ? 'Salvar (oculto)' : 'Salvar oculto'];
    $('#ad-p-salvar').innerHTML = `<i data-lucide="${icone}"></i> ${texto}`;
    $('#ad-p-ativo-dica').textContent = ativo
      ? 'Aparece no site assim que salvar.'
      : 'Fica guardado só no painel (com as fotos), sem aparecer no site. Ligue quando quiser mostrar.';
    A.icones();
  };

  const atualizarPreviaNome = () => {
    const nome = `${$('#ad-p-modelo').value.trim()} ${$('#ad-p-cor').value.trim()}`.trim();
    $('#ad-p-previa-nome').innerHTML = nome ? `Na loja vai aparecer como: <strong>${escapar(nome)}</strong>` : '';
  };

  function desenharFotos() {
    $('#ad-p-fotos').innerHTML = fotos.length
      ? fotos.map((f, i) => `
        <figure class="ad-foto">
          <img src="${escapar(f.url || f.previa)}" alt="Foto ${i + 1}">
          ${i === 0 ? '<span class="ad-foto__capa">Capa</span>' : `<button type="button" class="ad-foto__btn" data-foto-capa="${i}" aria-label="Usar como capa"><i data-lucide="star"></i></button>`}
          <button type="button" class="ad-foto__btn ad-foto__btn--tirar" data-foto-tirar="${i}" aria-label="Tirar foto"><i data-lucide="x"></i></button>
        </figure>`).join('')
      : '<p class="ad-dica">Nenhuma foto ainda. Adicione pelo menos uma.</p>';
    A.icones();
  }

  function desenharTamanhos() {
    const categoria = $('#ad-p-categoria').value;
    const todos = Array.from(new Set([...A.tamanhosPorCategoria(categoria), ...tamanhosEscolhidos]));
    $('#ad-p-tamanhos').innerHTML = todos.map((t) => `<button type="button" class="ad-chip ${tamanhosEscolhidos.includes(t) ? 'ativo' : ''}" data-alternar-tam="${escapar(t)}">${escapar(t)}</button>`).join('');
    $('#ad-p-estoque').innerHTML = tamanhosEscolhidos.length
      ? tamanhosEscolhidos.map((t) => `<label class="ad-campo ad-campo--mini"><span>${escapar(t)}</span><input type="number" min="0" max="99999" inputmode="numeric" data-estoque-tam="${escapar(t)}" value="${escapar(estoqueInicial[t] || '')}" placeholder="—"></label>`).join('')
      : '<p class="ad-dica">Escolha pelo menos um tamanho.</p>';
  }

  function adicionarTamanho() {
    const campo = $('#ad-p-novo-tam');
    const t = campo.value.trim().slice(0, 10);
    if (!t) return;
    if (!tamanhosEscolhidos.includes(t)) tamanhosEscolhidos.push(t);
    campo.value = '';
    desenharTamanhos();
  }

  const lerPreco = (texto) => {
    const t = String(texto || '').replace(/^\s*R\$\s*/i, '').trim();
    if (!t) return null;
    // Aceita "1.299,90", "1299,90", "1299.90" e "20.000" (vinte mil, com ponto de milhar)
    let limpo;
    if (t.includes(',')) limpo = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) limpo = t.replace(/\./g, '');
    else limpo = t;
    if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return NaN;
    const n = Number(limpo);
    return n > 0 ? Math.round(n * 100) / 100 : NaN;
  };

  async function enviarFotos() {
    const urls = [];
    for (const f of fotos) {
      if (f.url) { urls.push(f.url); continue; }
      const blob = await A.reduzirImagem(f.arquivo);
      const caminho = `${new Date().toISOString().slice(0, 10)}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await A.sb.storage.from('produtos').upload(caminho, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
      if (error) throw new Error(`Foto não enviada: ${error.message}`);
      urls.push(A.sb.storage.from('produtos').getPublicUrl(caminho).data.publicUrl);
    }
    return urls;
  }

  async function salvar(e) {
    e.preventDefault();
    const erro = $('#ad-p-erro');
    // Guarda o que foi digitado no estoque antes de validar
    $$('[data-estoque-tam]').forEach((i) => { estoqueInicial[i.dataset.estoqueTam] = i.value.trim(); });
    const dados = {
      categoria: $('#ad-p-categoria').value,
      modelo: $('#ad-p-modelo').value.trim().replace(/\s+/g, ' '),
      cor: $('#ad-p-cor').value.trim().replace(/\s+/g, ' '),
      cor_hex: $('#ad-p-hex').value,
      descricao: $('#ad-p-desc').value.trim(),
      grupo: ($('input[name="ad-p-grupo"]:checked') || {}).value || '',
      tamanhos: tamanhosEscolhidos.slice(),
      ativo: $('#ad-p-ativo').checked
    };
    const preco = lerPreco($('#ad-p-preco').value);
    const antigo = lerPreco($('#ad-p-antigo').value);
    const problemas = [];
    if (dados.modelo.length < 2) problemas.push('o nome do modelo');
    if (!dados.cor) problemas.push('a cor');
    if (!(preco > 0)) problemas.push('o preço');
    if (Number.isNaN(antigo) || (antigo !== null && !(antigo > preco))) problemas.push('o preço antigo (precisa ser maior que o preço)');
    if (dados.grupo === 'promo' && !(antigo > 0)) problemas.push('o preço antigo (obrigatório na Promoção)');
    if (!fotos.length) problemas.push('pelo menos uma foto');
    if (!dados.tamanhos.length) problemas.push('pelo menos um tamanho');
    const estoqueInvalido = dados.tamanhos.filter((t) => estoqueInicial[t] && !/^\d{1,5}$/.test(estoqueInicial[t]));
    if (estoqueInvalido.length) problemas.push(`o estoque do tamanho ${estoqueInvalido.join(', ')} (só números)`);
    if (problemas.length) { erro.textContent = `Confira ${problemas.join(', ')}.`; return; }
    erro.textContent = '';

    const botao = $('#ad-p-salvar');
    const textoBotao = botao.innerHTML;
    botao.disabled = true;
    botao.innerHTML = '<i data-lucide="loader"></i> Salvando…';
    A.icones();
    try {
      botao.lastChild.textContent = ' Enviando fotos…';
      dados.fotos = await enviarFotos();
      dados.preco = preco;
      dados.preco_antigo = antigo;
      dados.atualizado_em = new Date().toISOString();
      botao.lastChild.textContent = ' Salvando…';
      let salvo;
      if (edicao) {
        const r = await A.sb.from('produtos').update(dados).eq('id', Number(edicao.id)).select().single();
        if (r.error) throw new Error(r.error.message);
        salvo = r.data;
      } else {
        const r = await A.sb.from('produtos').insert(dados).select().single();
        if (r.error) throw new Error(r.error.message);
        salvo = r.data;
      }
      // Estoque de cada tamanho (só o que mudou)
      for (const t of dados.tamanhos) {
        const texto = estoqueInicial[t] || '';
        const valor = texto === '' ? null : Number(texto);
        const atual = estado.estoque.get(`${salvo.id}|${t}`);
        if ((atual === undefined && valor === null) || atual === valor) continue;
        const r = await A.sb.rpc('admin_definir_estoque', { p_produto: Number(salvo.id), p_tamanho: t, p_quantidade: valor });
        if (r.error) throw new Error(`Produto salvo, mas o estoque do ${t} não: ${r.error.message}`);
        if (valor === null) estado.estoque.delete(`${salvo.id}|${t}`); else estado.estoque.set(`${salvo.id}|${t}`, valor);
      }
      const i = estado.produtosDb.findIndex((p) => Number(p.id) === Number(salvo.id));
      if (i > -1) estado.produtosDb[i] = salvo; else estado.produtosDb.push(salvo);
      fotos.forEach((f) => { if (f.previa) URL.revokeObjectURL(f.previa); });
      toast(salvo.ativo === false
        ? `Produto salvo e oculto (nº ${salvo.id}): não aparece no site até você ligar "Mostrar na loja"`
        : (edicao ? 'Produto atualizado na loja' : `Produto publicado na loja (nº ${salvo.id})`), salvo.ativo === false ? 'info' : 'ok', 6000);
      A.fecharGaveta();
      A.redesenhar();
    } catch (er) {
      erro.textContent = er.message || 'Não foi possível salvar.';
      botao.disabled = false;
      botao.innerHTML = textoBotao;
      A.icones();
    }
  }

  async function apagarProduto() {
    if (!edicao) return;
    const vendido = estado.pedidos.some((p) => (p.itens || []).some((i) => Number(i.id) === Number(edicao.id)));
    const aviso = vendido
      ? `Esse produto já foi vendido. Em vez de apagar, o melhor é OCULTAR (desmarque "Mostrar na loja").\n\nApagar mesmo assim?`
      : `Apagar "${edicao.modelo} ${edicao.cor}" de vez? Isso não pode ser desfeito.`;
    if (!A.confirmar(aviso)) return;
    const { error } = await A.sb.from('produtos').delete().eq('id', Number(edicao.id));
    if (error) { toast(`Não foi possível apagar: ${error.message}`, 'erro', 5000); return; }
    estado.produtosDb = estado.produtosDb.filter((p) => Number(p.id) !== Number(edicao.id));
    toast('Produto apagado', 'ok');
    A.fecharGaveta();
    A.redesenhar();
  }

  async function alternar(id) {
    const d = estado.produtosDb.find((p) => Number(p.id) === Number(id));
    if (!d) return;
    const { data, error } = await A.sb.from('produtos').update({ ativo: !d.ativo, atualizado_em: new Date().toISOString() }).eq('id', Number(id)).select().single();
    if (error) { toast(`Não foi possível alterar: ${error.message}`, 'erro', 5000); return; }
    Object.assign(d, data);
    toast(data.ativo ? 'Produto de volta na loja' : 'Produto ocultado da loja', 'ok');
    desenhar();
  }

  document.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    if (alvo.closest('#ad-novo-produto')) { abrirFormulario(null, 'novo'); return; }
    const editar = alvo.closest('[data-editar-produto]');
    if (editar) { abrirFormulario(estado.produtosDb.find((p) => Number(p.id) === Number(editar.dataset.editarProduto)), 'editar'); return; }
    const cor = alvo.closest('[data-nova-cor]');
    if (cor) {
      const d = estado.produtosDb.find((p) => Number(p.id) === Number(cor.dataset.novaCor));
      if (d) abrirFormulario({ ...d, id: undefined, fotos: [], cor: '', ativo: true }, 'cor');
      return;
    }
    const alt = alvo.closest('[data-alternar-produto]');
    if (alt) { alternar(alt.dataset.alternarProduto); return; }

    // Dentro do formulário
    if (!document.getElementById('ad-form-produto')) return;
    const tam = alvo.closest('[data-alternar-tam]');
    if (tam) {
      $$('[data-estoque-tam]').forEach((i) => { estoqueInicial[i.dataset.estoqueTam] = i.value.trim(); });
      const t = tam.dataset.alternarTam;
      tamanhosEscolhidos = tamanhosEscolhidos.includes(t) ? tamanhosEscolhidos.filter((x) => x !== t) : [...tamanhosEscolhidos, t];
      desenharTamanhos();
      return;
    }
    const capa = alvo.closest('[data-foto-capa]');
    if (capa) { const i = Number(capa.dataset.fotoCapa); fotos.unshift(...fotos.splice(i, 1)); desenharFotos(); return; }
    const tirar = alvo.closest('[data-foto-tirar]');
    if (tirar) {
      const [f] = fotos.splice(Number(tirar.dataset.fotoTirar), 1);
      if (f && f.previa) URL.revokeObjectURL(f.previa);
      desenharFotos();
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    $('#ad-busca-produtos').addEventListener('input', desenhar);
  });
})();
