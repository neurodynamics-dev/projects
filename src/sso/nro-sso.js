/* ============================================================
   NRO SSO · a sessão única da equipe

   Todos os aplicativos usam a mesma conta e a mesma sessão do
   Supabase. Este arquivo guarda essa sessão num cookie do domínio
   pai (neurodynamics.dev), para quem entrou num aplicativo já estar
   dentro dos outros, e para sair de um ser sair de todos.

   Como usar, num script clássico, depois da supabase-js:

     const sso = NROSSO.iniciar({ app: 'soma' });
     const sb = sso.sb;                      // o cliente de sempre
     const s = await sso.exigirSessao();     // sem sessão, vai para a entrada
     await sso.exigirNivel('aal2');          // antes de aprovar ou conceder
     await sso.sair();                       // sai de todos os aplicativos

   Como módulo: import NROSSO from './nro-sso.mjs'.

   O que mora no cookie é só o necessário para renovar a sessão: o
   token de acesso, o de renovação e a validade. Quem é a pessoa sai do
   próprio token. O token do Google (provider_token) nunca é guardado.

   A decisão, as ameaças e o plano de volta estão em _3.0/SSO.md.
   ============================================================ */
(function (raiz, fabrica) {
  const api = fabrica(raiz);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  raiz.NROSSO = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function (g) {
  'use strict';

  const VERSAO = '1.0.0';

  /* O interruptor. Em 'local', cada endereço guarda a sua sessão no próprio
     localStorage, na chave de sempre: nada muda para ninguém. Em 'cookie', a
     sessão é uma só para todos os subdomínios. Ligue quando TODAS as páginas
     da lista do _3.0/SSO.md usarem este arquivo: página de fora da lista não
     enxerga o cookie. Para voltar, ponha 'local' de novo: a sessão que estiver
     no cookie vem para o localStorage do primeiro aplicativo aberto. */
  const PADRAO = {
    url: 'https://rxzmkyjttzzpwtodqkve.supabase.co',
    chave: 'sb_publishable_MJFR-aaQqTS1BthxYJG2kg_5XGhs9wg',   // pública por desenho
    modo: 'local',
    nome: 'nro-sso',
    dominio: 'neurodynamics.dev',
    dias: 30,                 // sem usar por este tempo, o navegador esquece
    entrada: 'https://membro.neurodynamics.dev/auth/entrar/',
    /* a chave que a supabase-js usa sozinha: a sessão do portal até a 2.x */
    chaveLocal: 'sb-rxzmkyjttzzpwtodqkve-auth-token',
    /* de onde a sessão pode vir na primeira visita depois da troca. A do
       quiosque (nd.quiosque) fica de fora: é a conta do aparelho. */
    chavesAntigas: ['sb-rxzmkyjttzzpwtodqkve-auth-token', 'nd.projects.auth'],
    /* Para onde a entrada pode devolver a pessoa. Origem exata, nunca
       "qualquer subdomínio". O caminho mais específico vem antes. Aplicativo
       novo entra aqui no dia em que o endereço existir, não antes: endereço
       sem dono na lista é porta aberta. */
    destinos: [
      { chave:'conectar', nome:'solicitação de conexão', origem:'https://membro.neurodynamics.dev', caminho:'/oauth/consent/' },
      { chave:'labbio', nome:'LABBIO', origem:'https://membro.neurodynamics.dev', caminho:'/labbio/' },
      { chave:'soma', nome:'SOMA', origem:'https://membro.neurodynamics.dev', caminho:'/' },
      { chave:'projects', nome:'Projects', origem:'https://projects.neurodynamics.dev', caminho:'/' },
      { chave:'docs', nome:'Docs', origem:'https://docs.neurodynamics.dev', caminho:'/' },
      { chave:'studio', nome:'Studio', origem:'https://studio.neurodynamics.dev', caminho:'/' },
    ],
  };

  /* O navegador aceita 4096 bytes por cookie, contando o nome. O corte é o
     mesmo da biblioteca oficial (@supabase/ssr, 3180), com folga. */
  const CORTE = 3180;
  const MAX_PARTES = 6;
  /* as provas que contam como segunda etapa: a mesma lista de
     sessao_segunda_etapa_em(), no banco. O código de recuperação fica de fora:
     ele abre a porta para cadastrar outro aparelho, não para aprovar. */
  const FORTES = ['totp', 'phone', 'webauthn', 'mfa/totp', 'mfa/phone', 'mfa/webauthn'];

  /* ---------------- miudezas ---------------- */

  const agoraS = () => Math.floor(Date.now() / 1000);
  const doc = () => g.document;
  const lugar = () => g.location;

  const paraB64 = texto => {
    const b = new TextEncoder().encode(texto);
    let s = '';
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const deB64 = v => {
    const s = v.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
    return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
  };
  /** O conteúdo do token, sem conferir a assinatura: serve para desenhar a tela, nunca para autorizar. */
  function lerToken(token) {
    try { const c = JSON.parse(deB64(String(token).split('.')[1])); return c && c.sub ? c : null; } catch (_) { return null; }
  }

  /* localStorage pode estar fechado (navegação privada, política): aí vale a memória da aba */
  const memoria = new Map();
  const local = {
    ler(k) { try { const v = g.localStorage.getItem(k); return v == null ? (memoria.get(k) ?? null) : v; } catch (_) { return memoria.get(k) ?? null; } },
    por(k, v) { try { g.localStorage.setItem(k, v); memoria.delete(k); } catch (_) { memoria.set(k, v); } },
    tirar(k) { memoria.delete(k); try { g.localStorage.removeItem(k); } catch (_) { /* sem armazenamento */ } },
  };

  const ajustar = op => {
    const c = { ...PADRAO, ...(op || {}) };
    c.chavesAntigas = [...new Set([...PADRAO.chavesAntigas, ...((op && op.chavesAntigas) || [])])];
    c.destinos = [...((op && op.destinos) || []), ...PADRAO.destinos];
    return c;
  };

  /** O cookie só serve num endereço do domínio, em https. Em localhost, vale o localStorage. */
  function cabeCookie(c) {
    if (c.modo !== 'cookie') return false;
    const l = lugar();
    if (!l || !doc() || l.protocol !== 'https:') return false;
    return l.hostname === c.dominio || l.hostname.endsWith('.' + c.dominio);
  }

  /* ---------------- o cookie em partes ----------------
     Cada parte leva um carimbo e o total: <carimbo>.<total>.<dados>.
     Assim, quem lê no meio de uma escrita de outra aba percebe que as
     partes não são do mesmo jogo, espera e lê de novo. */

  const nomeReal = c => '__Secure-' + c.nome;

  function porCookie(c, nome, valor, segundos) {
    doc().cookie = `${nome}=${valor}; Domain=${c.dominio}; Path=/; Secure; SameSite=Lax`
      + (segundos == null ? '' : `; Max-Age=${segundos}`);
  }
  /** Apaga em todo domínio e caminho de onde este endereço enxerga o cookie. */
  function tirarCookie(c, nome, fundo) {
    porCookie(c, nome, '', 0);
    if (!fundo) return;
    const partes = lugar().pathname.split('/').filter(Boolean);
    const caminhos = ['/', ...partes.flatMap((_, i) => { const p = '/' + partes.slice(0, i + 1).join('/'); return [p, p + '/']; })];
    const rotulos = lugar().hostname.split('.');
    const dominios = [null];
    for (let i = 0; i < rotulos.length - 1; i++) dominios.push(rotulos.slice(i).join('.'));
    for (const p of caminhos) for (const d of dominios)
      doc().cookie = `${nome}=; Path=${p}; Secure; Max-Age=0` + (d ? `; Domain=${d}` : '');
  }
  /** O navegador guarda mesmo? Cookies bloqueados falham calados. */
  function guardaCookie(c) {
    const n = nomeReal(c) + '-prova';
    porCookie(c, n, '1', 60);
    const ok = doc().cookie.includes(n + '=1');
    tirarCookie(c, n);
    return ok;
  }
  function partesDoCookie(c) {
    const base = nomeReal(c) + '.', achadas = new Map();
    for (const par of doc().cookie.split('; ')) {
      const i = par.indexOf('=');
      const nome = par.slice(0, i);
      if (i < 0 || !nome.startsWith(base)) continue;
      const n = nome.slice(base.length);
      if (!/^\d$/.test(n)) continue;
      if (!achadas.has(+n)) achadas.set(+n, []);
      achadas.get(+n).push(par.slice(i + 1));
    }
    return achadas;
  }
  /** { estado: 'vazio' | 'ok' | 'partido', dados, carimbo } */
  function lerCookie(c) {
    const p = partesDoCookie(c);
    if (!p.size) return { estado:'vazio' };
    /* Dois cookies com o mesmo nome: um subdomínio pôs o dele por cima (a
       fixação de sessão clássica). Não se escolhe: apaga tudo e entra de novo. */
    if ([...p.values()].some(v => v.length > 1)) {
      for (const n of p.keys()) tirarCookie(c, `${nomeReal(c)}.${n}`, true);
      console.warn('[sso] cookie de sessão em duplicata: descartado.');
      return { estado:'vazio' };
    }
    const lidas = [...p.entries()].map(([n, [v]]) => { const m = /^([0-9a-z]+)\.(\d)\.(.*)$/.exec(v); return m && { n, carimbo:m[1], total:+m[2], dados:m[3] }; });
    const zero = lidas.find(x => x && x.n === 0);
    if (!zero) return { estado:'partido' };
    let tudo = '';
    for (let i = 0; i < zero.total; i++) {
      const x = lidas.find(y => y && y.n === i);
      if (!x || x.carimbo !== zero.carimbo) return { estado:'partido' };
      tudo += x.dados;
    }
    try { return { estado:'ok', dados:JSON.parse(deB64(tudo)), carimbo:zero.carimbo }; } catch (_) { return { estado:'partido' }; }
  }
  /** Devolve o carimbo gravado, ou null se não coube. Quando outro aplicativo
      escreve no mesmo instante, vale o último: os dois tokens são da mesma
      sessão. Se as partes dos dois se misturarem, espera um pouco e regrava. */
  async function gravarCookie(c, dados, marcar) {
    for (let i = 0; i < 4; i++) {
      const r = escreverCookie(c, dados);
      marcar(r.carimbo);
      if (r.estado !== 'misturado') return r.carimbo;
      await new Promise(f => setTimeout(f, 20 + Math.random() * 80));
      if (lerCookie(c).estado === 'ok') return r.carimbo;
    }
    return null;
  }
  function escreverCookie(c, dados) {
    const texto = paraB64(JSON.stringify(dados)), total = Math.ceil(texto.length / CORTE);
    if (total > MAX_PARTES) return { carimbo:null };
    const carimbo = (Date.now() % 1e9).toString(36) + Math.floor(Math.random() * 1296).toString(36);
    const segundos = dados.p === 0 ? null : c.dias * 86400;
    const base = nomeReal(c);
    /* a parte 0, que anuncia o jogo, vai por último */
    for (let i = total - 1; i >= 0; i--) porCookie(c, `${base}.${i}`, `${carimbo}.${total}.${texto.slice(i * CORTE, (i + 1) * CORTE)}`, segundos);
    for (const n of partesDoCookie(c).keys()) if (n >= total) tirarCookie(c, `${base}.${n}`);
    if (lerCookie(c).estado === 'ok') return { carimbo };
    const deOutro = [...partesDoCookie(c).values()].flat().some(v => !v.startsWith(carimbo + '.'));
    return deOutro ? { carimbo, estado:'misturado' } : { carimbo:null };
  }
  function apagarCookie(c) {
    for (const n of partesDoCookie(c).keys()) tirarCookie(c, `${nomeReal(c)}.${n}`, true);
  }

  /* ---------------- a sessão, compacta ----------------
     a: acesso, r: renovação, e: vence em, i: dura, f: segundas etapas,
     p: 0 quando o aparelho é de uso comum (o cookie morre com o
     navegador), d: quanto o relógio deste aparelho está fora do servidor */

  function compactar(s, antes, fora) {
    const mesmo = antes && antes.a === s.access_token;
    return {
      v: 1, a: s.access_token, r: s.refresh_token, e: s.expires_at, i: s.expires_in,
      f: ((s.user && s.user.factors) || (mesmo && antes.f) || []).map(x => ({ id:x.id, t:x.factor_type || x.t, s:x.status || x.s })),
      p: antes && antes.p === 0 ? 0 : 1,
      d: mesmo ? antes.d : fora || 0,
    };
  }
  function expandir(d) {
    if (!d || d.v !== 1) return null;
    const t = lerToken(d.a);
    if (!t) return null;
    return {
      access_token: d.a, refresh_token: d.r, expires_at: d.e, expires_in: d.i, token_type: 'bearer',
      user: {
        id: t.sub, aud: t.aud, role: t.role, email: t.email || '', phone: t.phone || '',
        app_metadata: t.app_metadata || {}, user_metadata: t.user_metadata || {}, is_anonymous: !!t.is_anonymous,
        identities: [], factors: (d.f || []).map(x => ({ id:x.id, factor_type:x.t, status:x.s })),
      },
    };
  }
  /** Num token que acabou de chegar, a emissão é o "agora" do servidor. */
  const foraDoRelogio = s => { const t = lerToken(s.access_token); return t && t.iat ? agoraS() - t.iat : 0; };
  const sessaoValida = s => !!s && typeof s === 'object' && !!s.access_token && !!s.refresh_token && 'expires_at' in s;
  const lerJson = v => { try { return JSON.parse(v); } catch (_) { return null; } };
  const semGoogle = s => { const x = { ...s }; delete x.provider_token; delete x.provider_refresh_token; return x; };

  /* ---------------- o armazém ----------------
     Tem a forma que a supabase-js pede (getItem, setItem, removeItem) e
     decide onde cada coisa mora: a sessão, no cookie; o resto (o verificador
     do PKCE), no localStorage deste endereço, que é onde ele é usado. */

  function armazem(op) {
    const c = op && op.__pronto ? op : { ...ajustar(op), __pronto:true };
    let noCookie = cabeCookie(c) && guardaCookie(c);
    const chave = noCookie ? c.nome : c.chaveLocal;
    let retida = null, retidaFora = 0;   // sessão nova esperando a segunda etapa (só na tela de entrada)
    let meuCarimbo = null;          // a última escrita feita por esta aba
    const marcar = v => { meuCarimbo = v; };
    let comum = false;              // aparelho de uso comum

    const saidaNome = nomeReal(c) + '-saida';
    const ultimaSaida = () => { const m = noCookie && doc().cookie.match(new RegExp('(?:^|; )' + saidaNome + '=(\\d+)')); return m ? +m[1] : 0; };

    /** Lê já, sem esperar. null quando não há sessão. */
    const cru = () => {
      if (noCookie) { const r = lerCookie(c); return r; }
      const s = lerJson(local.ler(chave));
      return sessaoValida(s) ? { estado:'ok', local:s } : { estado:'vazio' };
    };
    const abrir = r => r.estado !== 'ok' ? null : r.local || expandir(r.dados);
    const espera = ms => new Promise(f => setTimeout(f, ms));
    async function ler() {
      if (retida) return retida;
      let r = cru();
      for (let i = 0; r.estado === 'partido' && i < 5; i++) { await espera(30 * (i + 1)); r = cru(); }
      if (r.estado === 'partido') { apagarCookie(c); return null; }
      return abrir(r);
    }
    async function gravar(s, fora) {
      if (!noCookie) { local.por(chave, JSON.stringify(semGoogle(s))); return; }
      const antes = lerCookie(c), d = compactar(s, antes.estado === 'ok' ? antes.dados : null, fora);
      if (comum) d.p = 0;
      if (await gravarCookie(c, d, marcar)) return;
      semCookie(s);
    }
    /* uma sessão que não cabe em cookie: este aplicativo segue sozinho, com
       ela no próprio localStorage, e tenta de novo na próxima carga */
    function semCookie(s) {
      console.warn('[sso] a sessão não coube no cookie: ela vale só neste endereço.');
      apagarCookie(c); noCookie = false; local.por(chave, JSON.stringify(semGoogle(s)));
    }
    /* a mudança acontece antes da primeira leitura da supabase-js: não espera nada */
    function gravarJa(s) {
      const r = escreverCookie(c, compactar(s, null, 0));
      if (r.carimbo) meuCarimbo = r.carimbo; else semCookie(s);
    }
    const idDaSessao = s => (s && lerToken(s.access_token) || {}).session_id;

    const loja = {
      isServer: false,
      get modo() { return noCookie ? 'cookie' : 'local'; },
      chave,
      async getItem(k) {
        if (k !== chave) return local.ler(k);
        const s = await ler();
        return s ? JSON.stringify(s) : null;
      },
      async setItem(k, v) {
        if (k !== chave) return local.por(k, v);
        const s = lerJson(v);
        if (!sessaoValida(s)) return;
        /* na entrada, a sessão nova espera a segunda etapa. A que já estava
           no cookie, renovada, segue direto: guardar duas cópias do mesmo
           token de renovação faria o servidor encerrar as duas. */
        if (c.reter) { const la = abrir(cru()); if (!la || idDaSessao(la) !== idDaSessao(s)) { retida = semGoogle(s); retidaFora = foraDoRelogio(s); return; } retida = null; }
        await gravar(s, foraDoRelogio(s));
      },
      async removeItem(k) {
        if (k !== chave) return local.tirar(k);
        if (retida) { retida = null; return; }
        meuCarimbo = null;
        if (noCookie) apagarCookie(c); else local.tirar(chave);
      },
      /** Sem esperar: { estado, sessao, meu } */
      agora() { const r = cru(); return { estado:r.estado, sessao:retida || abrir(r), meu: noCookie ? r.carimbo === meuCarimbo : false }; },
      ler,
      /** A diferença do relógio deste aparelho para o do servidor, em segundos. */
      relogio() { const r = noCookie ? lerCookie(c) : null; return r && r.estado === 'ok' ? r.dados.d || 0 : 0; },
      /** Entrega ao cookie a sessão que esperava a segunda etapa. */
      async soltar() { if (retida) { const s = retida; retida = null; await gravar(s, retidaFora); } },
      get retendo() { return !!retida; },
      /** Aparelho de uso comum: a sessão termina quando o navegador fecha. */
      async usoComum(sim) {
        comum = !!sim;
        if (!noCookie) return;
        const r = lerCookie(c);
        if (r.estado === 'ok') { r.dados.p = comum ? 0 : 1; await gravarCookie(c, r.dados, marcar); }
      },
      /** Marca a hora da saída, para uma sessão antiga de outro aplicativo não voltar sozinha. */
      marcarSaida() { if (noCookie) porCookie(c, saidaNome, String(agoraS()), c.dias * 86400); },
      limparAntigas() { for (const k of new Set([chave, ...c.chavesAntigas])) if (noCookie || k !== chave) local.tirar(k); },
    };
    migrar(c, loja, { gravarJa, abrir, cru, ultimaSaida, noCookie });
    return loja;
  }

  /* ---------------- a mudança de casa ----------------
     A primeira visita depois da troca leva para o cookie a sessão que
     estava no localStorage. Ela é movida, não copiada: duas cópias do mesmo
     token de renovação seriam usadas em horas diferentes, e o servidor
     encerra a sessão quando vê isso. No lugar fica só o token de acesso, sem
     o de renovação, para uma aba aberta com a versão anterior continuar
     funcionando até ele vencer (no máximo uma hora). */
  function migrar(c, loja, { gravarJa, abrir, cru, ultimaSaida, noCookie }) {
    if (!lugar() || !doc()) return;
    if (!noCookie) {
      /* a volta: o cookie vem para o localStorage */
      if (c.modo === 'local' && cabeCookie({ ...c, modo:'cookie' })) {
        const r = lerCookie(c), s = abrir(r);
        if (s) { local.por(c.chaveLocal, JSON.stringify(s)); apagarCookie(c); }
      }
      return;
    }
    const r = cru();
    if (r.estado === 'partido') return;      // outro aplicativo está gravando agora: fica para a próxima carga
    const tem = abrir(r), saida = ultimaSaida();
    const antigas = [];
    for (const k of new Set([loja.chave, ...c.chavesAntigas])) {
      const s = lerJson(local.ler(k));
      if (!s) continue;
      const t = lerToken(s.access_token);
      if (!t || !s.refresh_token) { if (!s.expires_at || s.expires_at < agoraS() || !tem) local.tirar(k); continue; }
      antigas.push({ k, s, t });
    }
    if (!antigas.length) return;
    const candidatas = antigas.filter(x => (x.t.iat || 0) > saida).sort((a, b) => (b.s.expires_at || 0) - (a.s.expires_at || 0));
    const escolhida = tem ? null : candidatas[0];
    if (escolhida) gravarJa(escolhida.s);
    for (const x of antigas) {
      /* não coube no cookie e já mora na chave certa: fica onde está */
      if (x.k === loja.chave && loja.modo !== 'cookie') continue;
      if (x === escolhida) local.por(x.k, JSON.stringify({ ...semGoogle(x.s), refresh_token:'' }));
      else local.tirar(x.k);
    }
  }

  /* ---------------- para onde voltar ---------------- */

  /** O destino, se estiver na lista: { href, nome, chave, host }. Senão, null. */
  function destino(valor, op) {
    const c = op && op.__pronto ? op : ajustar(op);
    if (typeof valor !== 'string' || valor.length > 2000 || /[\u0000-\u0020\\\u007f]/.test(valor)) return null;
    let u; try { u = new URL(valor); } catch (_) { return null; }
    if (u.username || u.password) return null;
    const aqui = lugar();
    const emCasa = aqui && /^(localhost|127\.0\.0\.1)$/.test(aqui.hostname);
    const lista = c.destinos.map(d => emCasa && d.origem === 'https://membro.neurodynamics.dev' ? { ...d, origem:aqui.origin } : d);
    const d = lista.find(x => x.origem === u.origin && (u.pathname === x.caminho || u.pathname.startsWith(x.caminho)));
    if (!d) return null;
    /* a própria entrada não é destino: seria um laço */
    if (/^\/auth\/entrar(\/|$)/.test(u.pathname)) return null;
    /* o que é segredo de uma volta anterior não viaja junto */
    if (/(access_token|refresh_token|provider_token)=/.test(u.hash)) u.hash = '';
    for (const k of ['code', 'token_hash', 'error', 'error_code', 'error_description']) u.searchParams.delete(k);
    return { href:u.href, nome:d.nome, chave:d.chave, host:u.host };
  }

  function enderecoDaEntrada(voltarPara, extra, op) {
    const c = op && op.__pronto ? op : ajustar(op);
    const aqui = lugar(), emCasa = aqui && /^(localhost|127\.0\.0\.1)$/.test(aqui.hostname);
    const u = new URL(emCasa ? new URL(new URL(c.entrada).pathname, aqui.origin).href : c.entrada);
    const d = destino(voltarPara, c);
    if (d) u.searchParams.set('voltar', d.href);
    for (const [k, v] of Object.entries(extra || {})) if (v != null && v !== '') u.searchParams.set(k, String(v));
    return u.href;
  }

  /* ---------------- ligar: sessão, saída e nível ---------------- */

  const DESTE_APARELHO = 'local', DE_TODOS = 'global', DOS_OUTROS = 'others';

  /**
   * Liga a sincronização a um cliente que já existe.
   *   aoSair({ motivo })  a sessão acabou fora daqui: 'saiu' (outra aba ou outro
   *                       aplicativo) ou 'expirou' (o servidor encerrou).
   *                       Sem função, vai para a entrada.
   *   aoTrocar(sessao)    outra pessoa entrou neste navegador. Sem função, recarrega.
   *   aoEntrar(sessao)    alguém entrou em outro aplicativo. Sem função, recarrega.
   */
  function ligar(sb, loja, op) {
    const c = op && op.__pronto ? op : { ...ajustar(op), __pronto:true };
    const ir = c.navegar || ((href, troca) => troca ? lugar().replace(href) : lugar().assign(href));
    const foto = s => { const t = s && lerToken(s.access_token); return t ? { sub:t.sub, sid:t.session_id } : null; };
    let antes = foto(loja.agora().sessao), querSair = 0, partido = 0, parado = false;

    const irParaEntrada = (voltarPara, extra) => {
      const { troca = true, ...resto } = extra || {};
      ir(enderecoDaEntrada(voltarPara === undefined ? lugar().href : voltarPara, resto, c), troca);
    };
    const chamar = (fn, padrao, x) => { if (typeof fn === 'function') return fn(x); return padrao(x); };
    const acabou = motivo => chamar(c.aoSair, () => irParaEntrada(undefined, { motivo }), { motivo });

    async function conferir() {
      if (parado || querSair) return;
      const r = loja.agora();
      if (r.estado === 'partido' && !r.sessao) { if (partido++ < 5) setTimeout(conferir, 120); return; }
      partido = 0;
      const agora = foto(r.sessao), era = antes;
      if (!era && !agora) return;
      if (era && agora && era.sub === agora.sub) { antes = agora; return; }
      antes = agora;
      if (era && !agora) {
        /* a supabase-js só avisa as abas do mesmo endereço. Sair "deste
           aparelho" sem sessão guardada não vai à rede: só dispara o
           SIGNED_OUT para a tela que estiver ouvindo. */
        querSair++;
        try { await sb.auth.signOut({ scope:DESTE_APARELHO }); } catch (_) { /* a sessão já não existe */ } finally { querSair--; }
        acabou('saiu');
      } else if (r.meu) { /* fui eu */ }
      else if (!era) chamar(c.aoEntrar, () => lugar().reload(), r.sessao);
      else chamar(c.aoTrocar, () => lugar().reload(), r.sessao);
    }

    /* o cliente sabe das próprias mudanças antes do cookie: não é novidade */
    const sairOriginal = sb.auth.signOut.bind(sb.auth);
    sb.auth.signOut = async (...a) => { querSair++; try { return await sairOriginal(...a); } finally { antes = foto(loja.agora().sessao); querSair--; } };
    const ouvinte = sb.auth.onAuthStateChange((ev, s) => {
      if (ev === 'SIGNED_OUT') {
        if (querSair || !antes) { antes = null; return; }
        antes = null;
        /* outra aba deste endereço saiu, ou o servidor recusou a renovação. O
           aviso da outra aba pode chegar antes da mudança no localStorage. */
        const dizer = n => !loja.agora().sessao ? acabou('saiu') : n ? setTimeout(dizer, 60, n - 1) : acabou('expirou');
        setTimeout(dizer, 0, 5);
      } else if (s && !loja.retendo) antes = foto(s) || antes;
    });

    const desfazer = [];
    const ouvir = (alvo, ev, fn) => { if (!alvo || !alvo.addEventListener) return; alvo.addEventListener(ev, fn); desfazer.push(() => alvo.removeEventListener(ev, fn)); };
    const visivel = () => { if (!doc() || !doc().hidden) conferir(); };
    /* o evento de cookie atravessa os subdomínios (2025 em diante). Onde não
       há, a conferência por tempo, só com a aba à vista, faz o mesmo. */
    ouvir(g.cookieStore, 'change', e => { const n = nomeReal(c); if ([...(e.changed || []), ...(e.deleted || [])].some(x => String(x.name).startsWith(n))) conferir(); });
    ouvir(g, 'storage', e => { if (e.key === loja.chave || e.key === null) conferir(); });
    ouvir(g, 'focus', visivel); ouvir(g, 'pageshow', visivel); ouvir(doc(), 'visibilitychange', visivel);
    const relogio = setInterval(visivel, g.cookieStore ? 60000 : 4000);

    const nivelAgora = s => {
      const t = lerToken(s.access_token) || {};
      const quando = Math.max(0, ...((t.amr || []).filter(a => a && FORTES.includes(a.method)).map(a => a.timestamp || 0)));
      return { aal: t.aal || 'aal1', quando, idade: quando ? agoraS() - loja.relogio() - quando : Infinity };
    };

    const eu = {
      sb, loja, versao:VERSAO,
      /** A sessão, ou null. */
      sessao: () => loja.ler(),
      /** A sessão; sem ela, leva para a entrada e volta para esta tela. */
      async exigirSessao(voltarPara) {
        const { data } = await sb.auth.getSession();
        if (data && data.session) return data.session;
        irParaEntrada(voltarPara); return null;
      },
      /**
       * Exige a segunda etapa, feita há pouco. Confere antes de um ato crítico:
       * o banco confere de novo, esta função só evita o erro.
       *   { minutos: 15, ir: true, voltarPara }
       * Devolve { ok:true } ou { ok:false, motivo }, com motivo entre
       * 'sem_sessao', 'sem_segunda_etapa', 'falta_codigo' e 'codigo_antigo'.
       * Com ir:true (o padrão), leva para a entrada, que pede o código e volta.
       */
      async exigirNivel(nivel = 'aal2', { minutos = 15, ir:vai = true, voltarPara } = {}) {
        const s = await loja.ler();
        if (!s) { if (vai) irParaEntrada(voltarPara, { troca:false }); return { ok:false, motivo:'sem_sessao' }; }
        if (nivel === 'aal1') return { ok:true };
        const n = nivelAgora(s), tem = (s.user.factors || []).some(f => f.status === 'verified');
        if (n.aal === 'aal2' && (minutos == null || n.idade <= minutos * 60)) return { ok:true, vale_por: minutos == null ? null : Math.max(0, minutos * 60 - n.idade) };
        const motivo = n.aal === 'aal2' ? 'codigo_antigo' : tem ? 'falta_codigo' : 'sem_segunda_etapa';
        if (vai) irParaEntrada(voltarPara, { nivel, troca:false });
        return { ok:false, motivo };
      },
      /** Confere o código de seis dígitos sem sair da tela. { ok } ou { ok:false, motivo, erro }. */
      async confirmarCodigo(codigo) {
        const limpo = String(codigo || '').replace(/\D/g, '');
        if (limpo.length !== 6) return { ok:false, motivo:'incompleto' };
        const { data, error:e1 } = await sb.auth.mfa.listFactors();
        const f = data && (data.totp || [])[0];
        if (!f) return { ok:false, motivo: e1 ? 'falhou' : 'sem_segunda_etapa', erro:e1 };
        const { error } = await sb.auth.mfa.challengeAndVerify({ factorId:f.id, code:limpo });
        if (!error) return { ok:true };
        return { ok:false, motivo: error.status === 429 ? 'muitas_tentativas' : /invalid|expired/i.test(`${error.code} ${error.message}`) ? 'codigo_errado' : 'falhou', erro:error };
      },
      /**
       * Sai. onde: 'aqui' (este navegador, em todos os aplicativos), 'todos'
       * (todos os aparelhos e também os conectores de IA) ou 'outros'
       * (todos menos este). Com ir:false, não muda de tela.
       */
      async sair({ onde = 'aqui', ir:vai = true, voltarPara = null } = {}) {
        const alcance = { aqui:DESTE_APARELHO, todos:DE_TODOS, outros:DOS_OUTROS }[onde] || DESTE_APARELHO;
        let erro = null;
        try { ({ error:erro } = await sb.auth.signOut({ scope:alcance })); } catch (e) { erro = e; }
        if (alcance === DOS_OUTROS) return { ok:!erro, erro };
        /* sem rede, a saída global não limpa nada: sai daqui de todo jeito e diz que faltou o resto */
        if (erro) await sb.auth.signOut({ scope:DESTE_APARELHO }).catch(() => {});
        await loja.removeItem(loja.chave);
        loja.marcarSaida(); loja.limparAntigas(); antes = null;
        if (vai) irParaEntrada(voltarPara, { motivo:'tchau' });
        return { ok:!erro, erro };
      },
      irParaEntrada,
      destino: v => destino(v, c),
      nomeDoDestino: v => (destino(v, c) || {}).nome || null,
      conferir,
      desligar() { parado = true; clearInterval(relogio); desfazer.forEach(f => f()); ouvinte?.data?.subscription?.unsubscribe(); sb.auth.signOut = sairOriginal; },
    };
    return eu;
  }

  /** As opções de auth do createClient, com o armazém compartilhado. */
  function opcoesDeAuth(loja, op) {
    const o = op || {};
    return {
      storage: loja, storageKey: loja.chave, persistSession: true, autoRefreshToken: true,
      flowType: o.fluxo || 'pkce', detectSessionInUrl: o.lerEndereco !== false,
      experimental: { passkey:true, recoveryCodes:true },
    };
  }

  function montar(op) {
    const c = { ...ajustar(op), __pronto:true };
    const criar = c.criarCliente || (g.supabase && g.supabase.createClient);
    if (!criar) throw new Error('NROSSO: carregue a supabase-js antes, ou passe criarCliente.');
    const loja = armazem(c);
    return { c, loja, sb:criar(c.url, c.chave, { auth: opcoesDeAuth(loja, c) }) };
  }
  /** Tudo de uma vez: o armazém, o cliente e a sincronização. */
  function iniciar(op) { const { c, loja, sb } = montar(op); return ligar(sb, loja, c); }
  /** Só o cliente, com a sessão no lugar certo: para página avulsa que já cuida da própria tela. */
  const cliente = op => montar(op).sb;

  return {
    VERSAO, PADRAO, iniciar, cliente, ligar, armazem, opcoesDeAuth,
    destino: (v, op) => destino(v, op),
    enderecoDaEntrada: (v, extra, op) => enderecoDaEntrada(v, extra, op),
    irParaEntrada: (v, extra, op) => lugar().replace(enderecoDaEntrada(v === undefined ? lugar().href : v, extra, op)),
    lerToken,
  };
});
