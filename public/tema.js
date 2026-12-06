/* O tema escolhido vale antes de a página pintar, sem piscar (a mesma
   chave do SOMA: quem escolheu o claro no portal entra no claro aqui). */
try { if (localStorage.getItem('nd.tema') === 'claro') document.documentElement.dataset.tema = 'claro'; } catch (e) { /* sem armazenamento */ }
