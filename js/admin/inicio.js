/* =========================================================
   ÆTHER — Painel: início (números do dia e do mês, gráfico e alertas)
   "Venda" = pedido pago (Pix confirmado ou pagamento confirmado à mão).
   ========================================================= */
(function () {
  'use strict';
  const A = window.ADM;
  const { $, escapar, brl, estado, PAGOS, PARA_ENVIAR, A_CAMINHO } = A;

  const variacao = (atual, anterior) => {
    if (!anterior) return atual ? '<small class="ad-sobe">novo</small>' : '';
    const pct = Math.round(((atual - anterior) / anterior) * 100);
    if (!pct) return '<small>igual ao mês passado</small>';
    return `<small class="${pct > 0 ? 'ad-sobe' : 'ad-desce'}">${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs. mês passado</small>`;
  };

  function desenhar() {
    const agora = new Date();
    const pagos = estado.pedidos.filter((p) => PAGOS.includes(p.status));
    const dataVenda = (p) => new Date(A.dataPagamento(p) || p.criado_em);
    const hoje = pagos.filter((p) => A.mesmoDia(dataVenda(p), agora));
    const doMes = pagos.filter((p) => { const d = dataVenda(p); return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear(); });
    const mesPassado = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
    const doMesPassado = pagos.filter((p) => { const d = dataVenda(p); return d.getMonth() === mesPassado.getMonth() && d.getFullYear() === mesPassado.getFullYear(); });
    const soma = (l) => l.reduce((s, p) => s + Number(p.total || 0), 0);
    const aguardando = estado.pedidos.filter((p) => p.status === 'recebido');
    const enviar = estado.pedidos.filter((p) => PARA_ENVIAR.includes(p.status));
    const caminho = estado.pedidos.filter((p) => A_CAMINHO.includes(p.status));
    const baixos = [];
    estado.estoque.forEach((q, chave) => { if (q <= 2) baixos.push({ chave, q }); });

    $('#ad-topo-data').textContent = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    $('#ad-kpis').innerHTML = `
      <div class="ad-kpi ad-kpi--ouro ad-kpi--largo"><span>Vendas hoje</span><strong>${brl(soma(hoje))}</strong><small>${hoje.length} ${hoje.length === 1 ? 'pedido pago' : 'pedidos pagos'}</small></div>
      <div class="ad-kpi"><span>Vendas no mês</span><strong>${brl(soma(doMes))}</strong>${variacao(soma(doMes), soma(doMesPassado))}</div>
      <button type="button" class="ad-kpi ad-kpi--botao${enviar.length ? ' ad-kpi--alerta' : ''}" data-ir-tela="vendas" data-filtro-inicial="enviar"><span>Para enviar</span><strong>${enviar.length}</strong><small>pagos esperando envio</small></button>
      <button type="button" class="ad-kpi ad-kpi--botao" data-ir-tela="vendas" data-filtro-inicial="aguardando"><span>Aguardando pagamento</span><strong>${aguardando.length}</strong><small>${brl(soma(aguardando))} em Pix gerados</small></button>
      <button type="button" class="ad-kpi ad-kpi--botao" data-ir-tela="vendas" data-filtro-inicial="caminho"><span>A caminho</span><strong>${caminho.length}</strong><small>com o cliente em breve</small></button>
      <button type="button" class="ad-kpi ad-kpi--botao" data-ir-tela="clientes"><span>Clientes</span><strong>${A.numero(estado.clientes.length)}</strong><small>${((n) => (n === 1 ? '1 novo hoje' : `${n} novos hoje`))(estado.clientes.filter((c) => A.mesmoDia(new Date(c.cadastrado_em), agora)).length)}</small></button>
      <button type="button" class="ad-kpi ad-kpi--botao${baixos.length ? ' ad-kpi--alerta' : ''}" data-ir-tela="estoque"><span>Estoque baixo</span><strong>${baixos.length}</strong><small>tamanhos com 2 ou menos</small></button>`;

    // Gráfico: 14 dias
    const dias = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - i);
      const doDia = pagos.filter((p) => A.mesmoDia(dataVenda(p), d));
      dias.push({ d, total: soma(doDia), qtd: doDia.length });
    }
    const maior = Math.max(1, ...dias.map((x) => x.total));
    $('#ad-grafico-total').textContent = `${brl(dias.reduce((s, x) => s + x.total, 0))} no período`;
    $('#ad-grafico').innerHTML = dias.map((x, i) => `
      <div class="ad-barra${i === dias.length - 1 ? ' ad-barra--hoje' : ''}" title="${escapar(x.d.toLocaleDateString('pt-BR'))}: ${escapar(brl(x.total))} (${x.qtd} ${x.qtd === 1 ? 'venda' : 'vendas'})">
        <span class="ad-barra__valor">${x.total ? escapar(brl(x.total).replace(/,\d\d$/, '')) : ''}</span>
        <span class="ad-barra__col" style="height:${Math.max(x.total ? 6 : 2, Math.round((x.total / maior) * 100))}%"></span>
        <span class="ad-barra__dia">${x.d.getDate()}</span>
      </div>`).join('');

    // Para enviar agora
    $('#ad-para-enviar').innerHTML = enviar.length
      ? enviar.slice(0, 5).map((p) => A.vendas.linhaPedido(p)).join('')
      : A.vendas.vazio('Tudo enviado. 🎉', 'package-check');

    // Últimas vendas
    $('#ad-ultimas').innerHTML = estado.pedidos.length
      ? estado.pedidos.slice(0, 6).map((p) => A.vendas.linhaPedido(p)).join('')
      : A.vendas.vazio('Nenhuma venda ainda.', 'receipt');

    // Estoque acabando
    $('#ad-estoque-baixo').innerHTML = baixos.length
      ? baixos.sort((a, b) => a.q - b.q).slice(0, 8).map(({ chave, q }) => {
        const [id, ...t] = chave.split('|');
        const p = A.produtoPorId(id);
        return `<button type="button" class="ad-linha ad-linha--estoque" data-ir-tela="estoque">
          ${p && p.foto ? `<img src="${escapar(p.foto)}" alt="" width="36" height="45" loading="lazy">` : ''}
          <div class="ad-linha__b"><span class="ad-linha__nome">${escapar(p ? p.nome : `Peça nº ${id}`)}</span><span class="ad-linha__sub">Tamanho ${escapar(t.join('|'))}</span></div>
          <div class="ad-linha__c"><strong class="${q === 0 ? 'ad-desce' : ''}">${q === 0 ? 'Esgotado' : `${q} ${q === 1 ? 'peça' : 'peças'}`}</strong></div>
        </button>`;
      }).join('')
      : A.vendas.vazio('Nenhum tamanho acabando.', 'boxes');

    // Mais vendidos (pedidos pagos)
    const contagem = new Map();
    pagos.forEach((p) => (p.itens || []).forEach((i) => {
      const prod = A.produtoDoItem(i);
      const chave = prod ? prod.id : `${i.nome} ${i.cor || ''}`;
      const atual = contagem.get(chave) || { prod, nome: prod ? prod.nome : `${i.nome} ${i.cor || ''}`.trim(), qtd: 0, total: 0 };
      atual.qtd += Number(i.qtd) || 0;
      atual.total += (Number(i.preco) || 0) * (Number(i.qtd) || 0);
      contagem.set(chave, atual);
    }));
    const top = Array.from(contagem.values()).sort((a, b) => b.qtd - a.qtd).slice(0, 6);
    $('#ad-mais-vendidos').innerHTML = top.length
      ? top.map((x, i) => `<div class="ad-linha ad-linha--estatica">
          <span class="ad-rank">${i + 1}</span>
          ${x.prod && x.prod.foto ? `<img src="${escapar(x.prod.foto)}" alt="" width="36" height="45" loading="lazy">` : ''}
          <div class="ad-linha__b"><span class="ad-linha__nome">${escapar(x.nome)}</span><span class="ad-linha__sub">${x.qtd} ${x.qtd === 1 ? 'peça vendida' : 'peças vendidas'}</span></div>
          <div class="ad-linha__c"><strong>${brl(x.total)}</strong></div>
        </div>`).join('')
      : A.vendas.vazio('As peças mais vendidas aparecem aqui depois das primeiras vendas pagas.', 'trophy');
    A.icones();
  }
  A.registrarTela('inicio', desenhar);
})();
