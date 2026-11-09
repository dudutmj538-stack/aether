/* =========================================================
   ÆTHER — Painel: entrar, conferir se é administrador e começar
   ========================================================= */
(function () {
  'use strict';
  const A = window.ADM;
  const { $, $$, sb, toast } = A;

  const mostrar = (qual) => {
    $('#ad-entrar').hidden = qual !== 'entrar';
    $('#ad-sem-acesso').hidden = qual !== 'sem-acesso';
    $('#ad-app').hidden = qual !== 'app';
    A.icones();
  };

  /** "#pedido=AE12345678" (link do QR Code da etiqueta) abre o pedido, pronto para o envio */
  const abrirPedidoDoEndereco = () => {
    const endereco = location.hash; // guardado antes: abrir o pedido reescreve o endereço
    const numero = A.camera.numeroDoPedido(endereco.startsWith('#pedido') ? endereco : '');
    if (!numero) return false;
    A.vendas.definirFiltro('enviar');
    A.irPara('vendas');
    A.vendas.abrirParaEnvio(numero);
    // O QR também traz transportadora, rastreio, cidade e UF: já deixa o "Registrar envio" preenchido
    A.vendas.preencherEnvio(A.camera.dadosDaEtiqueta(endereco));
    return true;
  };

  let iniciado = false;
  let timerAtualizar = null;
  const atualizarTudo = async (avisar) => {
    const botao = $('#ad-atualizar');
    botao.classList.add('girando');
    await A.carregar();
    botao.classList.remove('girando');
    // Não redesenha por baixo de um formulário aberto (perderia o que foi digitado)
    if (!A.gavetaAberta()) A.redesenhar(); else A.atualizarContadores();
    if (avisar) toast('Dados atualizados', 'ok', 1600);
  };

  async function comecar(sessao) {
    if (!sessao) { mostrar('entrar'); return; }
    const { data: admin, error } = await sb.rpc('eh_admin');
    if (error || admin !== true) {
      $('#ad-sem-acesso-texto').textContent = error
        ? 'O painel ainda não foi ativado no banco de dados. Rode o arquivo supabase/admin.sql no Supabase.'
        : 'Este usuário não está autorizado a usar o painel.';
      mostrar('sem-acesso');
      return;
    }
    A.estado.usuario = sessao.user;
    $('#ad-conta').textContent = String(sessao.user.email || '').replace(/@aether-painel\.com$/, '');
    mostrar('app');
    if (iniciado) return;
    iniciado = true;
    await A.carregar();
    let tela = 'inicio';
    try { tela = sessionStorage.getItem('aether_admin_tela') || 'inicio'; } catch (e) { /* sem armazenamento */ }
    if (tela === 'enviar') { tela = 'vendas'; A.vendas.definirFiltro('enviar'); } // a antiga aba "Enviar" agora fica dentro de Vendas
    A.irPara(tela);
    A.atualizarContadores();
    abrirPedidoDoEndereco();
    // Atualiza sozinho a cada 60 s e ao voltar para a aba
    clearInterval(timerAtualizar);
    timerAtualizar = setInterval(() => { if (document.visibilityState === 'visible') atualizarTudo(false); }, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') atualizarTudo(false); });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    A.icones();
    if (!sb) {
      mostrar('sem-acesso');
      $('#ad-sem-acesso-texto').textContent = 'O Supabase não está configurado (js/config-supabase.js).';
      return;
    }

    // Entrar com usuário e senha. O usuário "adm" é a conta adm@aether-painel.com no Supabase
    // (o Supabase só aceita e-mail; o domínio é fictício e nenhum e-mail é enviado para ele).
    const DOMINIO_PAINEL = 'aether-painel.com';
    $('#ad-form-entrar').addEventListener('submit', async (e) => {
      e.preventDefault();
      const usuario = $('#ad-email').value.trim().toLowerCase();
      const senha = $('#ad-senha').value;
      const erro = $('#ad-entrar-erro');
      if (!usuario || !senha) { erro.textContent = 'Preencha usuário e senha.'; return; }
      erro.textContent = '';
      const email = usuario.includes('@') ? usuario : `${usuario}@${DOMINIO_PAINEL}`;
      const botao = $('button[type="submit"]', e.target);
      botao.disabled = true;
      const { error } = await sb.auth.signInWithPassword({ email, password: senha });
      botao.disabled = false;
      if (error) erro.textContent = /invalid/i.test(error.message) ? 'Usuário ou senha incorretos.' : error.message;
      else $('#ad-senha').value = '';
    });

    // Sair
    document.addEventListener('click', async (e) => {
      const alvo = e.target instanceof Element ? e.target : null;
      if (!alvo) return;
      if (alvo.closest('[data-sair]')) {
        await sb.auth.signOut();
        iniciado = false;
        clearInterval(timerAtualizar);
        mostrar('entrar');
        return;
      }
      const aba = alvo.closest('[data-tela]');
      if (aba) { A.fecharGaveta(); A.irPara(aba.dataset.tela); return; }
      const ir = alvo.closest('[data-ir-tela]');
      if (ir) {
        A.fecharGaveta();
        if (ir.dataset.filtroInicial && A.vendas) A.vendas.definirFiltro(ir.dataset.filtroInicial);
        A.irPara(ir.dataset.irTela);
        return;
      }
      if (alvo.closest('[data-fechar-gaveta]')) { A.fecharGaveta(); A.redesenhar(); return; }
      if (alvo.closest('#ad-atualizar')) atualizarTudo(true);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && A.gavetaAberta() && $('#ad-camera').hidden) { A.fecharGaveta(); A.redesenhar(); }
    });
    window.addEventListener('hashchange', () => { if (iniciado) abrirPedidoDoEndereco(); });

    // Login: a mesma sessão da loja
    sb.auth.onAuthStateChange((evento, sessao) => {
      setTimeout(() => {
        if (evento === 'SIGNED_OUT') { iniciado = false; mostrar('entrar'); return; }
        if (evento === 'SIGNED_IN' || evento === 'INITIAL_SESSION') comecar(sessao);
      }, 0);
    });
  });
})();
