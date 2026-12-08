// Selo "Demonstração com dados fictícios" e botão Restaurar exemplo, no topo da página.
(function () {
  if (document.getElementById('selo-demonstracao')) return;
  const estilo = document.createElement('style');
  estilo.textContent = '#selo-demonstracao{position:relative;z-index:99999;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 14px;padding:7px 14px;padding-top:calc(7px + env(safe-area-inset-top,0px));background:#14213d;color:#f2c44e;font:600 14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center}#selo-demonstracao button{border:1px solid #f2c44e;background:transparent;color:#f2c44e;border-radius:8px;min-height:32px;padding:0 12px;font:600 13px system-ui,-apple-system,sans-serif;cursor:pointer}#selo-demonstracao button:hover{background:#f2c44e;color:#14213d}';
  document.head.appendChild(estilo);
  const selo = document.createElement('div');
  selo.id = 'selo-demonstracao';
  selo.innerHTML = '<span>Demonstração com dados fictícios</span><button type="button">Restaurar exemplo</button>';
  selo.querySelector('button').addEventListener('click', () => { if (confirm('Restaurar o exemplo? Tudo o que você mudou nesta demonstração será desfeito.')) location.reload(); });
  const pôr = () => document.body.prepend(selo);
  if (document.body) pôr(); else document.addEventListener('DOMContentLoaded', pôr);
})();
