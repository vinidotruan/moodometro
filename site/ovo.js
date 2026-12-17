// Easter egg pra quem é dev: um recado no console (F12) e um aviso ao apertar F11, os dois com o GitHub do autor.
// O F11 continua fazendo tela cheia. O webapp tem o mesmo, em src/app/core/easter-egg.ts: mudou aqui, muda lá.
(function (d) {
  'use strict';
  var GITHUB = 'https://github.com/vinidotruan';
  console.log(
    '%c  ●   ●\n  ╰───╯  %cOi, dev! Achou o Moodômetro por dentro.\n%cMe acha no GitHub: ' + GITHUB,
    'color:#8b5cf6;font:700 20px/1.2 monospace',
    'color:#8b5cf6;font:700 16px sans-serif',
    'font:14px sans-serif'
  );
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'F11' || e.repeat || d.getElementById('mm-ovo')) return;
    var box = d.createElement('div');
    box.id = 'mm-ovo';
    box.setAttribute('role', 'status');
    box.style.cssText =
      'position:fixed;z-index:30;left:50%;top:16px;transform:translateX(-50%);' +
      'width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;padding:12px 20px;border-radius:22px;' +
      'background:var(--mm-text);color:var(--mm-bg);font:700 14px/1.5 var(--mm-font-body);text-align:center';
    var link = d.createElement('a');
    link.href = GITHUB;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'github.com/vinidotruan';
    link.style.color = 'inherit';
    box.append('Oi, dev! Achou o easter egg. Me acha no GitHub: ', link);
    d.body.append(box);
    setTimeout(function () { box.remove(); }, 10000);
  });
})(document);
