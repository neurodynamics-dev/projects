/* Gera e2e/dados/demo.json, os dados do teste ponta a ponta.

   Monta o plano de demonstração (demo.sql) num PostgreSQL local, com a
   base do SOMA dos testes do portal (o banco pj_soma, que o
   db/testes/rodar.sh monta) e a migração do Projects, e exporta o que o
   app recebe do Supabase quando o Bruno Tavares (registro 11, supervisor
   do Équio) abre o Projects. O teste (e2e/mock.ts) serve isso no lugar
   do Supabase: roda sem rede, sem banco e sempre igual.

   Nas linhas "-- @calcular CÓDIGO REGISTRO" do demo.sql o cronograma é
   calculado aqui, com o motor do próprio app (src/lib/plano.ts), e
   gravado com pj_itens_salvar, como o app faria ao abrir o plano.

   Uso, da raiz do repositório (com PGHOST, PGPORT e PGUSER apontando
   para o servidor, como no db/testes/rodar.sh):
     node e2e/dados/gerar.mjs
   Só pessoas fictícias: as dos testes do portal. */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const raiz = fileURLToPath(new URL('../..', import.meta.url));
const BANCO = process.env.DEMO_BANCO || 'pj_demo';
const BASE = process.env.DEMO_BASE || 'pj_soma';
const QUEM = 11;

const sh = (cmd, args, input) => execFileSync(cmd, args, { input, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'] });
const psql = (sql) => sh('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', BANCO, '-f', '-'], sql);
const valor = (sql) => {
  const s = psql(sql).trim();
  return s ? JSON.parse(s) : null;
};
/** um texto dentro do SQL, sem escapar nada */
const literal = (s) => {
  let tag = 'x';
  while (s.includes(`$${tag}$`)) tag += 'x';
  return `$${tag}$${s}$${tag}$`;
};
/** uma leitura como alguém da equipe (as funções olham quem está logado) */
const como = (reg, sql) => valor(`select demo_rpc(${reg}, ${literal(sql)});`);

// 1. o banco: a base do SOMA, a migração e o roteiro
console.log(`Banco ${BANCO} a partir de ${BASE}…`);
sh('dropdb', ['--if-exists', BANCO]);
sh('createdb', ['-T', BASE, BANCO]);
// o que o banco carimbar com now() daqui em diante é da geração, não da demonstração
const GERACAO = Date.parse(valor('select to_jsonb(now())')) - 60_000;
psql(readFileSync(`${raiz}db/projects_1.0.0.sql`, 'utf8').replace(/^\\.*$/gm, ''));

const { module: plano } = await runnerImport(`${raiz}src/lib/plano.ts`);

function calcular(codigo, reg) {
  const dados = valor(`select demo_dados(${reg}, '${codigo}');`);
  if (dados?.status !== 'ok') throw new Error(`pj_plano_dados de ${codigo}: ${JSON.stringify(dados)}`);
  const { linhas, pc } = plano.planejar(dados, new Map());
  const conflitos = [...pc.resultado.itens.values()].filter(c => c.conflitos?.length || c.conflitos?.size);
  if (linhas.length) {
    const r = valor(`select demo_salvar(${reg}, ${literal(JSON.stringify({ plano_id: dados.plano.id, itens: linhas }))}::jsonb);`);
    if (r?.status !== 'ok') throw new Error(`pj_itens_salvar de ${codigo}: ${JSON.stringify(r)}`);
  }
  console.log(`  ${codigo}: ${linhas.length} itens recalculados, fim ${pc.resultado.fim}${conflitos.length ? `, ${conflitos.length} com conflito` : ''}`);
}

const roteiro = readFileSync(`${raiz}e2e/dados/demo.sql`, 'utf8');
let trecho = [];
const rodarTrecho = () => { if (trecho.join('').trim()) psql(trecho.join('\n')); trecho = []; };
for (const linha of roteiro.split('\n')) {
  const m = /^-- @calcular (\S+) (\d+)\s*$/.exec(linha);
  if (!m) { trecho.push(linha); continue; }
  rodarTrecho();
  calcular(m[1], Number(m[2]));
}
rodarTrecho();

// 2. o que o app lê, como o Bruno
console.log('Exportando…');
const uid = valor(`select to_jsonb(id) from perfis where registro = ${QUEM};`);
const planos = valor(`select jsonb_agg(jsonb_build_object('id', id, 'codigo', pj_plano_codigo(id)) order by pj_plano_codigo(id)) from pj_planos;`);
const ids = planos.map(p => `'${p.id}'`).join(',');
const itens = `(select atividade_id from pj_itens where plano_id in (${ids}))`;
const linhasDe = (sql) => valor(`select coalesce(jsonb_agg(x), '[]') from (${sql}) x;`);

const porPlano = (fn) => Object.fromEntries(planos.map(p => [p.id, como(QUEM, `select ${fn}('${p.id}')`)]));

// a carga, dia a dia, de todos (a ausência dos outros vem como o Bruno a vê: sem)
const carga = como(QUEM, `select coalesce(jsonb_agg(jsonb_build_array(registro, periodo, plano_id, plano_codigo,
    capacidade_h, ausente_h, engajado_h, alocado_h) order by registro, periodo, plano_codigo nulls first), '[]')
  from pj_carga('2026-09-28', '2027-07-31', 'dia', null)`);

const demo = {
  hoje: '2026-12-04',
  usuario: { id: uid, registro: QUEM, email: valor(`select to_jsonb(email) from perfis where registro = ${QUEM};`) },
  sessao: {
    conta_ativa: como(QUEM, 'select to_jsonb(conta_ativa())'),
    papeis: como(QUEM, 'select to_jsonb(papeis_atuais())'),
    perfil: valor(`select to_jsonb(x) from (select p.id, coalesce(p.nome, m.nome) as nome, p.email, p.papel, p.registro
                    from perfis p left join membros m on m.registro = p.registro where p.registro = ${QUEM}) x;`),
    membros: linhasDe('select registro, nome, cargo, departamento, status, grupos, gestor_registro, foto_url from membros order by nome'),
    grupos: linhasDe('select id, nome, prefixo, cor, ativo, ordem, chave, reservado from grupos order by ordem, nome'),
  },
  rpc: {
    pj_carteira: como(QUEM, 'select pj_carteira()'),
    pj_plano_dados: porPlano('pj_plano_dados'),
    pj_indicadores: porPlano('pj_indicadores'),
    pj_evm_serie: porPlano('pj_evm_serie'),
    posso_editar_atividade: como(QUEM, `select coalesce(jsonb_object_agg(id, posso_editar_atividade(id)), '{}') from atividades where id in ${itens}`),
  },
  carga,
  tabelas: {
    pj_config: linhasDe('select horas_fte, capacidade_padrao_h, horas_dia, moeda, url_base, null::numeric as taxa_padrao from pj_config'),
    pj_capacidades: linhasDe('select registro, desde, horas_semana, observacao from pj_capacidades order by registro, desde'),
    pj_engajamentos: linhasDe('select * from pj_engajamentos order by inicio, registro, pj_plano_codigo(plano_id)'),
    pj_riscos: linhasDe(`select * from pj_riscos where plano_id in (${ids}) order by numero`),
    pj_status: linhasDe(`select * from pj_status where plano_id in (${ids}) order by data desc`),
    pj_horas: linhasDe(`select * from pj_horas where plano_id in (${ids}) order by data, registro, criado_em`),
    pj_itens: linhasDe(`select i.* from pj_itens i join atividades a on a.id = i.atividade_id
                       where i.plano_id in (${ids}) order by pj_plano_codigo(i.plano_id), i.ordem, a.seq, a.codigo`),
    atividades_quadro: linhasDe(`select * from atividades_quadro where id in ${itens}
                                 or titulo in ('Revisar o artigo de filtragem adaptativa', 'Apresentação no seminário interno') order by codigo`),
    atividade_comentarios: linhasDe(`select * from atividade_comentarios where atividade_id in ${itens} order by criado_em`),
    atividade_log: linhasDe(`select * from atividade_log where atividade_id in ${itens} order by criado_em desc, id desc`),
    notificacoes: linhasDe(`select id, registro, tipo, titulo, corpo, href, lida, criado_em from notificacoes
                            where registro = ${QUEM} and id > (select aviso from demo_inicio) order by criado_em desc limit 40`),
  },
};

// 3. o mesmo arquivo a cada geração: os uuids (que o banco sorteia) viram uma sequência, na
// ordem em que aparecem; o carimbo de now() vira o instante da demonstração; e cada registro
// fica numa linha, para o diff mostrar o que mudou
const AGORA = '2026-12-04T15:00:00+00:00';
const RX_UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const RX_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const novos = new Map();
const uuid = (u) => {
  const k = u.toLowerCase();
  if (!novos.has(k)) novos.set(k, `00000000-0000-4000-a000-${String(novos.size + 1).padStart(12, '0')}`);
  return novos.get(k);
};
const texto = (v) => {
  // now() tem microssegundos; as horas do roteiro, não (e a geração pode ser no mesmo dia da demonstração)
  if (RX_HORA.test(v)) { const t = Date.parse(v); if ((t >= GERACAO && v.includes('.')) || t > Date.parse(AGORA)) return AGORA; }
  return v.replace(RX_UUID, uuid);
};
const estavel = (v) => {
  if (typeof v === 'string') return texto(v);
  if (Array.isArray(v)) return v.map(estavel);
  if (!v || typeof v !== 'object') return v;
  const o = Object.entries(v).map(([k, x]) => [texto(k), estavel(x)]);
  // os mapas por id (posso_editar_atividade) saem do jsonb na ordem dos uuids sorteados
  if (o.length > 1 && o.every(([k]) => /^0{8}-0{4}-4000-a000-\d{12}$/.test(k))) o.sort(([a], [b]) => (a < b ? -1 : 1));
  return Object.fromEntries(o);
};
const final = estavel(demo);

const curto = (v) => v === null || typeof v !== 'object' || JSON.stringify(v).length <= 400;
const registro = (v) => !Array.isArray(v) && v && typeof v === 'object' && Object.values(v).every(curto);
const formatar = (v, n = 0) => {
  const j = JSON.stringify(v);
  if (v === null || typeof v !== 'object' || j.length <= 160 || registro(v)) return j;
  const dentro = ' '.repeat(n + 1);
  const partes = Array.isArray(v) ? v.map(x => dentro + formatar(x, n + 1))
    : Object.entries(v).map(([k, x]) => `${dentro}${JSON.stringify(k)}:${formatar(x, n + 1)}`);
  const [a, b] = Array.isArray(v) ? ['[', ']'] : ['{', '}'];
  return `${a}\n${partes.join(',\n')}\n${' '.repeat(n)}${b}`;
};

const saida = `${raiz}e2e/dados/demo.json`;
writeFileSync(saida, formatar(final) + '\n');
const kb = (JSON.stringify(final).length / 1024).toFixed(0);
console.log(`Pronto: e2e/dados/demo.json (${kb} kB, ${final.carga.length} linhas de carga, ${final.tabelas.pj_horas.length} horas, ${novos.size} uuids).`);
process.exit(0);
