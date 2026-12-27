/* A aparência escolhida vale antes de a página pintar, sem piscar. As
   chaves são as da biblioteca (nd.tema, nd.texto, nd.base), as mesmas do
   SOMA; depois disso quem cuida é o NRO.tema. */
(function (r) {
  try {
    var t = localStorage.getItem('nd.tema') || 'claro', x = localStorage.getItem('nd.texto'), b = localStorage.getItem('nd.base');
    r.dataset.tema = t === 'sistema' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro') : t;
    if (x) r.dataset.texto = x;
    if (b) r.dataset.base = b;
  } catch (e) { r.dataset.tema = 'claro'; }
})(document.documentElement);
