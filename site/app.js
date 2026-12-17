// Moodômetro, página de apresentação. Sem dependências.
// 1. Botão do APK (dados em config.js)  2. Troca de tema  3. Entrada ao rolar
(function (d, w) {
  'use strict';
  var root = d.documentElement;
  var all = function (sel) { return [].slice.call(d.querySelectorAll(sel)); };
  var reduced = function () { try { return w.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  // 1. APK: só vira botão de verdade com um endereço que não seja de staging.
  var apk = (w.MOODOMETRO_SITE && w.MOODOMETRO_SITE.apk) || {};
  var url = String(apk.url || '').trim();
  var pronto = url !== '' && !/staging/i.test(url) && !/^http:/i.test(url);
  if (pronto) {
    var meta = [apk.versao ? 'Versão ' + apk.versao : '', apk.tamanho || ''].filter(Boolean).join(' · ');
    all('[data-apk-link]').forEach(function (a) { a.href = url; a.removeAttribute('aria-disabled'); });
    all('[data-apk-meta]').forEach(function (p) { p.textContent = meta || 'Arquivo para Android.'; });
    all('[data-apk-nota]').forEach(function (p) { p.textContent = (meta ? meta + ' · ' : '') + 'Android'; });
    root.classList.add('apk-ready');
  }

  // 2. Tema: repinta a página e troca as telas pelas do mesmo tema.
  var BG = { lavanda: '#f8f5ff', algodao: '#fff8f2', brisa: '#f3faf8', mocha: '#1e1e2e' };
  var src = function (tema, tela) { return 'img/telas/' + tema + '-' + tela + '.webp'; };
  var pedido = 0;

  function aplicar(tema) {
    root.setAttribute('data-theme', tema);
    var tc = d.querySelector('meta[name="theme-color"]');
    if (tc) tc.content = BG[tema];
    all('img[data-tela]').forEach(function (img) { img.src = src(tema, img.getAttribute('data-tela')); });
  }

  // Baixa antes as telas que já estão na página, pra troca não piscar. Não espera mais que 1,2 s.
  function preparar(tema) {
    var espera = all('img[data-tela]')
      .filter(function (img) { return img.complete && img.naturalWidth > 0; })
      .map(function (img) {
        var pre = new Image();
        pre.src = src(tema, img.getAttribute('data-tela'));
        return pre.decode ? pre.decode().catch(function () {}) : Promise.resolve();
      });
    return Promise.race([Promise.all(espera), new Promise(function (ok) { setTimeout(ok, 1200); })]);
  }

  function trocarTema(tema) {
    if (!BG.hasOwnProperty(tema)) return;
    try { localStorage.setItem('mm.site.theme', tema); } catch (e) {}
    var meu = ++pedido;
    preparar(tema).then(function () {
      if (meu !== pedido) return; // a pessoa já escolheu outro tema
      if (d.startViewTransition && !reduced()) d.startViewTransition(function () { aplicar(tema); });
      else aplicar(tema);
    });
  }

  all('input[name="tema"]').forEach(function (r) {
    r.addEventListener('change', function () { if (r.checked) trocarTema(r.value); });
  });

  // 3. Entrada ao rolar. O que já está na tela não anima.
  var alvos = all('.reveal');
  if ('IntersectionObserver' in w && !reduced() && alvos.length) {
    var alto = w.innerHeight || root.clientHeight;
    alvos.forEach(function (el) { if (el.getBoundingClientRect().top < alto) el.classList.add('is-in'); });
    root.classList.add('reveal-on');
    var io = new IntersectionObserver(function (itens) {
      itens.forEach(function (it) {
        if (it.isIntersecting) { it.target.classList.add('is-in'); io.unobserve(it.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    alvos.forEach(function (el) { if (!el.classList.contains('is-in')) io.observe(el); });
  }
})(document, window);
