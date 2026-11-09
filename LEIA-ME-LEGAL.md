# ÆTHER: checklist legal (LGPD e CDC)

Este arquivo é só para você e não aparece no site.

## 1. Preencha antes de publicar

Abra `js/legal.js` e troque os dados entre colchetes (eles aparecem no rodapé e em todas as políticas):

- razão social, CNPJ, endereço completo, telefone, WhatsApp e horário de atendimento;
- e-mail de contato e e-mail de privacidade (precisam existir e ser lidos);
- nome do encarregado de dados. Microempresas e empresas de pequeno porte podem não indicar um encarregado (Resolução CD/ANPD nº 2/2022), mas o canal de contato é obrigatório.

## 2. O que precisa de servidor (hoje é demonstração)

- **Registro do aceite:** hoje fica guardado no navegador do cliente (`aether_registro_aceites`). Para valer como prova, envie também para o seu servidor ou banco de dados, junto com o pedido: data e hora, versão dos termos, texto exibido, e-mail e número do pedido. Os pontos para isso estão em `js/legal.js` (`registrarAceite`) e `js/checkout.js` (`registrarAceites`).
- **Pagamento:** o checkout não cobra nada. Use um processador de pagamento (Mercado Pago, Pagar.me, Stripe etc.). Nunca guarde número de cartão ou CVV.
- **Formulários** de desistência, pedidos LGPD e descadastro: hoje abrem o e-mail do cliente já preenchido. O ideal é enviar para um servidor.
- **Frete:** os valores e prazos do checkout são exemplos. Troque pelos reais (Correios ou transportadora).
- **HTTPS:** publique o site com certificado HTTPS. A política diz que a conexão é criptografada.

## 3. E-mails de ofertas

- Só envie para quem marcou a caixa de ofertas no checkout (`concedido: true`).
- **Todo** e-mail de ofertas precisa ter, no rodapé, um link para descadastrar. Modelo:

```html
<p style="font-size:12px;color:#888">
  Você recebeu este e-mail porque aceitou receber ofertas da ÆTHER.
  <a href="https://SEU-SITE/privacidade.html#descadastro">Descadastrar</a> ·
  [Razão social] · CNPJ [00.000.000/0000-00] · [endereço]
</p>
```

- Quem descadastrar deve sair da lista na hora (guarde o e-mail numa lista de bloqueio).

## 4. Prazos de guarda dos dados

| Dado | Prazo |
|---|---|
| Dados do pedido (nome, CPF, e-mail, celular, endereço) | 5 anos após a compra |
| Notas fiscais | 5 anos |
| Registro de aceite e de consentimentos | 5 anos após a última compra ou a retirada do consentimento |
| Registros de acesso (IP, data e hora) | 6 meses (Marco Civil, art. 15) |
| E-mail de ofertas | até o descadastro (depois, só na lista de bloqueio) |
| Atendimento e pedidos LGPD | 5 anos |
| Cartão completo e CVV | nunca guardar |

## 5. Pedidos dos clientes sobre os dados

- Acesso simplificado: de imediato. Resposta completa: até **15 dias** (LGPD, art. 19).
- Confirme a identidade antes de entregar ou apagar dados (por exemplo, pelo e-mail usado na compra).
- Apague tudo o que não for obrigatório guardar. O que a lei obriga a guardar (nota fiscal) fica até o fim do prazo.

## 6. Plano para vazamento de dados (incidente de segurança)

1. Conter: trocar senhas e chaves, tirar do ar o que vazou, chamar quem cuida do site.
2. Avaliar: quais dados, de quantas pessoas, e se há risco ou dano relevante. Dados financeiros, CPF ou senhas costumam ser de risco.
3. Se houver risco ou dano relevante, **comunicar a ANPD e as pessoas afetadas em até 3 dias úteis** depois de saber do incidente (Resolução CD/ANPD nº 15/2024), pelo formulário em gov.br/anpd.
4. Registrar tudo (o que aconteceu, quando, o que foi feito) e guardar esse registro por pelo menos 5 anos.

## 7. Vendas (CDC e Decreto nº 7.962/2013)

- **Desistência em 7 dias** após o recebimento, com reembolso integral, inclusive do frete. O estorno no cartão deve ser pedido à operadora imediatamente.
- Responda reclamações e cancelamentos em até **5 dias**.
- O total com frete aparece antes do pagamento, sem taxas escondidas. Não crie taxas novas sem mostrar antes.
- **Sem urgência ou escassez falsa:** o cronômetro de oferta, o “restam X unidades” e os tamanhos “esgotados” inventados foram removidos. Só volte a usar com estoque e prazos reais.
- **Sem avaliações falsas:** os depoimentos inventados foram removidos. Só publique avaliações reais de clientes.
- “De/Por” e promoções: só com preço anterior realmente praticado.
- Não há assinaturas. Se um dia houver, avise antes de cada renovação e permita cancelar pelo mesmo lugar onde a pessoa contratou.

## 8. Atenção: fotos e marcas de terceiros

As fotos dos produtos e alguns banners foram pegos do site da Ricardo Almeida **só como exemplo**. Elas têm direitos autorais. **Troque todas pelas suas fotos antes de publicar**, ou terá problema com a lei de direitos autorais (Lei nº 9.610/1998). Faça o mesmo com nomes de modelos copiados.

---

Este checklist ajuda, mas não substitui a revisão de um advogado.
