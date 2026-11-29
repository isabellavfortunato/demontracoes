/* Botão discreto para voltar à página inicial das demonstrações.
   Fica preso na borda esquerda, no meio da altura da tela, quase transparente,
   e mostra a palavra "Demonstrações" só quando o mouse passa por cima. */
(function () {
  if (document.getElementById("voltar-demonstracoes")) return;
  var estilo = document.createElement("style");
  estilo.textContent =
    "#voltar-demonstracoes{position:fixed;left:0;top:50%;transform:translateY(-50%);z-index:2147483000;" +
    "display:flex;align-items:center;gap:6px;height:40px;padding:0 10px 0 7px;border-radius:0 20px 20px 0;" +
    "background:rgba(20,33,61,.82);color:#f2c44e;text-decoration:none;opacity:.35;" +
    "font:600 13px/1 system-ui,-apple-system,'Segoe UI',sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.18);" +
    "transition:opacity .2s ease;-webkit-tap-highlight-color:transparent}" +
    "#voltar-demonstracoes:hover,#voltar-demonstracoes:focus-visible{opacity:1;outline:none}" +
    "#voltar-demonstracoes svg{width:16px;height:16px;flex:none}" +
    "#voltar-demonstracoes span{max-width:0;overflow:hidden;white-space:nowrap;transition:max-width .25s ease}" +
    "#voltar-demonstracoes:hover span,#voltar-demonstracoes:focus-visible span{max-width:140px}" +
    "@media (prefers-reduced-motion:reduce){#voltar-demonstracoes,#voltar-demonstracoes span{transition:none}}" +
    "@media print{#voltar-demonstracoes{display:none}}";
  document.head.appendChild(estilo);
  var botao = document.createElement("a");
  botao.id = "voltar-demonstracoes";
  botao.href = "/";
  botao.title = "Voltar para as demonstrações";
  botao.setAttribute("aria-label", "Voltar para as demonstrações");
  botao.innerHTML =
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg><span>Demonstrações</span>';
  document.body.appendChild(botao);
})();
