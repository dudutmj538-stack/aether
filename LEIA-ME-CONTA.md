# ÆTHER: como ligar o login (Supabase)

O site já tem as telas prontas: entrar, criar conta, entrar com Google, confirmar e-mail, esqueci a senha, completar cadastro e Minha conta. Enquanto o Supabase não estiver ligado, elas funcionam como **demonstração**: os formulários validam os campos, mas não criam contas.

Siga os passos na ordem. Tudo é gratuito, sem cartão.

---

## 1. Criar o projeto no Supabase

1. Crie uma conta em **supabase.com** e clique em **New project**.
2. Dê o nome `aether`, crie uma senha forte para o banco (guarde-a) e escolha a região **South America (São Paulo)**.
3. Espere o projeto ficar pronto (1 a 2 minutos).

## 2. Criar as tabelas

1. No menu da esquerda, abra **SQL Editor → New query**.
2. Copie todo o conteúdo do arquivo `supabase/schema.sql`, cole e clique em **Run**.

## 3. Ligar o site ao projeto

1. Vá em **Project Settings → API de dados** e copie o **Project URL**.
2. Vá em **Project Settings → Chaves de API** e copie a **Chave publicável** (`sb_publishable_...`). Nunca copie a chave secreta (`sb_secret_...`).
3. Cole os dois em `js/config-supabase.js`:

```js
window.AETHER_SUPABASE = {
  url: 'https://SEU-ID.supabase.co',
  chavePublica: 'eyJ...'
};
```

> Nunca coloque a chave **service_role** no site.

## 4. Endereços do site

Em **Authentication → URL Configuration**:

- **Site URL**: o endereço do seu site, por exemplo `https://www.seusite.com.br`.
- **Redirect URLs**: adicione `https://www.seusite.com.br/index.html` e, para testar no computador, `http://localhost:5179/index.html`.

## 5. Login por e-mail

Em **Authentication → Sign In / Providers → Email**:

- deixe **Enable Email provider** ligado;
- ligue **Confirm email**, para o cliente receber o e-mail de confirmação do cadastro;
- em **Minimum password length**, coloque **8**.

## 6. Envio de e-mails (Resend)

Sem isso, o Supabase só envia poucos e-mails por hora, e apenas para os membros da sua equipe.

1. Crie uma conta em **resend.com**.
2. Em **Domains**, adicione o domínio do seu site e configure os registros de DNS que o Resend mostrar, no lugar onde você comprou o domínio.
3. Em **API Keys**, crie uma chave e copie.
4. No Supabase, vá em **Authentication → Emails → SMTP Settings**, ligue **Enable custom SMTP** e preencha:
   - Host: `smtp.resend.com`
   - Port: `465`
   - Username: `resend`
   - Password: a chave do Resend
   - Sender email: `contato@seudominio.com.br` (do domínio verificado)
   - Sender name: `ÆTHER`

## 7. Visual dos e-mails de confirmação e de senha

Em **Authentication → Emails → Templates**:

- **Confirm signup**: assunto `Confirme seu cadastro na ÆTHER`. Cole o conteúdo de `supabase/emails/confirmar-cadastro.html`.
- **Reset password**: assunto `Redefina sua senha da ÆTHER`. Cole o conteúdo de `supabase/emails/redefinir-senha.html`.

Troque, nos dois arquivos, a razão social, o CNPJ e o endereço que estão entre colchetes.

## 8. Entrar com Google

1. Acesse **console.cloud.google.com** e crie um projeto `ÆTHER`.
2. Em **APIs e serviços → Tela de consentimento OAuth**, escolha **Externo** e preencha:
   - nome do app: `ÆTHER`;
   - e-mail de suporte;
   - domínio autorizado: o seu domínio;
   - link da política de privacidade: `https://www.seusite.com.br/politica-de-privacidade.html`;
   - link dos termos de uso: `https://www.seusite.com.br/termos-de-uso.html`.
3. Em **Credenciais → Criar credenciais → ID do cliente OAuth**, escolha **Aplicativo da Web** e preencha:
   - **Origens JavaScript autorizadas**: `https://www.seusite.com.br` (e `http://localhost:5179` para testar);
   - **URIs de redirecionamento autorizados**: `https://SEU-ID.supabase.co/auth/v1/callback`.
4. Copie o **ID do cliente** e a **chave secreta**.
5. No Supabase, vá em **Authentication → Sign In / Providers → Google**, ligue o Google e cole os dois.

Quem entra com o Google pela primeira vez vê a tela **Complete seu cadastro**, para aceitar os termos e, se quiser, informar a data de nascimento.

## 9. E-mail de boas-vindas e de aniversário (funções)

Precisa do Node instalado (você já tem). Abra o terminal na pasta do site.

1. Preencha a razão social, o CNPJ, o endereço e o e-mail em `supabase/functions/_shared/email.ts`.
2. Troque `seu-projeto` pelo ID do seu projeto em `supabase/config.toml`.
3. Rode, um de cada vez:

```bash
npx supabase login
```

```bash
npx supabase link --project-ref SEU-ID
```

```bash
npx supabase secrets set RESEND_API_KEY=sua-chave-do-resend EMAIL_REMETENTE="ÆTHER <contato@seudominio.com.br>" SITE_URL=https://www.seusite.com.br CRON_SECRET=invente-uma-senha-longa-aqui
```

```bash
npx supabase functions deploy boas-vindas --use-api
```

```bash
npx supabase functions deploy aniversarios --use-api
```

## 10. Agendar o e-mail de aniversário (todo dia às 9h)

1. Abra `supabase/agendamento.sql` e troque:
   - `<ID-DO-PROJETO>` pelo ID do seu projeto;
   - `<A-MESMA-CRON_SECRET-DA-FUNCAO>` pela mesma senha que você usou em `CRON_SECRET`.
2. No Supabase, abra **SQL Editor → New query**, cole e clique em **Run**.

Se precisar rodar de novo, apague antes os segredos antigos em **Project Settings → Vault**.

## 11. Minhas compras e rastreio

1. No Supabase, abra **SQL Editor → New query**, cole o conteúdo de `supabase/pedidos.sql` e clique em **Run**.
2. Pronto. Os pedidos feitos por clientes **logados** passam a ficar na tabela **pedidos**, e o cliente acompanha tudo em **Carrinho → Minhas compras**.

**Para atualizar a situação de um pedido** (o cliente vê na hora): no **SQL Editor**, rode uma linha por vez, trocando o número do pedido.

```sql
select atualizar_pedido('#AE12345678', 'pago', 'Pagamento confirmado');
```

```sql
select atualizar_pedido('#AE12345678', 'separacao', 'Pedido em separação', 'São Paulo', 'SP');
```

```sql
select atualizar_pedido('#AE12345678', 'enviado', 'Pedido enviado', 'São Paulo', 'SP', 'Correios', 'AB123456789BR');
```

```sql
select atualizar_pedido('#AE12345678', 'em_transito', 'Em trânsito', 'Curitiba', 'PR');
```

```sql
select atualizar_pedido('#AE12345678', 'saiu_entrega', 'Saiu para entrega', 'Curitiba', 'PR');
```

```sql
select atualizar_pedido('#AE12345678', 'entregue', 'Pedido entregue', 'Curitiba', 'PR');
```

- A **cidade** e o **UF** que você informar aparecem no mapa do cliente (o ponto dourado mostra onde o pedido está).
- Só informe cidades reais por onde o pedido passou. O mapa nunca inventa posição.
- Para cancelar: `select atualizar_pedido('#AE12345678', 'cancelado', 'Pedido cancelado a pedido do cliente');`

**Importante antes de vender de verdade:** hoje o pedido é criado pelo próprio site no checkout de demonstração. Com um processador de pagamento de verdade, o pedido deve ser criado (ou confirmado) pelo servidor, quando o pagamento for aprovado. Assim ninguém consegue alterar o valor pelo navegador. O próximo passo natural é ligar o rastreio direto na transportadora (Melhor Envio ou Correios), que atualiza o mapa sozinha.

---

## Como funciona para o cliente

| O que o cliente faz | O que acontece |
|---|---|
| Cria conta com e-mail | Recebe o e-mail **Confirme seu cadastro**. Ao clicar, a conta é ativada, o site abre em Minha conta e chega o e-mail **Seu cadastro foi concluído**. |
| Entra com Google | Aceita os termos na tela **Complete seu cadastro** e recebe o e-mail **Seu cadastro foi concluído**. |
| Esquece a senha | Clica em **Esqueci minha senha**, recebe o link, volta ao site e cria uma senha nova. |
| Informa a data de nascimento | No dia do aniversário, às 9h, recebe **Feliz aniversário, Nome!**. Pode desligar em Minha conta ou pelo link no próprio e-mail. |
| Quer sair da loja | Em **Minha conta → Excluir minha conta**, a conta é apagada na hora. |

## Regras que já estão no site

- Conta só para maiores de 18 anos. A data de nascimento é **opcional** e serve só para o aniversário. Se o cliente informar uma data de menor de idade, o cadastro é recusado.
- O aceite dos termos é obrigatório e fica gravado no banco (tabela `registros_consentimento`), com data, versão e texto exibido.
- As ofertas por e-mail têm uma caixa separada, que vem **desmarcada**.
- A senha precisa de 8 caracteres, com letra e número. Ela fica criptografada no Supabase.
- O "esqueci a senha" não revela se o e-mail tem conta.
