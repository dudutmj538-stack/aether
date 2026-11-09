/* =========================================================
   ÆTHER — Catálogo principal
   Usado pela loja (js/script.js) e pelo servidor (api/, para conferir
   os preços do Pix). Os modelos extras ficam em js/catalogo-extra.js.
   Cada linha: [nome, cor, cor em hex, preço, preço antigo (ou null), fotos, descrição da foto, grupo]
   ========================================================= */
window.CATALOGO_BASE = (function () {
  'use strict';
  /** Lista de fotos numeradas: img/produtos/<slug>-1.jpg ... <slug>-n.jpg */
  const fotosDe = (slug, n) => Array.from({ length: n }, (_, i) => `img/produtos/${slug}-${i + 1}.jpg`);

  return {
    // Fotos de exemplo (Ricardo Almeida) — trocar pelas fotos próprias antes de publicar
    'Ternos': [
      ['Terno Alfaiataria Super 120s Preto', 'Preto', '#141414', 11529, null, fotosDe('terno-120s-preto', 11), 'Homem de terno alfaiataria super 120s preto com colete', 'novo'],
      ['Terno Alfaiataria Super 120s Azul-marinho', 'Azul-marinho', '#1c2640', 11529, null, fotosDe('terno-120s-azul', 12), 'Homem de terno alfaiataria super 120s azul-marinho', 'mais'],
      ['Terno Alfaiataria Super 120s Cinza', 'Cinza', '#77767a', 11529, null, fotosDe('terno-120s-cinza', 11), 'Homem de terno alfaiataria super 120s cinza com colete', 'mais'],
      ['Terno Alfaiataria Super 120s Chumbo', 'Chumbo', '#3d3e42', 11529, null, fotosDe('terno-120s-chumbo', 14), 'Homem de terno alfaiataria super 120s chumbo com colete', 'novo']
    ],
    'Blazers': [
      ['Blazer Live Liso Preto', 'Preto', '#1a1a1a', 6049, null, fotosDe('blazer-live-preto', 6), 'Homem de blazer live liso preto', 'novo'],
      ['Blazer Live Liso Azul-marinho', 'Azul-marinho', '#1f2a44', 6049, null, fotosDe('blazer-live-azul', 6), 'Homem de blazer live liso azul-marinho', 'novo'],
      ['Blazer Live Liso Cinza', 'Cinza', '#7c7a7d', 6049, null, fotosDe('blazer-live-cinza', 5), 'Homem de blazer live liso cinza', 'mais'],
      ['Blazer Live Liso Cinza Claro', 'Cinza claro', '#c9c9cc', 6049, null, fotosDe('blazer-live-cinza-claro', 6), 'Homem de blazer live liso cinza claro', 'mais']
    ],
    'Camisas Sociais': [
      ['Camisa Social Austin Branco', 'Branco', '#f4f4f2', 1389, null, fotosDe('camisa-austin-branco', 4), 'Homem de camisa social manga longa Austin branca', 'mais'],
      ['Camisa Social Austin Azul Claro', 'Azul claro', '#c9d4ec', 1389, null, fotosDe('camisa-austin-azul-claro', 4), 'Homem de camisa social manga longa Austin azul claro', 'mais'],
      ['Camisa Social Austin Azul Céu', 'Azul céu', '#8fb3e3', 1389, null, fotosDe('camisa-austin-azul-ceu', 5), 'Homem de camisa social manga longa Austin azul céu', ''],
      ['Camisa Social Austin Azul Royal', 'Azul royal', '#5a68c4', 1389, null, fotosDe('camisa-austin-azul-royal', 4), 'Homem de camisa social manga longa Austin azul royal', ''],
      ['Camisa Social Austin Azul-marinho', 'Azul-marinho', '#2b2f5a', 1389, null, fotosDe('camisa-austin-azul-marinho', 5), 'Homem de camisa social manga longa Austin azul-marinho', ''],
      ['Camisa Social Austin Preto', 'Preto', '#1a1d26', 1389, null, fotosDe('camisa-austin-preto', 4), 'Homem de camisa social manga longa Austin preta', 'mais'],
      ['Camisa Social Austin Cinza Claro', 'Cinza claro', '#bfc0c8', 1389, null, fotosDe('camisa-austin-cinza-claro', 5), 'Homem de camisa social manga longa Austin cinza claro', ''],
      ['Camisa Social Austin Cinza', 'Cinza', '#7d7e85', 1389, null, fotosDe('camisa-austin-cinza', 5), 'Homem de camisa social manga longa Austin cinza', ''],
      ['Camisa Social Austin Rosa Claro', 'Rosa claro', '#f3e9ea', 1389, null, fotosDe('camisa-austin-rosa-claro', 4), 'Homem de camisa social manga longa Austin rosa claro', ''],
      ['Camisa Social Austin Rosa', 'Rosa', '#e8d2d9', 1389, null, fotosDe('camisa-austin-rosa', 5), 'Homem de camisa social manga longa Austin rosa', ''],
      ['Camisa Social Austin Bege', 'Bege', '#e4e1d3', 1389, null, fotosDe('camisa-austin-bege', 4), 'Homem de camisa social manga longa Austin bege', ''],
      ['Camisa Social Austin Verde Sálvia', 'Verde sálvia', '#9db0a2', 1389, null, fotosDe('camisa-austin-verde-salvia', 5), 'Homem de camisa social manga longa Austin verde sálvia', 'novo'],
      ['Camisa Social Austin Verde Oliva', 'Verde oliva', '#6e6a24', 1389, null, fotosDe('camisa-austin-verde-oliva', 5), 'Homem de camisa social manga longa Austin verde oliva', 'novo'],
      ['Camisa Social Austin Terracota', 'Terracota', '#8a4f3e', 1389, null, fotosDe('camisa-austin-terracota', 5), 'Homem de camisa social manga longa Austin terracota', 'novo'],
      ['Camisa Social Austin Caramelo', 'Caramelo', '#a87d64', 1389, null, fotosDe('camisa-austin-caramelo', 5), 'Homem de camisa social manga longa Austin caramelo', ''],
      ['Camisa Social Austin Taupe', 'Taupe', '#857e74', 1389, null, fotosDe('camisa-austin-taupe', 4), 'Homem de camisa social manga longa Austin taupe', ''],
      ['Camisa Social Austin Café', 'Café', '#4a3a36', 1389, null, fotosDe('camisa-austin-cafe', 5), 'Homem de camisa social manga longa Austin café', ''],
      ['Camisa Social Austin Ameixa', 'Ameixa', '#4a3c45', 1389, null, fotosDe('camisa-austin-ameixa', 4), 'Homem de camisa social manga longa Austin ameixa', '']
    ],
    'Calças Sociais': [
      ['Calça Tailor Air Cós Invertido Super 120s Preto', 'Preto', '#141414', 2789, null, fotosDe('calca-cos-invertido-preto', 6), 'Homem de calça social cós invertido preta', 'mais'],
      ['Calça Tailor Air Cós Invertido Super 120s Cinza', 'Cinza', '#7a7a80', 2789, null, fotosDe('calca-cos-invertido-cinza', 5), 'Homem de calça social cós invertido cinza', ''],
      ['Calça Tailor Air Cós Invertido Super 120s Chumbo', 'Chumbo', '#45474d', 2789, null, fotosDe('calca-cos-invertido-chumbo', 5), 'Homem de calça social cós invertido chumbo', '']
    ],
    'Sapatos Sociais': [
      ['Sapato Oxford Recorte Preto', 'Preto', '#141414', 2139, null, fotosDe('sapato-oxford-preto', 4), 'Sapato oxford recorte de couro preto', 'mais'],
      ['Sapato Oxford Recorte Marrom', 'Marrom', '#3e2a22', 2139, null, fotosDe('sapato-oxford-marrom', 4), 'Sapato oxford recorte de couro marrom', '']
    ],
    'Gravatas': [
      ['Gravata de Seda Preto', 'Preto', '#141414', 1019, null, fotosDe('gravata-seda-preto', 3), 'Gravata de seda preta', 'mais'],
      ['Gravata de Seda Branco', 'Branco', '#ece8df', 1019, null, fotosDe('gravata-seda-branco', 4), 'Gravata de seda branca com estampa de folhagens', ''],
      ['Gravata de Seda Bege', 'Bege', '#e3d6b8', 1019, null, fotosDe('gravata-seda-bege', 3), 'Gravata de seda bege', ''],
      ['Gravata de Seda Prata', 'Prata', '#c4c4c2', 1019, null, fotosDe('gravata-seda-prata', 4), 'Gravata de seda prata', ''],
      ['Gravata de Seda Cinza', 'Cinza', '#4a4b4e', 1019, null, fotosDe('gravata-seda-cinza', 4), 'Gravata de seda cinza', ''],
      ['Gravata de Seda Roxo', 'Roxo', '#8a4a8c', 1019, null, fotosDe('gravata-seda-roxo', 4), 'Gravata de seda roxa', 'novo'],
      ['Gravata de Seda Azul Petróleo', 'Azul petróleo', '#1d4f5c', 1019, null, fotosDe('gravata-seda-azul', 4), 'Gravata de seda azul petróleo', 'novo']
    ],
    'Cintos': [
      ['Cinto Monocromático em Couro Liso Preto', 'Preto', '#141414', 959, null, fotosDe('cinto-couro-liso-preto', 2), 'Cinto de couro liso preto com fivela monocromática', ''],
      ['Cinto Monocromático em Couro Liso Marrom', 'Marrom', '#3a2e28', 959, null, fotosDe('cinto-couro-liso-marrom', 2), 'Cinto de couro liso marrom com fivela monocromática', '']
    ],
    'Lenços de Bolso': [
      ['Lenço Cerimonial Branco Texturizado', 'Branco texturizado', '#efeee9', 629, null, fotosDe('lenco-cerimonial-texturizado', 3), 'Lenço de bolso cerimonial branco texturizado', ''],
      ['Lenço Cerimonial Branco Liso', 'Branco liso', '#fafafa', 629, null, fotosDe('lenco-cerimonial-liso', 3), 'Lenço de bolso cerimonial branco liso', '']
    ],
    'Sobretudos': [
      ['Casaco Ardow Liso Preto', 'Preto', '#141414', 8309, null, fotosDe('casaco-ardow-preto', 6), 'Homem de casaco sobretudo Ardow preto', 'novo'],
      ['Casaco Ardow Liso Camelo', 'Camelo', '#c49a72', 8309, null, fotosDe('casaco-ardow-marrom', 6), 'Homem de casaco sobretudo Ardow camelo', 'novo']
    ],
    'Cabans': [
      ['Caban Curto Preto', 'Preto', '#141414', 3419, null, fotosDe('caban-curto-preto', 6), 'Homem de caban curto preto', 'novo'],
      ['Caban Curto Cinza', 'Cinza', '#7d7e82', 3419, null, fotosDe('caban-curto-cinza', 5), 'Homem de caban curto cinza', ''],
      ['Caban Curto Azul', 'Azul', '#26324f', 3419, null, fotosDe('caban-curto-azul', 6), 'Homem de caban curto azul', ''],
      ['Caban Curto Marrom', 'Marrom', '#6b4a36', 3419, null, fotosDe('caban-curto-marrom', 5), 'Homem de caban curto marrom', ''],
      ['Caban Curto Verde', 'Verde', '#4f5a3c', 3419, null, fotosDe('caban-curto-verde', 6), 'Homem de caban curto verde', '']
    ],
    'Jaquetas': [
      ['Jaqueta Barra Regulador Preto', 'Preto', '#141414', 3069, null, fotosDe('jaqueta-regulador-preto', 6), 'Homem de jaqueta barra regulador preta', 'novo'],
      ['Jaqueta Barra Regulador Branco', 'Branco', '#f4f4f2', 3069, null, fotosDe('jaqueta-regulador-branco', 6), 'Homem de jaqueta barra regulador branca', '']
    ],
    'Tricôs': [
      ['Polo Manga Curta Tricô Preto', 'Preto', '#141414', 2519, null, fotosDe('trico-polo-preto', 5), 'Homem de polo manga curta de tricô preta', 'mais'],
      ['Polo Manga Curta Tricô Cinza', 'Cinza', '#8a8a8e', 2519, null, fotosDe('trico-polo-cinza', 5), 'Homem de polo manga curta de tricô cinza', ''],
      ['Polo Manga Curta Tricô Azul', 'Azul', '#2b3a5c', 2519, null, fotosDe('trico-polo-azul', 4), 'Homem de polo manga curta de tricô azul', ''],
      ['Polo Manga Curta Tricô Marrom', 'Marrom', '#6b4a36', 2519, null, fotosDe('trico-polo-marrom', 5), 'Homem de polo manga curta de tricô marrom', '']
    ],
    'Moletons': [
      ['Moletom Casual Gola Média Preto', 'Preto', '#141414', 2499, null, fotosDe('moletom-gola-media-preto', 6), 'Homem de moletom gola média preto', ''],
      ['Moletom Casual Gola Média Cinza', 'Cinza', '#8a8a8e', 2499, null, fotosDe('moletom-gola-media-cinza', 5), 'Homem de moletom gola média cinza', ''],
      ['Moletom Casual Gola Média Azul', 'Azul', '#2b3a5c', 2499, null, fotosDe('moletom-gola-media-azul', 5), 'Homem de moletom gola média azul', ''],
      ['Moletom Casual Gola Média Verde', 'Verde', '#4f5a3c', 2499, null, fotosDe('moletom-gola-media-verde', 5), 'Homem de moletom gola média verde', ''],
      ['Moletom Casual Gola Média Marrom', 'Marrom', '#6b4a36', 2499, null, fotosDe('moletom-gola-media-marrom', 5), 'Homem de moletom gola média marrom', '']
    ],
    'Polos': [
      ['Camisa Polo Interloque Preto', 'Preto', '#141414', 849, null, fotosDe('polo-interloque-preto', 5), 'Homem de camisa polo interloque preta', 'mais'],
      ['Camisa Polo Interloque Branco', 'Branco', '#f4f4f2', 849, null, fotosDe('polo-interloque-branco', 4), 'Homem de camisa polo interloque branca', 'mais'],
      ['Camisa Polo Interloque Cinza', 'Cinza', '#8a8a8e', 849, null, fotosDe('polo-interloque-cinza', 6), 'Homem de camisa polo interloque cinza', ''],
      ['Camisa Polo Interloque Azul', 'Azul', '#2b3a5c', 849, null, fotosDe('polo-interloque-azul', 4), 'Homem de camisa polo interloque azul', ''],
      ['Camisa Polo Interloque Verde', 'Verde', '#4f6a4c', 849, null, fotosDe('polo-interloque-verde', 5), 'Homem de camisa polo interloque verde', ''],
      ['Camisa Polo Interloque Roxo', 'Roxo', '#6a4a7c', 849, null, fotosDe('polo-interloque-roxo', 4), 'Homem de camisa polo interloque roxa', ''],
      ['Camisa Polo Interloque Marrom', 'Marrom', '#6b4a36', 849, null, fotosDe('polo-interloque-marrom', 5), 'Homem de camisa polo interloque marrom', ''],
      ['Camisa Polo Interloque Vermelho', 'Vermelho', '#9c2f2f', 849, null, fotosDe('polo-interloque-vermelho', 5), 'Homem de camisa polo interloque vermelha', ''],
      ['Camisa Polo Interloque Laranja', 'Laranja', '#d07a3a', 849, null, fotosDe('polo-interloque-laranja', 5), 'Homem de camisa polo interloque laranja', ''],
      ['Camisa Polo Interloque Bege', 'Bege', '#d9cdb4', 849, null, fotosDe('polo-interloque-bege', 4), 'Homem de camisa polo interloque bege', ''],
      ['Camisa Polo Interloque Rosa', 'Rosa', '#e5c4cc', 849, null, fotosDe('polo-interloque-rosa', 6), 'Homem de camisa polo interloque rosa', '']
    ],
    'Camisetas': [
      ['Camiseta Pima Gola Cruzada Branco', 'Branco', '#f4f4f2', 719, null, fotosDe('camiseta-gola-cruzada-branco', 4), 'Homem de camiseta pima gola cruzada branca', 'mais'],
      ['Camiseta Pima Gola Cruzada Preto', 'Preto', '#141414', 719, null, fotosDe('camiseta-gola-cruzada-preto', 4), 'Homem de camiseta pima gola cruzada preta', 'mais'],
      ['Camiseta Pima Gola Cruzada Cinza', 'Cinza', '#8a8a8e', 719, null, fotosDe('camiseta-gola-cruzada-cinza', 4), 'Homem de camiseta pima gola cruzada cinza', ''],
      ['Camiseta Pima Gola Cruzada Azul', 'Azul', '#2b3a5c', 719, null, fotosDe('camiseta-gola-cruzada-azul', 4), 'Homem de camiseta pima gola cruzada azul', ''],
      ['Camiseta Pima Gola Cruzada Verde', 'Verde', '#4f6a4c', 719, null, fotosDe('camiseta-gola-cruzada-verde', 4), 'Homem de camiseta pima gola cruzada verde', ''],
      ['Camiseta Pima Gola Cruzada Marrom', 'Marrom', '#6b4a36', 719, null, fotosDe('camiseta-gola-cruzada-marrom', 4), 'Homem de camiseta pima gola cruzada marrom', ''],
      ['Camiseta Pima Gola Cruzada Roxo', 'Roxo', '#6a4a7c', 719, null, fotosDe('camiseta-gola-cruzada-roxo', 4), 'Homem de camiseta pima gola cruzada roxa', ''],
      ['Camiseta Pima Gola Cruzada Lilás', 'Lilás', '#b7a3c9', 719, null, fotosDe('camiseta-gola-cruzada-lilas', 4), 'Homem de camiseta pima gola cruzada lilás', ''],
      ['Camiseta Pima Gola Cruzada Rosa', 'Rosa', '#e5c4cc', 719, null, fotosDe('camiseta-gola-cruzada-rosa', 4), 'Homem de camiseta pima gola cruzada rosa', ''],
      ['Camiseta Pima Gola Cruzada Laranja', 'Laranja', '#d07a3a', 719, null, fotosDe('camiseta-gola-cruzada-laranja', 4), 'Homem de camiseta pima gola cruzada laranja', '']
    ],
    'Jeans': [
      ['Calça Jeans Black Stone Fit Preto', 'Preto', '#141414', 1649, null, fotosDe('jeans-black-stone-preto', 5), 'Homem de calça jeans black stone preta', 'mais'],
      ['Calça Jeans Slim Color Azul', 'Azul', '#3a4f78', 1449, null, fotosDe('jeans-slim-color-azul', 5), 'Homem de calça jeans slim color azul', ''],
      ['Calça Jeans Slim Color Cinza', 'Cinza', '#7d7e82', 1449, null, fotosDe('jeans-slim-color-cinza', 5), 'Homem de calça jeans slim color cinza', ''],
      ['Calça Jeans Slim Color Bege', 'Bege', '#d9cdb4', 1449, null, fotosDe('jeans-slim-color-bege', 5), 'Homem de calça jeans slim color bege', ''],
      ['Calça Jeans Slim Color Verde', 'Verde', '#4f5a3c', 1449, null, fotosDe('jeans-slim-color-verde', 5), 'Homem de calça jeans slim color verde', ''],
      ['Calça Jeans Slim Color Marrom', 'Marrom', '#6b4a36', 1449, null, fotosDe('jeans-slim-color-marrom', 2), 'Calça jeans slim color marrom', '']
    ],
    'Bermudas': [
      ['Bermuda de Live Pespontada Branco', 'Branco', '#f4f4f2', 1819, null, fotosDe('bermuda-live-branco', 5), 'Homem de bermuda de live pespontada branca', 'novo'],
      ['Bermuda de Live Pespontada Preto', 'Preto', '#141414', 1819, null, fotosDe('bermuda-live-preto', 5), 'Homem de bermuda de live pespontada preta', ''],
      ['Bermuda de Live Pespontada Cinza', 'Cinza', '#8a8a8e', 1819, null, fotosDe('bermuda-live-cinza', 5), 'Homem de bermuda de live pespontada cinza', ''],
      ['Bermuda de Live Pespontada Azul', 'Azul', '#2b3a5c', 1819, null, fotosDe('bermuda-live-azul', 5), 'Homem de bermuda de live pespontada azul', ''],
      ['Bermuda de Live Pespontada Bege', 'Bege', '#d9cdb4', 1819, null, fotosDe('bermuda-live-bege', 5), 'Homem de bermuda de live pespontada bege', ''],
      ['Bermuda de Live Pespontada Verde', 'Verde', '#4f6a4c', 1819, null, fotosDe('bermuda-live-verde', 4), 'Homem de bermuda de live pespontada verde', ''],
      ['Bermuda de Live Pespontada Marrom', 'Marrom', '#6b4a36', 1819, null, fotosDe('bermuda-live-marrom', 5), 'Homem de bermuda de live pespontada marrom', ''],
      ['Bermuda de Live Pespontada Rosa', 'Rosa', '#e5c4cc', 1819, null, fotosDe('bermuda-live-rosa', 5), 'Homem de bermuda de live pespontada rosa', '']
    ],
    'Shorts': [
      ['Short Live Liso Branco', 'Branco', '#f4f4f2', 1819, null, fotosDe('short-live-branco', 5), 'Homem de short live liso branco', 'novo'],
      ['Short Live Liso Verde', 'Verde', '#4f6a4c', 1819, null, fotosDe('short-live-verde', 5), 'Homem de short live liso verde', '']
    ],
    'Mocassins': [
      ['Mocassim Social Comfy Sola Couro Preto', 'Preto', '#141414', 2139, null, fotosDe('mocassim-comfy-preto', 4), 'Mocassim social comfy de couro preto', 'mais'],
      ['Mocassim Social Comfy Sola Couro Marrom', 'Marrom', '#4a3022', 2139, null, fotosDe('mocassim-comfy-marrom', 4), 'Mocassim social comfy de couro marrom', ''],
      ['Mocassim Social Comfy Sola Couro Cinza', 'Cinza', '#6e6e70', 2139, null, fotosDe('mocassim-comfy-cinza', 4), 'Mocassim social comfy de couro cinza', ''],
      ['Mocassim Social Comfy Sola Couro Cedro', 'Cedro', '#8a5a3a', 2139, null, fotosDe('mocassim-comfy-cedro', 4), 'Mocassim social comfy de couro cor cedro', '']
    ],
    'Botas': [
      ['Bota Chelsea Sola Block Preto', 'Preto', '#141414', 2399, null, fotosDe('bota-chelsea-preto', 4), 'Bota chelsea sola block de couro preta', 'novo'],
      ['Bota Chelsea Sola Block Marrom', 'Marrom', '#4a3022', 2399, null, fotosDe('bota-chelsea-marrom', 4), 'Bota chelsea sola block de couro marrom', '']
    ],
    'Tênis': [
      ['Tênis Floater Costura Lateral Branco', 'Branco', '#f4f4f2', 1789, null, fotosDe('tenis-floater-branco', 4), 'Tênis floater de couro branco', 'mais'],
      ['Tênis Floater Costura Lateral Preto', 'Preto', '#141414', 1789, null, fotosDe('tenis-floater-preto', 4), 'Tênis floater de couro preto', ''],
      ['Tênis Floater Costura Lateral Cinza', 'Cinza', '#8a8a8e', 1789, null, fotosDe('tenis-floater-cinza', 4), 'Tênis floater de couro cinza', ''],
      ['Tênis Floater Costura Lateral Marrom', 'Marrom', '#6b4a36', 1789, null, fotosDe('tenis-floater-marrom', 4), 'Tênis floater de couro marrom', '']
    ],
    'Sandálias': [
      ['Sandália de Couro de Tiras Preto', 'Preto', '#141414', 1789, null, fotosDe('sandalia-tiras-preto', 4), 'Sandália de couro de tiras preta', '']
    ]
  };
})();
