/* =========================================================
   ÆTHER — Painel: leitor de QR Code e código de barras
   - Câmera ao vivo ou foto tirada na hora.
   - Usa o leitor do próprio navegador (Chrome/Android) e, quando ele
     não existe (iPhone), o ZXing, carregado só na primeira leitura.
   ========================================================= */
(function () {
  'use strict';
  const { $, carregarScript, toast } = window.ADM;
  const ZXING = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';

  let detectorPromessa = null;
  /** Devolve uma função (canvas) → texto lido ou null */
  const obterDetector = () => {
    if (detectorPromessa) return detectorPromessa;
    detectorPromessa = (async () => {
      if ('BarcodeDetector' in window) {
        try {
          const suportados = await window.BarcodeDetector.getSupportedFormats();
          const formatos = ['qr_code', 'code_128', 'data_matrix', 'code_39', 'ean_13', 'itf'].filter((f) => suportados.includes(f));
          if (formatos.includes('qr_code')) {
            const d = new window.BarcodeDetector({ formats: formatos });
            return async (canvas) => {
              const r = await d.detect(canvas);
              return r && r[0] ? r[0].rawValue : null;
            };
          }
        } catch (e) { /* cai para o ZXing */ }
      }
      await carregarScript(ZXING);
      const Z = window.ZXing;
      const leitor = new Z.MultiFormatReader();
      const dicas = new Map();
      dicas.set(Z.DecodeHintType.TRY_HARDER, true);
      dicas.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.QR_CODE, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.DATA_MATRIX, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.ITF]);
      leitor.setHints(dicas);
      return async (canvas) => {
        try {
          const fonte = new Z.HTMLCanvasElementLuminanceSource(canvas);
          return leitor.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(fonte))).getText();
        } catch (e) {
          return null;
        }
      };
    })().catch((e) => { detectorPromessa = null; throw e; });
    return detectorPromessa;
  };

  /** Lê um código de uma foto (arquivo) */
  const lerFoto = async (arquivo) => {
    const detectar = await obterDetector();
    const url = URL.createObjectURL(arquivo);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = url;
      });
      // Tenta em tamanhos diferentes (foto muito grande ou muito pequena atrapalha a leitura)
      for (const maximo of [1400, 2200, 900]) {
        const escala = Math.min(1, maximo / Math.max(img.width, img.height));
        const largura = Math.round(img.width * escala);
        const altura = Math.round(img.height * escala);
        // Borda branca em volta: códigos colados na beira da foto também são lidos
        const margem = Math.round(Math.max(largura, altura) * 0.08);
        const c = document.createElement('canvas');
        c.width = largura + margem * 2;
        c.height = altura + margem * 2;
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, margem, margem, largura, altura);
        const texto = await detectar(c);
        if (texto) return texto;
      }
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  /* ─────────── Câmera ao vivo ─────────── */
  let fluxo = null;
  let rodando = false;
  let resolverAtual = null;
  let aceitarAtual = (t) => t;
  let recusadoAtual = '';

  const parar = () => {
    rodando = false;
    if (fluxo) { fluxo.getTracks().forEach((t) => t.stop()); fluxo = null; }
    const v = $('#ad-camera-video');
    v.srcObject = null;
    $('#ad-camera').hidden = true;
    document.documentElement.classList.remove('ad-travado-camera');
  };
  const terminar = (texto) => {
    parar();
    if (resolverAtual) { const r = resolverAtual; resolverAtual = null; r(texto); }
  };

  /**
   * Abre a câmera e devolve o texto lido que passar em "aceitar" (ou null se fechar).
   * opcoes: { titulo, aceitar(texto) → valor ou null }
   */
  const ler = (opcoes = {}) => new Promise(async (resolve) => {
    if (resolverAtual) terminar(null);
    resolverAtual = resolve;
    const aceitar = opcoes.aceitar || ((t) => t);
    aceitarAtual = aceitar;
    recusadoAtual = opcoes.recusado || 'Esse código não é o esperado. Tente de novo.';
    $('#ad-camera-texto').textContent = opcoes.titulo || 'Aponte para o código';
    // "barra": código de barras — mira larga; "ambos": QR Code (mira quadrada) e código de barras; senão, só QR Code
    const barra = opcoes.formato === 'barra';
    const ambos = opcoes.formato === 'ambos';
    $('.ad-camera__mira').classList.toggle('ad-camera__mira--barra', barra);
    $('#ad-camera').hidden = false;
    document.documentElement.classList.add('ad-travado-camera');
    window.ADM.icones();

    let detectar;
    try {
      detectar = await obterDetector();
    } catch (e) {
      toast('Não foi possível ligar o leitor. Use "Usar foto" ou digite o código.', 'erro', 5000);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      $('#ad-camera-texto').textContent = 'Câmera indisponível aqui: toque em "Usar foto".';
      return;
    }
    try {
      fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) {
      $('#ad-camera-texto').textContent = 'Sem permissão para a câmera: toque em "Usar foto".';
      return;
    }
    if (!resolverAtual) { parar(); return; } // fechou enquanto pedia permissão
    const video = $('#ad-camera-video');
    video.srcObject = fluxo;
    try { await video.play(); } catch (e) { /* alguns navegadores tocam sozinhos */ }
    rodando = true;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    // Recortes que se alternam a cada quadro. Código de barras é comprido: precisa da
    // largura inteira (um recorte quadrado cortava as pontas e nada era lido).
    const quadrado = (w, h) => { const l = Math.min(w, h) * 0.8; return [(w - l) / 2, (h - l) / 2, l, l]; };
    const recortes = barra
      ? [(w, h) => [0, h * 0.3, w, h * 0.4], (w, h) => [0, 0, w, h], (w, h) => [0, h * 0.2, w, h * 0.6]]
      : ambos
        ? [quadrado, (w, h) => [0, 0, w, h], (w, h) => [0, h * 0.3, w, h * 0.4]]
        : [quadrado, (w, h) => [0, 0, w, h]];
    let vez = 0;
    const quadro = async () => {
      if (!rodando) return;
      if (video.videoWidth) {
        const [sx, sy, sw, sh] = recortes[vez % recortes.length](video.videoWidth, video.videoHeight);
        vez += 1;
        // Imagens muito grandes deixam a leitura lenta (código de barras precisa de um pouco mais de detalhe)
        const escala = Math.min(1, (barra || ambos ? 1600 : 1280) / sw);
        canvas.width = Math.round(sw * escala);
        canvas.height = Math.round(sh * escala);
        ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        let texto = null;
        try { texto = await detectar(canvas); } catch (e) { texto = null; }
        if (texto) {
          const valor = aceitar(texto);
          if (valor) { if (navigator.vibrate) navigator.vibrate(60); terminar(valor); return; }
          $('#ad-camera-texto').textContent = opcoes.recusado || 'Esse código não é o esperado. Tente de novo.';
        }
      }
      setTimeout(quadro, 220);
    };
    quadro();
  });

  // Botões da tela da câmera
  document.addEventListener('DOMContentLoaded', () => {
    $('#ad-camera-fechar').addEventListener('click', () => terminar(null));
    $('#ad-camera-foto').addEventListener('change', async (e) => {
      const arquivo = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!arquivo || !resolverAtual) return;
      $('#ad-camera-texto').textContent = 'Lendo a foto…';
      const texto = await lerFoto(arquivo).catch(() => null);
      if (!resolverAtual) return;
      if (!texto) { $('#ad-camera-texto').textContent = 'Não achei um código nessa foto. Tente mais perto e com luz.'; return; }
      const valor = aceitarAtual(texto);
      if (!valor) { $('#ad-camera-texto').textContent = recusadoAtual; return; }
      terminar(valor);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#ad-camera').hidden) terminar(null); });
  });

  /* ─────────── O que cada leitura aceita ─────────── */
  /** QR Code da etiqueta do pedido: ".../admin.html#pedido=AE12345678" ou só "AE12345678" */
  const numeroDoPedido = (texto) => {
    const m = /AE\d{6,12}/i.exec(String(texto || ''));
    return m ? `#${m[0].toUpperCase()}` : null;
  };
  /** Código de rastreio: Correios (AA123456789BR) ou outro com letras/números */
  const codigoRastreio = (texto) => {
    const t = String(texto || '').toUpperCase();
    const correios = /[A-Z]{2}\d{9}[A-Z]{2}/.exec(t);
    if (correios) return correios[0];
    const limpo = t.replace(/[^A-Z0-9-]/g, '');
    return limpo.length >= 8 && limpo.length <= 40 ? limpo : null;
  };

  /**
   * QR Code da etiqueta da ÆTHER: ".../admin.html#pedido=AE12345678&transp=Correios&rastreio=AB123456789BR&cidade=São Paulo&uf=SP"
   * Devolve { numero, transportadora, codigo, cidade, uf } (os que vierem) ou null se não for a nossa etiqueta.
   */
  const dadosDaEtiqueta = (texto) => {
    const t = String(texto || '');
    const i = t.indexOf('#pedido=');
    if (i < 0) return null;
    const params = new URLSearchParams(t.slice(i + 1));
    const numero = numeroDoPedido(params.get('pedido'));
    if (!numero) return null;
    const limpo = (v, max) => String(v || '').trim().slice(0, max);
    const codigo = params.get('rastreio') ? codigoRastreio(params.get('rastreio')) : null;
    const uf = limpo(params.get('uf'), 2).toUpperCase();
    return {
      numero,
      transportadora: limpo(params.get('transp'), 40) || null,
      codigo: codigo || null,
      cidade: limpo(params.get('cidade'), 60) || null,
      uf: /^[A-Z]{2}$/.test(uf) ? uf : null
    };
  };

  window.ADM.camera = { ler, lerFoto, numeroDoPedido, codigoRastreio, dadosDaEtiqueta };
})();
