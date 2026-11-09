/* =========================================================
   ÆTHER — Painel: mapa do rastreio (o mesmo que o cliente vê em Minhas compras)
   Origem (cidade do envio) → última cidade informada → endereço de entrega.
   ========================================================= */
(function () {
  'use strict';
  const { escapar } = window.ADM;

  let promessa = null;
  const carregarMapLibre = () => {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (promessa) return promessa;
    promessa = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'js/vendor/maplibre/maplibre-gl.css';
      document.head.appendChild(css);
      const s = document.createElement('script');
      s.src = 'js/vendor/maplibre/maplibre-gl.js';
      s.onload = () => resolve(window.maplibregl);
      s.onerror = () => { promessa = null; reject(new Error('mapa')); };
      document.head.appendChild(s);
    });
    return promessa;
  };

  // Cidade/UF → [lng, lat] (só o nome da cidade é enviado; guarda para não perguntar de novo)
  const geocodificar = async (cidade, uf) => {
    if (!cidade) return null;
    const chave = `v2|${cidade}|${uf || ''}`.toLowerCase();
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem('aether_geo') || '{}'); } catch (e) { cache = {}; }
    if (cache[chave]) return cache[chave];
    const busca = `${cidade}${uf ? `, ${uf}` : ''}, Brasil`;
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&featureType=city&accept-language=pt-BR&q=${encodeURIComponent(busca)}`, { headers: { Accept: 'application/json' } });
      const d = await r.json();
      if (!d || !d[0]) return null;
      const ponto = [Number(d[0].lon), Number(d[0].lat)];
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

  const curva = (a, b, passos = 48) => {
    const [x1, y1] = a;
    const [x2, y2] = b;
    const cx = (x1 + x2) / 2 - (y2 - y1) * 0.18;
    const cy = (y1 + y2) / 2 + (x2 - x1) * 0.18;
    const pts = [];
    for (let i = 0; i <= passos; i++) {
      const t = i / passos;
      pts.push([(1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2, (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2]);
    }
    return pts;
  };
  const linha = (coords) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });

  // Ruas do OpenFreeMap repintadas nas cores da ÆTHER (igual ao mapa do cliente)
  const pintar = (m) => {
    const cor = (id, prop, valor) => { if (m.getLayer(id)) { try { m.setPaintProperty(id, prop, valor); } catch (e) { /* ignora */ } } };
    m.getStyle().layers.forEach(({ id, type }) => {
      if (/^poi_|one_way|shield|building-3d|natural_earth|airport|hatching/.test(id)) { if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none'); return; }
      if (type === 'background') return cor(id, 'background-color', '#f4f0e8');
      if (type === 'fill') {
        if (/water/.test(id)) return cor(id, 'fill-color', '#cdd8dd');
        if (/park|grass|wood|wetland|pitch|cemetery/.test(id)) return cor(id, 'fill-color', '#e1e4d3');
        if (/building/.test(id)) return cor(id, 'fill-color', '#e7e0d3');
        return cor(id, 'fill-color', '#ebe5d9');
      }
      if (type === 'line') {
        if (/waterway/.test(id)) return cor(id, 'line-color', '#cdd8dd');
        if (/boundary/.test(id)) return cor(id, 'line-color', '#c8bda8');
        const borda = /casing/.test(id);
        if (/motorway|trunk_primary/.test(id)) return cor(id, 'line-color', borda ? '#b8954f' : '#d7b56c');
        if (/secondary_tertiary/.test(id)) return cor(id, 'line-color', borda ? '#dcc896' : '#f1e3bd');
        if (/road|bridge|tunnel/.test(id)) return cor(id, 'line-color', borda ? '#e2d9c8' : '#ffffff');
      }
      if (type === 'symbol') {
        cor(id, 'text-color', /label_(city|state|country)/.test(id) ? '#141312' : '#3b3631');
        cor(id, 'text-halo-color', '#f7f3ea');
      }
    });
  };

  const pino = (tipo, rotulo) => {
    const el = document.createElement('div');
    el.className = `ad-pino ad-pino--${tipo}`;
    el.innerHTML = `<span></span>${rotulo ? `<em>${escapar(rotulo)}</em>` : ''}`;
    return el;
  };

  let mapaAtual = null;
  const fechar = () => { if (mapaAtual) { mapaAtual.remove(); mapaAtual = null; } };

  /** Desenha o mapa do pedido dentro de "caixa"; escreve a legenda em "legenda" */
  async function desenhar(caixa, legenda, p) {
    fechar();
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
      if (!document.contains(caixa)) return;
      if (!destino && !origem) { caixa.parentElement.hidden = true; return; }
      const mapa = new ml.Map({
        container: caixa, style: 'https://tiles.openfreemap.org/styles/liberty', center: destino || origem, zoom: 4.5,
        attributionControl: false, dragRotate: false, pitchWithRotate: false
      });
      mapaAtual = mapa;
      mapa.addControl(new ml.AttributionControl({ compact: true }), 'bottom-left');
      mapa.on('load', () => {
        if (mapaAtual !== mapa) return;
        pintar(mapa);
        const agora = atual || origem;
        if (origem && agora && agora !== origem) {
          mapa.addSource('feito', { type: 'geojson', data: linha(curva(origem, agora)) });
          mapa.addLayer({ id: 'feito-borda', type: 'line', source: 'feito', paint: { 'line-color': '#ffffff', 'line-width': 8 }, layout: { 'line-cap': 'round' } });
          mapa.addLayer({ id: 'feito', type: 'line', source: 'feito', paint: { 'line-color': '#b48a45', 'line-width': 4.5 }, layout: { 'line-cap': 'round' } });
        }
        if (agora && destino && !entregue) {
          mapa.addSource('falta', { type: 'geojson', data: linha(curva(agora, destino)) });
          mapa.addLayer({ id: 'falta', type: 'line', source: 'falta', paint: { 'line-color': '#141312', 'line-width': 2.5, 'line-opacity': 0.6, 'line-dasharray': [1.2, 1.8] }, layout: { 'line-cap': 'round' } });
        }
        caixa.classList.add('pronto');
      });
      if (origem && (atual || !entregue)) new ml.Marker({ element: pino('origem', atual ? '' : origemEv.cidade) }).setLngLat(origem).addTo(mapa);
      if (atual && !entregue) new ml.Marker({ element: pino('atual', atualEv.cidade) }).setLngLat(atual).addTo(mapa);
      if (destino) new ml.Marker({ element: pino(entregue ? 'entregue' : 'destino', ent.cidade), anchor: 'bottom' }).setLngLat(destino).addTo(mapa);
      const pontos = [origem, atual, destino].filter(Boolean);
      if (entregue && destino) mapa.jumpTo({ center: destino, zoom: 13 });
      else if (pontos.length > 1) {
        const b = new ml.LngLatBounds(pontos[0], pontos[0]);
        pontos.forEach((pt) => b.extend(pt));
        mapa.fitBounds(b, { padding: 60, maxZoom: 12, duration: 0 });
      } else mapa.jumpTo({ center: destino || origem, zoom: 11 });
      setTimeout(() => { if (mapaAtual === mapa) mapa.resize(); }, 120);
      legenda.textContent = !comCidade.length
        ? `Ainda sem envio. Quando você registrar o envio (com a cidade de saída), o cliente vê o caminho até ${ent.cidade || 'o endereço'}.`
        : entregue ? `Entregue em ${ent.cidade}/${ent.uf}.`
          : `Última localização: ${(atualEv || origemEv).cidade}/${(atualEv || origemEv).uf || ''} (por cidade).`;
    } catch (e) {
      if (caixa.parentElement) caixa.parentElement.hidden = true;
    }
  }

  window.ADM.mapa = { desenhar, fechar };
})();
