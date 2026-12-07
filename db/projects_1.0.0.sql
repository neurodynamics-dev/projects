-- ============================================================
-- PROJECTS 1.0.0, MIGRAÇÃO, NeuroDynamics
-- O PLANEJAMENTO DOS PROJETOS: EAP, CRONOGRAMA, MARCOS, LINHAS DE
-- BASE, DISTRIBUIÇÃO DE FTE, HORAS, RISCOS E RELATÓRIOS DE STATUS.
--
-- O Projects (projects.neurodynamics.dev) é uma ferramenta do
-- ecossistema do SOMA: o mesmo login, os mesmos grupos e papéis e o
-- mesmo banco. Esta migração não cria um segundo cadastro de nada.
--
--   O PROJETO é o que já existe: um projeto (projetos, NEBULA) ou um
--   trabalho (trabalhos, TRB-5). O plano (pj_planos) é a camada de
--   planejamento de um deles, 1:1, criada na primeira vez que alguém
--   da equipe abre o cronograma.
--
--   A TAREFA é o cartão de Atividades. Todo item da EAP (fase, tarefa
--   ou marco) é uma atividade do quadro da equipe, com o mesmo código
--   (NEB-14), os mesmos comentários, menções, checklists, etiquetas e
--   avisos. pj_itens guarda só o que é de cronograma: o pai na EAP, a
--   ordem, o tipo, o modo de agendamento, o início, a duração, a
--   restrição, a data limite, o progresso, o real. O FIM da tarefa é o
--   prazo do cartão (atividades.prazo): o portal, a agenda e o início
--   mostram o cronograma sem saber que ele existe.
--
--   DEPENDÊNCIAS (pj_relacoes): término-início, início-início,
--   término-término e início-término, com defasagem em dias úteis
--   (negativa é antecipação), e as relações que não agendam: relaciona,
--   bloqueia, duplica, inclui, requer.
--
--   LINHAS DE BASE (pj_linhas_base): até onze fotografias do plano
--   (0 a 10), como no MS Project, para medir desvio e valor agregado.
--
--   FTE: a capacidade de cada pessoa (pj_capacidades, horas por
--   semana), a alocação de cima para baixo (pj_engajamentos: a pessoa
--   no projeto, de tal a tal data, com tantos FTE) e a de baixo para
--   cima (pj_alocacoes: a pessoa na tarefa, com unidades em FTE).
--
--   HORAS (pj_horas), com aprovação; TAXAS (pj_taxas), lidas só pela
--   gestão; RISCOS, PROBLEMAS, PREMISSAS E DECISÕES (pj_riscos, RSK-3,
--   PRB-4, PRM-5, DEC-6: um número só, o prefixo diz o tipo, como em
--   BUG e SUG); RELATÓRIOS DE STATUS (pj_status); QUADROS do Projects
--   (pj_quadros: por status, por responsável, por fase, por
--   prioridade ou com colunas livres); e o HISTÓRICO DE PROGRESSO
--   (pj_progresso_hist), de onde sai o valor agregado ao longo do tempo.
--
--   BI: o esquema bi tem as visões estáveis que o Apache Superset lê,
--   com o papel bi_leitor (só leitura, só o esquema bi). Ver
--   superset/LEIAME.md.
--
-- A escrita é só pelas funções pj_* (security definer): as tabelas não
-- têm política de escrita. A leitura segue os cartões: quem não vê o
-- cartão não vê o item dele.
--
-- Pré-requisitos: SOMA 2.18.0 (conta_ativa, papéis, cartão espelhado)
-- e 2.23.0 (trabalhos). Idempotente: segura para rodar mais de uma vez.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor do Supabase e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.posso_editar_atividade(uuid)') is null
     or to_regprocedure('public.conta_ativa_travar()') is null then
    raise exception using message = 'Falta aplicar a SOMA 2.18.0 antes desta migração.',
      detail = 'O Projects usa os cartões de Atividades (posso_editar_atividade) e a trava de conta bloqueada (conta_ativa_travar).';
  end if;
  if to_regclass('public.trabalhos') is null then
    raise exception using message = 'Falta aplicar a SOMA 2.23.0 antes desta migração.',
      detail = 'Um plano é de um projeto ou de um trabalho (trabalhos).';
  end if;
end $$;

-- ============================================================
-- 1. CONFIGURAÇÃO
--    Uma linha só. horas_fte é a semana de 1 FTE; capacidade_padrao_h
--    é a capacidade de quem ainda não tem a sua em pj_capacidades;
--    horas_dia é o dia de trabalho de 1 FTE (a unidade 1 numa tarefa).
--    A sprint é a unidade de tempo da equipe: sprint_semanas é a
--    duração dela, e sprint_inicio, o dia em que a sprint 1 começou (as
--    seguintes vêm em sequência, sem buraco). Um plano pode ter a sua.
-- ------------------------------------------------------------
create table if not exists public.pj_config (
  id                  boolean primary key default true check (id),
  horas_fte           numeric(5,2) not null default 40 check (horas_fte > 0 and horas_fte <= 80),
  capacidade_padrao_h numeric(5,2) not null default 20 check (capacidade_padrao_h between 0 and 80),
  horas_dia           numeric(4,2) not null default 8  check (horas_dia > 0 and horas_dia <= 24),
  taxa_padrao         numeric(10,2) check (taxa_padrao >= 0),
  moeda               text not null default 'BRL' check (moeda ~ '^[A-Z]{3}$'),
  url_base            text not null default 'https://projects.neurodynamics.dev' check (url_base ~ '^https?://'),
  sprint_semanas      smallint not null default 2 check (sprint_semanas between 1 and 8),
  sprint_inicio       date not null default '2026-01-05',
  atualizado_em       timestamptz not null default now(),
  atualizado_por      integer references public.membros(registro) on delete set null
);
alter table public.pj_config add column if not exists atualizado_por integer references public.membros(registro) on delete set null;
alter table public.pj_config add column if not exists sprint_semanas smallint not null default 2 check (sprint_semanas between 1 and 8);
alter table public.pj_config add column if not exists sprint_inicio date not null default '2026-01-05';
insert into public.pj_config (id) values (true) on conflict do nothing;
comment on table public.pj_config is
  'A configuração do Projects: a semana de 1 FTE, a capacidade padrão de uma pessoa, o dia de trabalho, '
  'a taxa padrão, a moeda, o endereço do app (os avisos levam a ele) e a cadência das sprints da equipe '
  '(a duração em semanas e o dia em que a sprint 1 começou). Escrita só por pj_config_salvar; '
  'a taxa padrão é custo, e só quem vê custos a lê (por pj_config_ler).';

-- ============================================================
-- 2. PLANOS
-- ------------------------------------------------------------
create table if not exists public.pj_planos (
  id               uuid primary key default gen_random_uuid(),
  projeto_id       uuid unique references public.projetos(id) on delete cascade,
  trabalho_id      uuid unique references public.trabalhos(id) on delete cascade,
  inicio           date,
  fim_alvo         date,
  data_status      date,
  modo_padrao      text not null default 'automatico' check (modo_padrao in ('automatico','manual')),
  dias_uteis       smallint[] not null default '{1,2,3,4,5}',
  horas_dia        numeric(4,2) check (horas_dia > 0 and horas_dia <= 24),
  usar_feriados    boolean not null default true,
  saude            text not null default 'nao_iniciado'
                   check (saude in ('nao_iniciado','no_prazo','em_risco','fora_do_prazo','concluido','descontinuado')),
  saude_texto      text,
  orcamento        numeric(14,2) check (orcamento >= 0),
  linha_base_ativa smallint not null default 0 check (linha_base_ativa between 0 and 10),
  sprint_semanas   smallint check (sprint_semanas between 1 and 8),
  sprint_inicio    date,
  lanca_horas      boolean not null default false,
  criado_por       integer references public.membros(registro) on delete set null,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  constraint pj_planos_dono  check (num_nonnulls(projeto_id, trabalho_id) = 1),
  constraint pj_planos_dias  check (dias_uteis <@ '{1,2,3,4,5,6,7}'::smallint[] and cardinality(dias_uteis) between 1 and 7),
  constraint pj_planos_datas check (fim_alvo is null or inicio is null or fim_alvo >= inicio)
);
alter table public.pj_planos add column if not exists sprint_semanas smallint check (sprint_semanas between 1 and 8);
alter table public.pj_planos add column if not exists sprint_inicio date;
alter table public.pj_planos add column if not exists lanca_horas boolean not null default false;
comment on table public.pj_planos is
  'O planejamento de um projeto (projeto_id) ou de um trabalho (trabalho_id), 1:1. A equipe é o grupo do '
  'projeto ou do trabalho; o código é o dele (NEBULA, TRB-5). Escrita só por pj_plano_abrir e pj_plano_salvar. '
  'sprint_semanas e sprint_inicio vazios: a cadência da equipe (pj_config). lanca_horas: o plano acompanha '
  'horas lançadas (pj_horas); desligado, o acompanhamento é por sprint, sem horas.';
comment on column public.pj_planos.dias_uteis is 'Os dias da semana em que se trabalha, ISO: 1 = segunda … 7 = domingo.';
comment on column public.pj_planos.usar_feriados is
  'Os feriados da equipe (calendario_itens de tipo feriado, sem registro) contam como folga no cronograma.';
comment on column public.pj_planos.data_status is
  'A data de status (MS Project): até onde o progresso foi informado. Sem ela, vale hoje.';
comment on column public.pj_planos.linha_base_ativa is 'A linha de base com que o plano se compara (0 a 10).';

-- As exceções do calendário do plano: um dia de folga a mais, ou um
-- sábado de trabalho.
create table if not exists public.pj_calendario_excecoes (
  plano_id uuid not null references public.pj_planos(id) on delete cascade,
  data     date not null,
  util     boolean not null default false,
  nome     text,
  primary key (plano_id, data)
);

-- ============================================================
-- 3. ITENS DA EAP: o cronograma de cada cartão
-- ------------------------------------------------------------
create table if not exists public.pj_itens (
  atividade_id   uuid primary key references public.atividades(id) on delete cascade,
  plano_id       uuid not null references public.pj_planos(id) on delete cascade,
  pai_id         uuid references public.pj_itens(atividade_id) on delete set null,
  ordem          numeric not null default 0,
  tipo           text not null default 'tarefa' check (tipo in ('tarefa','fase','marco')),
  modo           text not null default 'automatico' check (modo in ('automatico','manual')),
  inicio         date,
  duracao        integer check (duracao between 0 and 10000),
  restricao      text not null default 'asap'
                 check (restricao in ('asap','alap','mso','mfo','snet','snlt','fnet','fnlt')),
  restricao_data date,
  data_limite    date,
  progresso      numeric(5,2) not null default 0 check (progresso between 0 and 100),
  progresso_antes numeric(5,2) check (progresso_antes between 0 and 100),
  inicio_real    date,
  fim_real       date,
  restante_h     numeric(7,1) check (restante_h >= 0),
  custo_fixo     numeric(14,2) not null default 0 check (custo_fixo >= 0),
  folga_total    integer,
  critica        boolean not null default false,
  calculado_em   timestamptz,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  constraint pj_itens_pai       check (pai_id is null or pai_id <> atividade_id),
  constraint pj_itens_restricao check ((restricao in ('asap','alap')) = (restricao_data is null)),
  constraint pj_itens_real      check (fim_real is null or inicio_real is null or fim_real >= inicio_real),
  constraint pj_itens_marco     check (tipo <> 'marco' or coalesce(duracao, 0) = 0)
);
create index if not exists pj_itens_arvore_ix on public.pj_itens (plano_id, pai_id, ordem);
create index if not exists pj_itens_pai_ix    on public.pj_itens (pai_id) where pai_id is not null;

comment on table public.pj_itens is
  'O cronograma de um cartão de Atividades: o item da EAP. O título, o status, o responsável, as pessoas, '
  'o trabalho estimado (estimativa_h) e o FIM (prazo) continuam no cartão; aqui fica o que é de cronograma. '
  'Escrita só pelas funções pj_item_criar, pj_itens_salvar, pj_item_remover, pj_itens_vincular e pj_importar.';
comment on column public.pj_itens.duracao is
  'Em dias úteis do calendário do plano. O marco tem duração zero. Quando o prazo do cartão muda fora do '
  'Projects (no portal), a duração se refaz a partir do início e do prazo.';
comment on column public.pj_itens.modo is
  'automatico: o motor de cronograma move o item pelas dependências, pela restrição e pelos filhos. '
  'manual: as datas são as que alguém escreveu (MS Project: Manually Scheduled).';
comment on column public.pj_itens.restricao is
  'asap o quanto antes, alap o mais tarde possível, mso deve começar em, mfo deve terminar em, snet não '
  'começar antes de, snlt não começar depois de, fnet não terminar antes de, fnlt não terminar depois de.';
comment on column public.pj_itens.progresso_antes is
  'O progresso de antes de chegar a 100 %: reabrir a atividade devolve este valor.';
comment on column public.pj_itens.folga_total is
  'A folga total (dias úteis) do último cálculo do caminho crítico, gravada para os painéis. Zero ou menos é crítica.';

-- ============================================================
-- 4. DEPENDÊNCIAS E RELAÇÕES
-- ------------------------------------------------------------
create table if not exists public.pj_relacoes (
  id         uuid primary key default gen_random_uuid(),
  de_id      uuid not null references public.pj_itens(atividade_id) on delete cascade,
  para_id    uuid not null references public.pj_itens(atividade_id) on delete cascade,
  tipo       text not null default 'fs'
             check (tipo in ('fs','ss','ff','sf','relaciona','bloqueia','duplica','inclui','requer')),
  defasagem  integer not null default 0 check (defasagem between -2000 and 2000),
  descricao  text,
  criado_por integer references public.membros(registro) on delete set null,
  criado_em  timestamptz not null default now(),
  constraint pj_relacoes_si  check (de_id <> para_id),
  constraint pj_relacoes_par unique (de_id, para_id)
);
create index if not exists pj_relacoes_para_ix on public.pj_relacoes (para_id);
comment on table public.pj_relacoes is
  'de_id é o predecessor, para_id o sucessor. fs, ss, ff e sf agendam (com defasagem em dias úteis; negativa '
  'é antecipação); relaciona, bloqueia, duplica, inclui e requer só registram. Sem ciclos: pj_relacao_salvar confere.';

-- ============================================================
-- 5. LINHAS DE BASE
-- ------------------------------------------------------------
create table if not exists public.pj_linhas_base (
  id         uuid primary key default gen_random_uuid(),
  plano_id   uuid not null references public.pj_planos(id) on delete cascade,
  numero     smallint not null check (numero between 0 and 10),
  nome       text not null,
  criado_por integer references public.membros(registro) on delete set null,
  criado_em  timestamptz not null default now(),
  unique (plano_id, numero)
);
create table if not exists public.pj_linha_base_itens (
  linha_base_id uuid not null references public.pj_linhas_base(id) on delete cascade,
  atividade_id  uuid not null,
  codigo        text not null,
  titulo        text not null,
  tipo          text not null,
  pai_id        uuid,
  ordem         numeric,
  inicio        date,
  fim           date,
  duracao       integer,
  trabalho_h    numeric(9,1),
  custo         numeric(14,2),
  progresso     numeric(5,2),
  primary key (linha_base_id, atividade_id)
);
comment on table public.pj_linha_base_itens is
  'A fotografia de cada item quando a linha de base foi salva. Sem chave estrangeira para o cartão de '
  'propósito: o item que saiu do plano continua na linha de base, e o desvio mostra que ele saiu.';

-- ============================================================
-- 6. PESSOAS: capacidade, engajamento no projeto, alocação na tarefa
-- ------------------------------------------------------------
create table if not exists public.pj_capacidades (
  registro     integer not null references public.membros(registro) on delete cascade,
  desde        date not null,
  horas_semana numeric(5,2) not null check (horas_semana between 0 and 80),
  observacao   text,
  definido_por integer references public.membros(registro) on delete set null,
  definido_em  timestamptz not null default now(),
  primary key (registro, desde)
);
comment on table public.pj_capacidades is
  'Quantas horas por semana a pessoa tem para os projetos, a partir de uma data. Sem linha, vale '
  'pj_config.capacidade_padrao_h. Em FTE: horas_semana / pj_config.horas_fte.';

create table if not exists public.pj_engajamentos (
  id            uuid primary key default gen_random_uuid(),
  plano_id      uuid not null references public.pj_planos(id) on delete cascade,
  registro      integer not null references public.membros(registro) on delete cascade,
  inicio        date not null,
  fim           date not null,
  fte           numeric(4,2) not null check (fte > 0 and fte <= 2),
  papel         text check (length(papel) <= 80),
  estado        text not null default 'proposto' check (estado in ('proposto','confirmado')),
  observacao    text,
  criado_por    integer references public.membros(registro) on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pj_engajamentos_datas check (fim >= inicio)
);
create index if not exists pj_engajamentos_pessoa_ix on public.pj_engajamentos (registro, inicio, fim);
create index if not exists pj_engajamentos_plano_ix  on public.pj_engajamentos (plano_id);
comment on table public.pj_engajamentos is
  'A distribuição de FTE de cima para baixo: a pessoa no projeto, de inicio a fim, com tantos FTE '
  '(0,5 FTE = metade de pj_config.horas_fte por semana). Proposto até a gestão do plano confirmar.';

create table if not exists public.pj_alocacoes (
  atividade_id uuid not null references public.pj_itens(atividade_id) on delete cascade,
  registro     integer not null references public.membros(registro) on delete cascade,
  unidades     numeric(5,2) not null default 1 check (unidades > 0 and unidades <= 10),
  trabalho_h   numeric(7,1) check (trabalho_h >= 0),
  criado_em    timestamptz not null default now(),
  primary key (atividade_id, registro)
);
create index if not exists pj_alocacoes_pessoa_ix on public.pj_alocacoes (registro);
comment on column public.pj_alocacoes.unidades is
  'Em FTE: 1 é um dia inteiro (pj_config.horas_dia) em cada dia útil da tarefa; 0,25 é um quarto. '
  'Superalocação é a soma das unidades de um dia passar da capacidade da pessoa.';

-- ============================================================
-- 7. HORAS E TAXAS
-- ------------------------------------------------------------
create table if not exists public.pj_horas (
  id            uuid primary key default gen_random_uuid(),
  plano_id      uuid not null references public.pj_planos(id) on delete cascade,
  atividade_id  uuid references public.atividades(id) on delete set null,
  registro      integer not null references public.membros(registro) on delete cascade,
  data          date not null,
  horas         numeric(4,2) not null check (horas > 0 and horas <= 24),
  categoria     text not null default 'desenvolvimento'
                check (categoria in ('desenvolvimento','pesquisa','teste','documentacao','reuniao','gestao','outro')),
  descricao     text check (length(descricao) <= 2000),
  estado        text not null default 'enviado' check (estado in ('enviado','aprovado','recusado')),
  decidido_por  integer references public.membros(registro) on delete set null,
  decidido_em   timestamptz,
  motivo        text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists pj_horas_plano_ix  on public.pj_horas (plano_id, data);
create index if not exists pj_horas_pessoa_ix on public.pj_horas (registro, data);
create index if not exists pj_horas_item_ix   on public.pj_horas (atividade_id) where atividade_id is not null;
comment on table public.pj_horas is
  'O apontamento de horas (timesheet): quem, em que plano e tarefa, quando, quanto. Aprovar é da gestão do '
  'plano, nunca de quem lançou. É o custo real (AC) do valor agregado.';

create table if not exists public.pj_taxas (
  registro     integer not null references public.membros(registro) on delete cascade,
  desde        date not null,
  valor_hora   numeric(10,2) not null check (valor_hora >= 0),
  definido_por integer references public.membros(registro) on delete set null,
  definido_em  timestamptz not null default now(),
  primary key (registro, desde)
);
comment on table public.pj_taxas is
  'O custo da hora de cada pessoa (bolsa, contrato), a partir de uma data. Só a gestão lê. Sem taxa, '
  'vale pj_config.taxa_padrao; sem nenhuma, o valor agregado fica em horas.';

-- ============================================================
-- 8. RISCOS, PROBLEMAS, PREMISSAS E DECISÕES (o registro RAID)
-- ------------------------------------------------------------
create sequence if not exists public.pj_riscos_numero_seq;
create table if not exists public.pj_riscos (
  id            uuid primary key default gen_random_uuid(),
  numero        integer not null unique default nextval('public.pj_riscos_numero_seq'),
  tipo          text not null default 'risco' check (tipo in ('risco','problema','premissa','decisao')),
  codigo        text generated always as (
                  case tipo when 'risco' then 'RSK' when 'problema' then 'PRB'
                            when 'premissa' then 'PRM' else 'DEC' end || '-' || numero) stored,
  plano_id      uuid not null references public.pj_planos(id) on delete cascade,
  titulo        text not null check (length(btrim(titulo)) between 1 and 200),
  descricao     text,
  probabilidade smallint check (probabilidade between 1 and 5),
  impacto       smallint check (impacto between 1 and 5),
  estrategia    text check (estrategia in ('evitar','mitigar','transferir','aceitar','explorar','melhorar','compartilhar')),
  resposta      text,
  gatilho       text,
  responsavel   integer references public.membros(registro) on delete set null,
  status        text not null default 'aberto' check (status in ('aberto','monitorando','ocorreu','fechado')),
  revisar_em    date,
  atividades    uuid[] not null default '{}',
  criado_por    integer references public.membros(registro) on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter sequence public.pj_riscos_numero_seq owned by public.pj_riscos.numero;
create index if not exists pj_riscos_plano_ix on public.pj_riscos (plano_id, status);
comment on table public.pj_riscos is
  'O registro RAID do plano: riscos (RSK), problemas (PRB), premissas (PRM) e decisões (DEC). Um número só '
  'para os quatro, o prefixo diz o tipo. Exposição = probabilidade x impacto (1 a 25).';

-- ============================================================
-- 9. RELATÓRIOS DE STATUS
-- ------------------------------------------------------------
create table if not exists public.pj_status (
  id          uuid primary key default gen_random_uuid(),
  plano_id    uuid not null references public.pj_planos(id) on delete cascade,
  data        date not null default (now() at time zone 'America/Sao_Paulo')::date,
  saude       text not null check (saude in ('nao_iniciado','no_prazo','em_risco','fora_do_prazo','concluido','descontinuado')),
  resumo      text not null,
  realizacoes text,
  proximos    text,
  indicadores jsonb not null default '{}'::jsonb,
  autor       integer references public.membros(registro) on delete set null,
  criado_em   timestamptz not null default now()
);
create index if not exists pj_status_plano_ix on public.pj_status (plano_id, data desc);
comment on column public.pj_status.indicadores is
  'A fotografia dos números do plano no dia (pj_indicadores): progresso, atrasadas, marcos, PV, EV, AC, SPI, CPI.';

-- ============================================================
-- 10. QUADROS DO PROJECTS
--     O quadro por status usa as colunas e a ordem do cartão (as mesmas
--     do quadro de Atividades no portal). Os outros agrupam por um campo;
--     o manual tem colunas livres (pj_quadro_colunas) e cada cartão em
--     uma delas (pj_quadro_cartoes). O por sprint tem uma coluna por
--     sprint, da atual em diante (pj_sprint_do_cartao): mover o cartão
--     planeja a tarefa na sprint (o app grava a restrição no cronograma).
-- ------------------------------------------------------------
create table if not exists public.pj_quadros (
  id            uuid primary key default gen_random_uuid(),
  plano_id      uuid not null references public.pj_planos(id) on delete cascade,
  nome          text not null check (length(btrim(nome)) between 1 and 80),
  tipo          text not null default 'status' check (tipo in ('status','responsavel','fase','prioridade','manual','sprint')),
  config        jsonb not null default '{}'::jsonb,
  ordem         numeric not null default 0,
  criado_por    integer references public.membros(registro) on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists pj_quadros_plano_ix on public.pj_quadros (plano_id, ordem);
-- o quadro por sprint chegou depois: quem já tinha a tabela ganha o tipo novo no check
do $$
declare v_nome text;
begin
  select conname into v_nome from pg_constraint
   where conrelid = 'public.pj_quadros'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''manual''%'
     and pg_get_constraintdef(oid) not like '%''sprint''%';
  if v_nome is not null then
    execute format('alter table public.pj_quadros drop constraint %I', v_nome);
    alter table public.pj_quadros add constraint pj_quadros_tipo_check
      check (tipo in ('status','responsavel','fase','prioridade','manual','sprint'));
  end if;
end $$;
comment on column public.pj_quadros.config is
  '{"wip":{"fazendo":4}, "raias":"responsavel"|"fase"|"prioridade"|null, "campos":["prazo","pessoas",...], '
  '"filtro":{"etiquetas":[...],"responsavel":[...]}}: limite de trabalho em andamento por coluna, raias e o que o cartão mostra. '
  'No quadro por sprint, o limite vale para cada sprint: {"wip":{"sprint":5}}.';

create table if not exists public.pj_quadro_colunas (
  id        uuid primary key default gen_random_uuid(),
  quadro_id uuid not null references public.pj_quadros(id) on delete cascade,
  nome      text not null check (length(btrim(nome)) between 1 and 60),
  ordem     numeric not null default 0,
  cor       text check (cor ~ '^[a-z]+$'),
  wip       integer check (wip > 0),
  conclui   boolean not null default false
);
create index if not exists pj_quadro_colunas_ix on public.pj_quadro_colunas (quadro_id, ordem);
comment on column public.pj_quadro_colunas.conclui is 'Soltar um cartão nesta coluna conclui a atividade.';

create table if not exists public.pj_quadro_cartoes (
  quadro_id    uuid not null references public.pj_quadros(id) on delete cascade,
  coluna_id    uuid not null references public.pj_quadro_colunas(id) on delete cascade,
  atividade_id uuid not null references public.atividades(id) on delete cascade,
  ordem        numeric not null default 0,
  primary key (quadro_id, atividade_id)
);
create index if not exists pj_quadro_cartoes_coluna_ix on public.pj_quadro_cartoes (coluna_id, ordem);

-- ============================================================
-- 11. HISTÓRICO DE PROGRESSO (um ponto por item por dia)
-- ------------------------------------------------------------
create table if not exists public.pj_progresso_hist (
  atividade_id uuid not null references public.pj_itens(atividade_id) on delete cascade,
  data         date not null,
  progresso    numeric(5,2) not null,
  restante_h   numeric(7,1),
  registro     integer references public.membros(registro) on delete set null,
  primary key (atividade_id, data)
);
comment on table public.pj_progresso_hist is
  'O progresso de cada item no fim de cada dia em que mudou. É o que dá o valor agregado (EV) e o '
  'burndown ao longo do tempo. Escrito por pj_itens_salvar.';

-- ============================================================
-- 12. QUEM É QUEM NO PLANO
-- ------------------------------------------------------------
-- O grupo da equipe, o código e o nome do plano (os do projeto ou do trabalho).
create or replace function public.pj_plano_grupo(p_plano uuid)
returns integer language sql stable security definer
set search_path = public as $$
  select coalesce(pj.grupo_id, t.grupo_id)
    from pj_planos p
    left join projetos  pj on pj.id = p.projeto_id
    left join trabalhos t  on t.id  = p.trabalho_id
   where p.id = p_plano;
$$;
create or replace function public.pj_plano_codigo(p_plano uuid)
returns text language sql stable security definer
set search_path = public as $$
  select coalesce(pj.codigo, t.codigo)
    from pj_planos p
    left join projetos  pj on pj.id = p.projeto_id
    left join trabalhos t  on t.id  = p.trabalho_id
   where p.id = p_plano;
$$;
create or replace function public.pj_plano_nome(p_plano uuid)
returns text language sql stable security definer
set search_path = public as $$
  select coalesce(pj.nome, t.referencia)
    from pj_planos p
    left join projetos  pj on pj.id = p.projeto_id
    left join trabalhos t  on t.id  = p.trabalho_id
   where p.id = p_plano;
$$;

-- O endereço de uma tela do Projects, para os avisos (o sino, o e-mail e
-- o aparelho levam a ele).
create or replace function public.pj_link(p_caminho text)
returns text language sql stable security definer
set search_path = public as $$
  select rtrim(coalesce((select url_base from pj_config where id), 'https://projects.neurodynamics.dev'), '/')
         || '/#/' || ltrim(coalesce(p_caminho, ''), '/#');
$$;

-- Quem GERE o plano (as configurações, as linhas de base, a distribuição
-- de FTE, a aprovação de horas, o relatório de status): a gestão (admin,
-- pessoal, liderança), o PMO, o supervisor do projeto, os responsáveis do
-- trabalho e quem é responsável pelo grupo da equipe ou por um acima.
create or replace function public.pj_gestor(p_plano uuid)
returns boolean language sql stable security definer
set search_path = public as $$
  select public.conta_ativa() and (
       public.eh_gestao()
    or public.doc_gestor()
    or exists (
         select 1
           from pj_planos p
           left join projetos  pj on pj.id = p.projeto_id
           left join trabalhos t  on t.id  = p.trabalho_id
          where p.id = p_plano
            and (   (pj.supervisor is not null and pj.supervisor = public.portal_registro_atual())
                 or public.portal_registro_atual() = any(coalesce(t.responsaveis, '{}'))
                 or public.posso_gerir_grupo(coalesce(pj.grupo_id, t.grupo_id)))));
$$;

-- Quem EDITA o plano (as tarefas, as dependências, as alocações, as
-- horas): quem escreve no quadro da equipe, como em Atividades, e quem gere.
create or replace function public.pj_editor(p_plano uuid)
returns boolean language sql stable security definer
set search_path = public as $$
  select public.conta_ativa()
     and (public.meu_nivel_no_grupo(public.pj_plano_grupo(p_plano)) = 'edicao' or public.pj_gestor(p_plano));
$$;

-- Os planos que edito e os que gero, calculados uma vez por consulta (as
-- políticas usam com "(select ...)", que vira InitPlan).
create or replace function public.pj_planos_que_edito()
returns uuid[] language sql stable security definer
set search_path = public as $$
  select coalesce(array_agg(p.id), '{}') from pj_planos p where public.pj_editor(p.id);
$$;
create or replace function public.pj_planos_que_giro()
returns uuid[] language sql stable security definer
set search_path = public as $$
  select coalesce(array_agg(p.id), '{}') from pj_planos p where public.pj_gestor(p.id);
$$;

-- Quem lê as taxas: a gestão e o PMO.
create or replace function public.pj_ve_custos()
returns boolean language sql stable security definer
set search_path = public as $$
  select public.conta_ativa() and (public.eh_gestao() or public.doc_gestor());
$$;

-- Hoje, no fuso da equipe (o servidor está em UTC: às 22h de São Paulo
-- já seria amanhã).
create or replace function public.pj_hoje()
returns date language sql stable as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

-- Registros de um jsonb ([4, "11"]), só os que existem.
create or replace function public.pj_registros_de(p jsonb)
returns integer[] language sql stable security definer
set search_path = public as $$
  select coalesce(array_agg(distinct m.registro), '{}')
    from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) t(v)
    join membros m on m.registro = case when t.v ~ '^[0-9]{1,9}$' then t.v::integer end;
$$;

-- As horas de um dia de 1 FTE no plano, e a semana de 1 FTE.
create or replace function public.pj_horas_dia(p_plano uuid)
returns numeric language sql stable security definer
set search_path = public as $$
  select coalesce((select horas_dia from pj_planos where id = p_plano), (select horas_dia from pj_config where id), 8);
$$;

-- A cadência das sprints de um plano: a dele, se tem; senão, a da equipe.
-- Sem plano (null), a da equipe.
create or replace function public.pj_sprint_cadencia(p_plano uuid, out semanas integer, out inicio date)
returns record language sql stable security definer
set search_path = public as $$
  select coalesce(p.sprint_semanas, c.sprint_semanas, 2)::integer, coalesce(p.sprint_inicio, c.sprint_inicio, date '2026-01-05')
    from pj_config c left join pj_planos p on p.id = p_plano
   where c.id;
$$;

-- A sprint de uma data: a 1 começa em inicio, e cada uma dura semanas
-- semanas corridas; antes da 1, a 0 e as negativas.
create or replace function public.pj_sprint_de(p_plano uuid, p_data date)
returns integer language sql stable security definer
set search_path = public as $$
  select floor((p_data - k.inicio)::numeric / (7 * k.semanas))::integer + 1
    from public.pj_sprint_cadencia(p_plano) k
   where p_data is not null;
$$;

-- A coluna de um cartão no quadro por sprint: a sprint em que a tarefa
-- começa; a que já começou (ou devia ter começado) e não terminou fica na
-- sprint atual; a concluída antes da sprint atual vai para 'feitas'.
create or replace function public.pj_sprint_do_cartao(p_plano uuid, p_inicio date, p_fim date, p_concluida boolean)
returns text language sql stable security definer
set search_path = public as $$
  select case when p_concluida then case when public.pj_sprint_de(p_plano, p_fim) < a.n then 'feitas' else a.n::text end
              else greatest(coalesce(public.pj_sprint_de(p_plano, p_inicio), a.n), a.n)::text end
    from (select public.pj_sprint_de(p_plano, public.pj_hoje()) as n) a;
$$;

-- O primeiro e o último dia (corridos) de uma sprint.
create or replace function public.pj_sprint_datas(p_plano uuid, p_numero integer, out inicio date, out fim date)
returns record language sql stable security definer
set search_path = public as $$
  select k.inicio + (p_numero - 1) * 7 * k.semanas, k.inicio + p_numero * 7 * k.semanas - 1
    from public.pj_sprint_cadencia(p_plano) k;
$$;

-- A taxa de uma pessoa numa data. Interna: quem chama de fora são só as
-- funções de custo, que devolvem somas.
create or replace function public.pj_taxa_de(p_reg integer, p_data date)
returns numeric language sql stable security definer
set search_path = public as $$
  select coalesce(
    (select valor_hora from pj_taxas where registro = p_reg and desde <= coalesce(p_data, public.pj_hoje())
      order by desde desc limit 1),
    (select taxa_padrao from pj_config where id));
$$;

-- A capacidade (horas por semana) de uma pessoa numa data.
create or replace function public.pj_capacidade_de(p_reg integer, p_data date)
returns numeric language sql stable security definer
set search_path = public as $$
  select coalesce(
    (select horas_semana from pj_capacidades where registro = p_reg and desde <= coalesce(p_data, public.pj_hoje())
      order by desde desc limit 1),
    (select capacidade_padrao_h from pj_config where id), 20);
$$;

-- O custo planejado de um item: o custo fixo mais o trabalho vezes a taxa
-- média de quem está alocado (ou a taxa padrão). Nulo quando não há taxa.
create or replace function public.pj_custo_item(p_id uuid)
returns numeric language sql stable security definer
set search_path = public as $$
  select i.custo_fixo + coalesce(a.estimativa_h, 0) * coalesce(
           (select avg(public.pj_taxa_de(al.registro, i.inicio)) from pj_alocacoes al where al.atividade_id = i.atividade_id),
           (select taxa_padrao from pj_config where id), 0)
    from pj_itens i join atividades a on a.id = i.atividade_id
   where i.atividade_id = p_id;
$$;

-- Pôr p_item (e o que está abaixo dele) sob p_pai cria dependência
-- entre um item e quem está acima dele? (O resumo já contém o filho: MS
-- Project e OpenProject recusam o vínculo.)
create or replace function public.pj_hierarquia_conflita(p_item uuid, p_pai uuid)
returns boolean language sql stable security definer
set search_path = public as $$
  with recursive abaixo(id) as (
    select p_item
    union
    select i.atividade_id from pj_itens i join abaixo on i.pai_id = abaixo.id
  ), acima(id) as (
    select p_pai where p_pai is not null
    union
    select i.pai_id from pj_itens i join acima on i.atividade_id = acima.id where i.pai_id is not null
  )
  select exists (select 1 from pj_relacoes r
                  where r.tipo in ('fs','ss','ff','sf')
                    and ((r.de_id in (select id from abaixo) and r.para_id in (select id from acima))
                      or (r.para_id in (select id from abaixo) and r.de_id in (select id from acima))));
$$;

-- ============================================================
-- 13. LEITURA (RLS)
--     O que é do cartão segue o cartão: a subconsulta em atividades passa
--     pela RLS de atividades (os quadros que vejo e os espelhos).
-- ------------------------------------------------------------
alter table public.pj_config              enable row level security;
alter table public.pj_planos              enable row level security;
alter table public.pj_calendario_excecoes enable row level security;
alter table public.pj_itens               enable row level security;
alter table public.pj_relacoes            enable row level security;
alter table public.pj_linhas_base         enable row level security;
alter table public.pj_linha_base_itens    enable row level security;
alter table public.pj_capacidades         enable row level security;
alter table public.pj_engajamentos        enable row level security;
alter table public.pj_alocacoes           enable row level security;
alter table public.pj_horas               enable row level security;
alter table public.pj_taxas               enable row level security;
alter table public.pj_riscos              enable row level security;
alter table public.pj_status              enable row level security;
alter table public.pj_quadros             enable row level security;
alter table public.pj_quadro_colunas      enable row level security;
alter table public.pj_quadro_cartoes      enable row level security;
alter table public.pj_progresso_hist      enable row level security;

do $$
declare t text;
begin
  -- o que é do plano como um todo: a equipe inteira lê, como lê os projetos
  foreach t in array array['pj_config','pj_planos','pj_calendario_excecoes','pj_linhas_base','pj_linha_base_itens',
                           'pj_capacidades','pj_engajamentos','pj_riscos','pj_status','pj_quadros','pj_quadro_colunas'] loop
    execute format('drop policy if exists pj_ler on public.%I', t);
    execute format('create policy pj_ler on public.%I for select to authenticated using (true)', t);
  end loop;
end $$;

drop policy if exists pj_ler on public.pj_itens;
create policy pj_ler on public.pj_itens for select to authenticated
  using (exists (select 1 from atividades a where a.id = atividade_id));
drop policy if exists pj_ler on public.pj_alocacoes;
create policy pj_ler on public.pj_alocacoes for select to authenticated
  using (exists (select 1 from atividades a where a.id = atividade_id));
drop policy if exists pj_ler on public.pj_progresso_hist;
create policy pj_ler on public.pj_progresso_hist for select to authenticated
  using (exists (select 1 from atividades a where a.id = atividade_id));
drop policy if exists pj_ler on public.pj_quadro_cartoes;
create policy pj_ler on public.pj_quadro_cartoes for select to authenticated
  using (exists (select 1 from atividades a where a.id = atividade_id));
drop policy if exists pj_ler on public.pj_relacoes;
create policy pj_ler on public.pj_relacoes for select to authenticated
  using (exists (select 1 from atividades a where a.id = de_id) and exists (select 1 from atividades a where a.id = para_id));
-- as horas: as suas, e as dos planos que você edita (a equipe) ou gere
drop policy if exists pj_ler on public.pj_horas;
create policy pj_ler on public.pj_horas for select to authenticated
  using (registro = (select public.portal_registro_atual())
         or plano_id = any((select public.pj_planos_que_edito())::uuid[]));
-- as taxas: só a gestão
drop policy if exists pj_ler on public.pj_taxas;
create policy pj_ler on public.pj_taxas for select to authenticated
  using ((select public.pj_ve_custos()));

-- Nenhuma escrita direta: só as funções.
do $$
declare t text;
begin
  foreach t in array array['pj_config','pj_planos','pj_calendario_excecoes','pj_itens','pj_relacoes','pj_linhas_base',
                           'pj_linha_base_itens','pj_capacidades','pj_engajamentos','pj_alocacoes','pj_horas','pj_taxas',
                           'pj_riscos','pj_status','pj_quadros','pj_quadro_colunas','pj_quadro_cartoes','pj_progresso_hist'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
revoke all on sequence public.pj_riscos_numero_seq from anon, authenticated;
-- a taxa padrão é custo: a tabela se lê sem ela, e quem vê custos a recebe
-- de pj_config_ler (como as taxas de cada um, em pj_taxas)
revoke select on public.pj_config from authenticated;
grant select (id, horas_fte, capacidade_padrao_h, horas_dia, moeda, url_base, sprint_semanas, sprint_inicio,
              atualizado_em, atualizado_por)
  on public.pj_config to authenticated;

-- ============================================================
-- 14. O PLANO
-- ------------------------------------------------------------
-- Abrir: {codigo} (NEBULA ou TRB-5) ou {projeto_id} ou {trabalho_id}.
-- Devolve o plano; se ainda não existe, cria (quem escreve no quadro da
-- equipe, ou a gestão), já com o quadro por status.
create or replace function public.pj_plano_abrir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_cod  text := upper(nullif(btrim(p->>'codigo'), ''));
  v_pj   projetos%rowtype;
  v_tb   trabalhos%rowtype;
  v_id   uuid;
  v_g    integer;
begin
  if not public.conta_ativa() then return jsonb_build_object('status','sem_permissao'); end if;
  if nullif(p->>'trabalho_id','') is not null or v_cod ~ '^TRB-[0-9]+$' then
    select * into v_tb from trabalhos
     where id = coalesce(nullif(p->>'trabalho_id','')::uuid, (select id from trabalhos where codigo = v_cod));
    if not found then return jsonb_build_object('status','nao_encontrado'); end if;
    select id into v_id from pj_planos where trabalho_id = v_tb.id;
    v_g := v_tb.grupo_id;
  else
    select * into v_pj from projetos
     where id = coalesce(nullif(p->>'projeto_id','')::uuid, (select id from projetos where codigo = v_cod));
    if not found then return jsonb_build_object('status','nao_encontrado'); end if;
    select id into v_id from pj_planos where projeto_id = v_pj.id;
    v_g := v_pj.grupo_id;
  end if;
  if v_id is not null then return jsonb_build_object('status','ok','id',v_id,'criado',false); end if;

  if not (public.meu_nivel_no_grupo(v_g) = 'edicao' or public.eh_gestao() or public.doc_gestor()
          or (v_pj.supervisor is not null and v_pj.supervisor = public.portal_registro_atual())
          or public.portal_registro_atual() = any(coalesce(v_tb.responsaveis, '{}'))) then
    return jsonb_build_object('status','sem_permissao');
  end if;

  insert into pj_planos (projeto_id, trabalho_id, inicio, fim_alvo, criado_por)
  values (v_pj.id, v_tb.id, coalesce(v_tb.inicio, public.pj_hoje()), v_tb.fim, public.portal_registro_atual())
  on conflict do nothing
  returning id into v_id;
  if v_id is null then   -- outra pessoa abriu no mesmo instante
    select id into v_id from pj_planos where projeto_id = v_pj.id or trabalho_id = v_tb.id;
    return jsonb_build_object('status','ok','id',v_id,'criado',false);
  end if;
  insert into pj_quadros (plano_id, nome, tipo, criado_por, ordem)
  values (v_id, 'Quadro', 'status', public.portal_registro_atual(), 1);
  return jsonb_build_object('status','ok','id',v_id,'criado',true);
end $$;

-- Salvar as configurações do plano. Só quem gere. As menções do texto de
-- saúde (mencionados) são avisadas.
create or replace function public.pj_plano_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_id   uuid := nullif(p->>'id','')::uuid;
  v_pl   pj_planos%rowtype;
  v_dias smallint[];
  v_menc integer[];
  v_spr  date;
begin
  select * into v_pl from pj_planos where id = v_id;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_gestor(v_id) then return jsonb_build_object('status','sem_permissao'); end if;
  if p ? 'dias_uteis' then
    select coalesce(array_agg(distinct x::smallint order by x::smallint), '{}') into v_dias
      from jsonb_array_elements_text(case when jsonb_typeof(p->'dias_uteis') = 'array' then p->'dias_uteis' else '[]'::jsonb end) t(x)
     where x ~ '^[1-7]$';
    if cardinality(v_dias) = 0 then return jsonb_build_object('status','invalido','campo','dias_uteis'); end if;
  end if;
  if p ? 'saude' and coalesce(p->>'saude','') not in
     ('nao_iniciado','no_prazo','em_risco','fora_do_prazo','concluido','descontinuado') then
    return jsonb_build_object('status','invalido','campo','saude');
  end if;
  if p ? 'modo_padrao' and coalesce(p->>'modo_padrao','') not in ('automatico','manual') then
    return jsonb_build_object('status','invalido','campo','modo_padrao');
  end if;
  -- a cadência própria: vazia, vale a da equipe
  if p ? 'sprint_semanas' and coalesce(btrim(p->>'sprint_semanas'), '') !~ '^([1-8])?$' then
    return jsonb_build_object('status','invalido','campo','sprint_semanas');
  end if;
  if p ? 'sprint_inicio' and coalesce(btrim(p->>'sprint_inicio'), '') <> '' then
    begin v_spr := btrim(p->>'sprint_inicio')::date;
    exception when others then return jsonb_build_object('status','invalido','campo','sprint_inicio'); end;
    if v_spr not between date '2000-01-01' and date '2100-12-31' then
      return jsonb_build_object('status','invalido','campo','sprint_inicio'); end if;
  end if;
  if p ? 'lanca_horas' and jsonb_typeof(p->'lanca_horas') is distinct from 'boolean' then
    return jsonb_build_object('status','invalido','campo','lanca_horas');
  end if;
  begin
    update pj_planos set
      inicio           = case when p ? 'inicio'      then nullif(p->>'inicio','')::date      else inicio end,
      fim_alvo         = case when p ? 'fim_alvo'    then nullif(p->>'fim_alvo','')::date    else fim_alvo end,
      data_status      = case when p ? 'data_status' then nullif(p->>'data_status','')::date else data_status end,
      modo_padrao      = coalesce(nullif(p->>'modo_padrao',''), modo_padrao),
      dias_uteis       = coalesce(v_dias, dias_uteis),
      horas_dia        = case when p ? 'horas_dia'   then nullif(p->>'horas_dia','')::numeric else horas_dia end,
      usar_feriados    = coalesce(nullif(p->>'usar_feriados','')::boolean, usar_feriados),
      saude            = coalesce(nullif(p->>'saude',''), saude),
      saude_texto      = case when p ? 'saude_texto' then nullif(btrim(p->>'saude_texto'),'') else saude_texto end,
      orcamento        = case when p ? 'orcamento'   then nullif(p->>'orcamento','')::numeric else orcamento end,
      linha_base_ativa = coalesce(nullif(p->>'linha_base_ativa','')::smallint, linha_base_ativa),
      sprint_semanas   = case when p ? 'sprint_semanas' then nullif(btrim(p->>'sprint_semanas'),'')::smallint else sprint_semanas end,
      sprint_inicio    = case when p ? 'sprint_inicio'  then v_spr else sprint_inicio end,
      lanca_horas      = coalesce((p->>'lanca_horas')::boolean, lanca_horas),
      atualizado_em    = now()
    where id = v_id;
  exception when check_violation or invalid_text_representation or invalid_datetime_format or numeric_value_out_of_range then
    return jsonb_build_object('status','invalido','detalhe',sqlerrm);
  end;
  -- as exceções do calendário, quando vêm: a lista inteira
  if jsonb_typeof(p->'excecoes') = 'array' then
    delete from pj_calendario_excecoes where plano_id = v_id;
    insert into pj_calendario_excecoes (plano_id, data, util, nome)
    select v_id, (e->>'data')::date, coalesce((e->>'util')::boolean, false), nullif(btrim(e->>'nome'),'')
      from jsonb_array_elements(p->'excecoes') e
     where (e->>'data') ~ '^\d{4}-\d{2}-\d{2}$'
    on conflict (plano_id, data) do update set util = excluded.util, nome = excluded.nome;
  end if;
  v_menc := public.pj_registros_de(p->'mencionados');
  if cardinality(v_menc) > 0 then
    perform public.notificar(v_menc, 'atividade_mencao',
      public.pj_plano_codigo(v_id) || ': ' || public.pj_plano_nome(v_id),
      'Você foi mencionado na saúde do plano.', public.pj_link('p/' || public.pj_plano_codigo(v_id)));
  end if;
  return jsonb_build_object('status','ok','id',v_id);
end $$;

-- ============================================================
-- 15. OS ITENS
-- ------------------------------------------------------------
-- Criar: o cartão (por atividade_criar, com tudo o que o portal faz: o
-- código, o histórico, o aviso a quem é responsável) e o item no plano.
-- {plano_id, titulo, tipo, pai_id?, grupo_id?, ordem?, inicio?, duracao?,
--  prazo?, modo?, descricao?, status?, prioridade?, responsavel?, pessoas?,
--  etiquetas?, estimativa_h?, restricao?, restricao_data?, data_limite?,
--  mencionados?}
create or replace function public.pj_item_criar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_plano uuid    := nullif(p->>'plano_id','')::uuid;
  v_g     integer;
  v_gid   integer := nullif(p->>'grupo_id','')::integer;
  v_pai   uuid    := nullif(p->>'pai_id','')::uuid;
  v_tipo  text    := coalesce(nullif(p->>'tipo',''), 'tarefa');
  v_modo  text;
  v_ini   date;
  v_fim   date;
  v_dur   integer;
  v_res   text    := coalesce(nullif(p->>'restricao',''), 'asap');
  v_resd  date;
  v_r     jsonb;
  v_id    uuid;
  v_menc  integer[];
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_editor(v_plano) then return jsonb_build_object('status','sem_permissao'); end if;
  v_g   := public.pj_plano_grupo(v_plano);
  v_gid := coalesce(v_gid, v_g);
  if v_gid <> v_g and not exists (select 1 from public.grupo_descendentes(v_g) d where d = v_gid) then
    return jsonb_build_object('status','invalido','campo','grupo_id');
  end if;
  if v_tipo not in ('tarefa','fase','marco') then return jsonb_build_object('status','invalido','campo','tipo'); end if;
  if v_pai is not null and not exists (select 1 from pj_itens where atividade_id = v_pai and plano_id = v_plano) then
    return jsonb_build_object('status','invalido','campo','pai_id');
  end if;
  v_modo := coalesce(nullif(p->>'modo',''), (select modo_padrao from pj_planos where id = v_plano));
  if v_modo not in ('automatico','manual') then return jsonb_build_object('status','invalido','campo','modo'); end if;
  if v_res not in ('asap','alap','mso','mfo','snet','snlt','fnet','fnlt') then
    return jsonb_build_object('status','invalido','campo','restricao'); end if;
  begin
    v_ini  := nullif(p->>'inicio','')::date;
    v_fim  := nullif(p->>'prazo','')::date;
    v_dur  := nullif(p->>'duracao','')::integer;
    v_resd := nullif(p->>'restricao_data','')::date;
  exception when others then return jsonb_build_object('status','invalido','campo','datas'); end;
  if v_res in ('asap','alap') then v_resd := null;
  elsif v_resd is null then return jsonb_build_object('status','invalido','campo','restricao_data'); end if;
  if v_tipo = 'marco' then
    v_dur := 0; v_fim := coalesce(v_fim, v_ini); v_ini := coalesce(v_ini, v_fim);
  end if;
  if v_fim is not null and v_ini is not null and v_fim < v_ini then
    return jsonb_build_object('status','invalido','campo','prazo');
  end if;

  v_r := public.atividade_criar(jsonb_build_object(
    'grupo_id', v_gid, 'titulo', p->>'titulo', 'descricao', p->>'descricao', 'status', p->>'status',
    'prioridade', p->>'prioridade', 'responsavel', p->>'responsavel', 'pessoas', p->'pessoas',
    'etiquetas', p->'etiquetas', 'prazo', v_fim, 'estimativa_h', p->>'estimativa_h'));
  if v_r->>'status' <> 'ok' then return v_r; end if;
  v_id := (v_r->>'id')::uuid;

  insert into pj_itens (atividade_id, plano_id, pai_id, ordem, tipo, modo, inicio, duracao,
                        restricao, restricao_data, data_limite)
  values (v_id, v_plano, v_pai,
          coalesce(nullif(p->>'ordem','')::numeric,
                   (select coalesce(max(ordem), 0) + 1 from pj_itens where plano_id = v_plano and pai_id is not distinct from v_pai)),
          v_tipo, v_modo, v_ini, v_dur, v_res, v_resd, nullif(p->>'data_limite','')::date);

  v_menc := public.pj_registros_de(p->'mencionados');
  if cardinality(v_menc) > 0 then
    perform public.notificar(v_menc, 'atividade_mencao', (v_r->>'codigo') || ' — ' || btrim(p->>'titulo'),
      'Você foi mencionado na descrição.', public.pj_link('t/' || (v_r->>'codigo')));
  end if;
  return jsonb_build_object('status','ok','id',v_id,'codigo',v_r->>'codigo');
end $$;

-- Trazer para o plano cartões que já existem no quadro da equipe (ou de um
-- grupo abaixo dele): {plano_id, ids:[...], pai_id?}. Entram sem datas.
create or replace function public.pj_itens_vincular(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_plano uuid := nullif(p->>'plano_id','')::uuid;
  v_pai   uuid := nullif(p->>'pai_id','')::uuid;
  v_g     integer;
  v_n     integer;
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_editor(v_plano) then return jsonb_build_object('status','sem_permissao'); end if;
  if v_pai is not null and not exists (select 1 from pj_itens where atividade_id = v_pai and plano_id = v_plano) then
    return jsonb_build_object('status','invalido','campo','pai_id');
  end if;
  v_g := public.pj_plano_grupo(v_plano);
  with novos as (
    select a.id, a.prazo, row_number() over (order by a.seq) as k
      from atividades a
     where a.id in (select x::uuid from jsonb_array_elements_text(
                      case when jsonb_typeof(p->'ids') = 'array' then p->'ids' else '[]'::jsonb end) t(x)
                     where x ~ '^[0-9a-f-]{36}$')
       and not a.arquivada
       and (a.grupo_id = v_g or a.grupo_id in (select public.grupo_descendentes(v_g)))
       and public.posso_editar_atividade(a.id)
       and not exists (select 1 from pj_itens i where i.atividade_id = a.id)
  )
  insert into pj_itens (atividade_id, plano_id, pai_id, ordem, modo, inicio, duracao)
  select n.id, v_plano, v_pai,
         (select coalesce(max(ordem), 0) from pj_itens where plano_id = v_plano and pai_id is not distinct from v_pai) + n.k,
         'manual', n.prazo, case when n.prazo is null then null else 1 end
    from novos n;
  get diagnostics v_n = row_count;
  return jsonb_build_object('status','ok','n',v_n);
end $$;

-- Salvar vários itens de uma vez: o que o Gantt, a EAP e o motor de
-- cronograma mandam. {plano_id, itens:[{id, campo: valor, ...}]}.
-- Campos: pai_id, ordem, tipo, modo, inicio, prazo (o fim, que é o prazo
-- do cartão), duracao, restricao, restricao_data, data_limite, progresso,
-- inicio_real, fim_real, restante_h, custo_fixo, estimativa_h,
-- folga_total, critica. Só muda o que vem. Tudo ou nada: a lista inteira
-- é conferida antes de qualquer escrita.
-- Quem tinha prazo e teve o prazo mudado pelo cronograma recebe UM aviso
-- por chamada, com a conta das suas atividades que mudaram.
create or replace function public.pj_itens_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_reg    integer := public.portal_registro_atual();
  v_plano  uuid    := nullif(p->>'plano_id','')::uuid;
  v_editor boolean;
  v_it     jsonb;
  v_id     uuid;
  v_i      pj_itens%rowtype;
  v_a      atividades%rowtype;
  v_tipo   text; v_res text; v_resd date; v_ini date; v_fim date; v_dur integer; v_pai uuid;
  v_ir date; v_fr date;
  v_n      integer := 0;
  v_avisar jsonb := '{}'::jsonb;
  v_k      text;
  v_cod    text;
  v_st     text;
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  if coalesce(jsonb_typeof(p->'itens'), '') <> 'array' or jsonb_array_length(p->'itens') > 5000 then
    return jsonb_build_object('status','invalido','campo','itens');
  end if;
  perform pg_advisory_xact_lock(hashtext('pj_plano'), hashtext(v_plano::text));
  v_editor := public.pj_editor(v_plano);

  -- 1. conferir tudo
  for v_it in select * from jsonb_array_elements(p->'itens') loop
    begin
      v_id := nullif(v_it->>'id','')::uuid;
    exception when others then return jsonb_build_object('status','invalido','campo','id'); end;
    select * into v_i from pj_itens where atividade_id = v_id and plano_id = v_plano;
    if not found then return jsonb_build_object('status','nao_encontrado','id',v_id); end if;
    if not (v_editor or public.posso_editar_atividade(v_id)) then
      return jsonb_build_object('status','sem_permissao','id',v_id);
    end if;
    select * into v_a from atividades where id = v_id;
    begin
      v_tipo := case when v_it ? 'tipo' then v_it->>'tipo' else v_i.tipo end;
      v_res  := case when v_it ? 'restricao' then coalesce(nullif(v_it->>'restricao',''), 'asap') else v_i.restricao end;
      v_resd := case when v_it ? 'restricao_data' then nullif(v_it->>'restricao_data','')::date else v_i.restricao_data end;
      v_ini  := case when v_it ? 'inicio' then nullif(v_it->>'inicio','')::date else v_i.inicio end;
      v_fim  := case when v_it ? 'prazo'  then nullif(v_it->>'prazo','')::date  else v_a.prazo end;
      v_dur  := case when v_it ? 'duracao' then nullif(v_it->>'duracao','')::integer else v_i.duracao end;
      v_pai  := case when v_it ? 'pai_id' then nullif(v_it->>'pai_id','')::uuid else v_i.pai_id end;
      v_ir   := case when v_it ? 'inicio_real' then nullif(v_it->>'inicio_real','')::date else v_i.inicio_real end;
      v_fr   := case when v_it ? 'fim_real' then nullif(v_it->>'fim_real','')::date else v_i.fim_real end;
      perform nullif(v_it->>'ordem','')::numeric, nullif(v_it->>'progresso','')::numeric,
              nullif(v_it->>'restante_h','')::numeric, nullif(v_it->>'custo_fixo','')::numeric,
              nullif(v_it->>'estimativa_h','')::numeric, nullif(v_it->>'folga_total','')::integer,
              nullif(v_it->>'critica','')::boolean, nullif(v_it->>'data_limite','')::date;
    exception when others then
      return jsonb_build_object('status','invalido','id',v_id,'detalhe',sqlerrm);
    end;
    if v_tipo not in ('tarefa','fase','marco') then return jsonb_build_object('status','invalido','id',v_id,'campo','tipo'); end if;
    if v_it ? 'modo' and coalesce(v_it->>'modo','') not in ('automatico','manual') then
      return jsonb_build_object('status','invalido','id',v_id,'campo','modo'); end if;
    if v_res not in ('asap','alap','mso','mfo','snet','snlt','fnet','fnlt') then
      return jsonb_build_object('status','invalido','id',v_id,'campo','restricao'); end if;
    if v_res not in ('asap','alap') and v_resd is null then
      return jsonb_build_object('status','invalido','id',v_id,'campo','restricao_data'); end if;
    if v_tipo = 'marco' and coalesce(v_dur, 0) <> 0 then
      return jsonb_build_object('status','invalido','id',v_id,'campo','duracao'); end if;
    if v_fim is not null and v_ini is not null and v_fim < v_ini then
      return jsonb_build_object('status','invalido','id',v_id,'campo','prazo'); end if;
    if v_fr is not null and v_ir is not null and v_fr < v_ir then
      return jsonb_build_object('status','invalido','id',v_id,'campo','fim_real'); end if;
    if v_it ? 'progresso' and coalesce(nullif(v_it->>'progresso','')::numeric, 0) not between 0 and 100 then
      return jsonb_build_object('status','invalido','id',v_id,'campo','progresso'); end if;
    if v_it ? 'estimativa_h' and coalesce(nullif(v_it->>'estimativa_h','')::numeric, 0) not between 0 and 9999.9 then
      return jsonb_build_object('status','invalido','id',v_id,'campo','estimativa_h'); end if;
    if v_it ? 'pai_id' and v_pai is not null then
      if not exists (select 1 from pj_itens where atividade_id = v_pai and plano_id = v_plano) then
        return jsonb_build_object('status','invalido','id',v_id,'campo','pai_id'); end if;
      -- o pai novo não pode estar abaixo do item (a EAP é uma árvore)
      if v_pai = v_id or exists (
           with recursive acima(id) as (
             select v_pai union
             select i.pai_id from pj_itens i join acima on i.atividade_id = acima.id where i.pai_id is not null)
           select 1 from acima where id = v_id) then
        return jsonb_build_object('status','invalido','id',v_id,'campo','pai_id','detalhe','ciclo');
      end if;
      if public.pj_hierarquia_conflita(v_id, v_pai) then
        return jsonb_build_object('status','invalido','id',v_id,'campo','pai_id','detalhe','dependencia');
      end if;
    end if;
  end loop;

  -- 2. gravar
  for v_it in select * from jsonb_array_elements(p->'itens') loop
    v_id := (v_it->>'id')::uuid;
    select * into v_i from pj_itens where atividade_id = v_id;
    select * into v_a from atividades where id = v_id;
    v_res := case when v_it ? 'restricao' then coalesce(nullif(v_it->>'restricao',''), 'asap') else v_i.restricao end;
    update pj_itens set
      pai_id         = case when v_it ? 'pai_id'      then nullif(v_it->>'pai_id','')::uuid else pai_id end,
      ordem          = coalesce(nullif(v_it->>'ordem','')::numeric, ordem),
      tipo           = coalesce(nullif(v_it->>'tipo',''), tipo),
      modo           = coalesce(nullif(v_it->>'modo',''), modo),
      inicio         = case when v_it ? 'inicio'      then nullif(v_it->>'inicio','')::date else inicio end,
      duracao        = case when coalesce(nullif(v_it->>'tipo',''), tipo) = 'marco' then 0
                            when v_it ? 'duracao'     then nullif(v_it->>'duracao','')::integer else duracao end,
      restricao      = v_res,
      restricao_data = case when v_res in ('asap','alap') then null
                            when v_it ? 'restricao_data' then nullif(v_it->>'restricao_data','')::date else restricao_data end,
      data_limite    = case when v_it ? 'data_limite' then nullif(v_it->>'data_limite','')::date else data_limite end,
      progresso      = coalesce(nullif(v_it->>'progresso','')::numeric, progresso),
      progresso_antes = case when nullif(v_it->>'progresso','')::numeric >= 100 and progresso < 100 then progresso
                             when nullif(v_it->>'progresso','')::numeric < 100 then null
                             else progresso_antes end,
      inicio_real    = case when v_it ? 'inicio_real' then nullif(v_it->>'inicio_real','')::date else inicio_real end,
      fim_real       = case when v_it ? 'fim_real'    then nullif(v_it->>'fim_real','')::date else fim_real end,
      restante_h     = case when v_it ? 'restante_h'  then nullif(v_it->>'restante_h','')::numeric else restante_h end,
      custo_fixo     = coalesce(nullif(v_it->>'custo_fixo','')::numeric, custo_fixo),
      folga_total    = case when v_it ? 'folga_total' then nullif(v_it->>'folga_total','')::integer else folga_total end,
      critica        = coalesce(nullif(v_it->>'critica','')::boolean, critica),
      calculado_em   = case when v_it ? 'folga_total' or v_it ? 'critica' then now() else calculado_em end,
      atualizado_em  = now()
    where atividade_id = v_id;

    -- o fim é o prazo do cartão
    if v_it ? 'prazo' and nullif(v_it->>'prazo','')::date is distinct from v_a.prazo then
      update atividades set prazo = nullif(v_it->>'prazo','')::date, atualizado_em = now() where id = v_id;
      insert into atividade_log (atividade_id, registro, tipo, campo, de, para)
      values (v_id, v_reg, 'prazo', 'prazo', v_a.prazo::text, nullif(v_it->>'prazo',''));
      if v_a.prazo is not null and v_a.status <> 'concluida' then
        foreach v_k in array coalesce((select array_agg(x::text) from unnest(array[v_a.responsavel] || v_a.pessoas) x where x is not null), '{}'::text[]) loop
          v_avisar := jsonb_set(v_avisar, array[v_k], to_jsonb(coalesce((v_avisar->>v_k)::integer, 0) + 1));
        end loop;
      end if;
    end if;
    if v_it ? 'estimativa_h' and nullif(v_it->>'estimativa_h','')::numeric is distinct from v_a.estimativa_h then
      update atividades set estimativa_h = nullif(v_it->>'estimativa_h','')::numeric, atualizado_em = now() where id = v_id;
    end if;
    -- o progresso do dia, para o valor agregado ao longo do tempo
    if (v_it ? 'progresso' and nullif(v_it->>'progresso','')::numeric is distinct from v_i.progresso)
       or (v_it ? 'restante_h' and nullif(v_it->>'restante_h','')::numeric is distinct from v_i.restante_h) then
      insert into pj_progresso_hist (atividade_id, data, progresso, restante_h, registro)
      select v_id, public.pj_hoje(), i.progresso, i.restante_h, v_reg from pj_itens i where i.atividade_id = v_id
      on conflict (atividade_id, data) do update
        set progresso = excluded.progresso, restante_h = excluded.restante_h, registro = excluded.registro;
    end if;
    -- o progresso puxa o status do cartão: começou, está fazendo; 100 %,
    -- concluída; reaberta, volta a fazendo. Pelo atividade_editar: o
    -- histórico e os avisos são os do portal. Quem edita o plano sem
    -- escrever no quadro do cartão fica sem a troca (o editar recusa).
    if v_it ? 'progresso' and nullif(v_it->>'progresso','') is not null then
      v_st := case when (v_it->>'progresso')::numeric >= 100 and v_a.status <> 'concluida' then 'concluida'
                   when (v_it->>'progresso')::numeric < 100 and v_a.status = 'concluida' then 'fazendo'
                   when (v_it->>'progresso')::numeric > 0 and v_a.status in ('backlog','a_fazer') then 'fazendo' end;
      if v_st is not null then
        perform public.atividade_editar(jsonb_build_object('id', v_id, 'status', v_st));
      end if;
    end if;
    v_n := v_n + 1;
  end loop;

  -- 3. um aviso por pessoa, com a conta
  v_cod := public.pj_plano_codigo(v_plano);
  for v_k in select jsonb_object_keys(v_avisar) loop
    perform public.notificar(array[v_k::integer], 'atividade_prazo',
      v_cod || ': o cronograma mudou',
      case when (v_avisar->>v_k)::integer = 1 then 'Uma atividade sua tem novo prazo.'
           else (v_avisar->>v_k) || ' atividades suas têm novo prazo.' end,
      public.pj_link('p/' || v_cod || '/gantt'));
  end loop;
  update pj_planos set atualizado_em = now() where id = v_plano;
  return jsonb_build_object('status','ok','n',v_n);
end $$;

-- Tirar um item do plano: {id, arquivar?}. Os filhos sobem para o pai
-- dele; as dependências e as alocações saem junto. Com arquivar, o cartão
-- também é arquivado (pede escrita no quadro dono, como no portal); sem,
-- ele continua no quadro, fora do cronograma.
create or replace function public.pj_item_remover(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_reg integer := public.portal_registro_atual();
  v_id  uuid := nullif(p->>'id','')::uuid;
  v_i   pj_itens%rowtype;
  v_a   atividades%rowtype;
  v_arq boolean := coalesce(nullif(p->>'arquivar','')::boolean, false);
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into v_i from pj_itens where atividade_id = v_id;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  select * into v_a from atividades where id = v_id;
  if not (public.pj_editor(v_i.plano_id) or public.posso_editar_atividade(v_id)) then
    return jsonb_build_object('status','sem_permissao'); end if;
  if v_arq and not public.sou_do_grupo(v_a.grupo_id) then
    return jsonb_build_object('status','sem_permissao','campo','arquivar'); end if;
  perform pg_advisory_xact_lock(hashtext('pj_plano'), hashtext(v_i.plano_id::text));
  update pj_itens set pai_id = v_i.pai_id, atualizado_em = now() where pai_id = v_id;
  delete from pj_itens where atividade_id = v_id;
  delete from pj_quadro_cartoes where atividade_id = v_id;
  if v_arq and not v_a.arquivada then
    update atividades set arquivada = true, atualizado_em = now() where id = v_id;
    insert into atividade_log (atividade_id, registro, tipo, campo) values (v_id, v_reg, 'arquivou', 'arquivada');
  end if;
  return jsonb_build_object('status','ok','codigo',v_a.codigo);
end $$;

-- ============================================================
-- 16. DEPENDÊNCIAS
-- ------------------------------------------------------------
-- {id?, de_id, para_id, tipo, defasagem, descricao}. As de agendamento
-- (fs, ss, ff, sf) não fecham ciclo e não ligam um item a quem está acima
-- ou abaixo dele na EAP (o resumo já contém o filho).
create or replace function public.pj_relacao_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_reg  integer := public.portal_registro_atual();
  v_rid  uuid    := nullif(p->>'id','')::uuid;
  v_r    pj_relacoes%rowtype;
  v_de   uuid;
  v_para uuid;
  v_tipo text    := coalesce(nullif(p->>'tipo',''), 'fs');
  v_def  integer;
  v_pd   uuid; v_pp uuid;
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  if v_rid is not null then
    select * into v_r from pj_relacoes where id = v_rid;
    if not found then return jsonb_build_object('status','nao_encontrado'); end if;
    v_de := v_r.de_id; v_para := v_r.para_id;
  else
    begin
      v_de := nullif(p->>'de_id','')::uuid; v_para := nullif(p->>'para_id','')::uuid;
    exception when others then return jsonb_build_object('status','invalido','campo','ids'); end;
  end if;
  begin
    v_def := coalesce(nullif(p->>'defasagem','')::integer, 0);
  exception when others then return jsonb_build_object('status','invalido','campo','defasagem'); end;
  if v_tipo not in ('fs','ss','ff','sf','relaciona','bloqueia','duplica','inclui','requer') then
    return jsonb_build_object('status','invalido','campo','tipo'); end if;
  if v_def not between -2000 and 2000 then return jsonb_build_object('status','invalido','campo','defasagem'); end if;
  if v_de is null or v_para is null or v_de = v_para then return jsonb_build_object('status','invalido','campo','ids'); end if;
  select plano_id into v_pd from pj_itens where atividade_id = v_de;
  select plano_id into v_pp from pj_itens where atividade_id = v_para;
  if v_pd is null or v_pp is null then return jsonb_build_object('status','nao_encontrado'); end if;
  -- quem escreve no sucessor, e vê o predecessor (que pode ser de outro plano)
  if not ((public.pj_editor(v_pp) or public.posso_editar_atividade(v_para)) and public.posso_ver_atividade(v_de)) then
    return jsonb_build_object('status','sem_permissao'); end if;
  if v_rid is null and exists (select 1 from pj_relacoes where (de_id, para_id) in ((v_de, v_para), (v_para, v_de))) then
    return jsonb_build_object('status','duplicado'); end if;

  if v_tipo in ('fs','ss','ff','sf') then
    if exists (with recursive acima(id) as (
                 select pai_id from pj_itens where atividade_id = v_para and pai_id is not null union
                 select i.pai_id from pj_itens i join acima on i.atividade_id = acima.id where i.pai_id is not null)
               select 1 from acima where id = v_de)
       or exists (with recursive acima(id) as (
                 select pai_id from pj_itens where atividade_id = v_de and pai_id is not null union
                 select i.pai_id from pj_itens i join acima on i.atividade_id = acima.id where i.pai_id is not null)
               select 1 from acima where id = v_para) then
      return jsonb_build_object('status','invalido','campo','hierarquia');
    end if;
    if exists (with recursive cam(id) as (
                 select v_para union
                 select r.para_id from pj_relacoes r join cam on r.de_id = cam.id
                  where r.tipo in ('fs','ss','ff','sf') and r.id is distinct from v_rid)
               select 1 from cam where id = v_de) then
      return jsonb_build_object('status','ciclo');
    end if;
  end if;

  if v_rid is null then
    insert into pj_relacoes (de_id, para_id, tipo, defasagem, descricao, criado_por)
    values (v_de, v_para, v_tipo, v_def, nullif(btrim(p->>'descricao'),''), v_reg)
    returning id into v_rid;
  else
    update pj_relacoes set tipo = v_tipo, defasagem = v_def,
           descricao = case when p ? 'descricao' then nullif(btrim(p->>'descricao'),'') else descricao end
     where id = v_rid;
  end if;
  return jsonb_build_object('status','ok','id',v_rid);
end $$;

create or replace function public.pj_relacao_excluir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_r pj_relacoes%rowtype; v_pp uuid;
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into v_r from pj_relacoes where id = nullif(p->>'id','')::uuid;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  select plano_id into v_pp from pj_itens where atividade_id = v_r.para_id;
  if not (public.pj_editor(v_pp) or public.posso_editar_atividade(v_r.para_id)
          or public.posso_editar_atividade(v_r.de_id)) then
    return jsonb_build_object('status','sem_permissao'); end if;
  delete from pj_relacoes where id = v_r.id;
  return jsonb_build_object('status','ok');
end $$;

-- ============================================================
-- 17. LINHAS DE BASE
-- ------------------------------------------------------------
-- {plano_id, numero, nome?}: fotografa o plano inteiro. Salvar de novo o
-- mesmo número substitui a fotografia.
create or replace function public.pj_linha_base_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_plano uuid := nullif(p->>'plano_id','')::uuid;
  v_num   smallint;
  v_lb    uuid;
  v_n     integer;
begin
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_gestor(v_plano) then return jsonb_build_object('status','sem_permissao'); end if;
  begin v_num := coalesce(nullif(p->>'numero','')::smallint, 0);
  exception when others then return jsonb_build_object('status','invalido','campo','numero'); end;
  if v_num not between 0 and 10 then return jsonb_build_object('status','invalido','campo','numero'); end if;
  perform pg_advisory_xact_lock(hashtext('pj_plano'), hashtext(v_plano::text));
  insert into pj_linhas_base (plano_id, numero, nome, criado_por)
  values (v_plano, v_num, coalesce(nullif(btrim(p->>'nome'),''), 'Linha de base ' || v_num), public.portal_registro_atual())
  on conflict (plano_id, numero) do update
    set nome = excluded.nome, criado_por = excluded.criado_por, criado_em = now()
  returning id into v_lb;
  delete from pj_linha_base_itens where linha_base_id = v_lb;
  insert into pj_linha_base_itens (linha_base_id, atividade_id, codigo, titulo, tipo, pai_id, ordem, inicio, fim,
                                   duracao, trabalho_h, custo, progresso)
  select v_lb, i.atividade_id, a.codigo, a.titulo, i.tipo, i.pai_id, i.ordem, i.inicio, a.prazo, i.duracao,
         a.estimativa_h, public.pj_custo_item(i.atividade_id), i.progresso
    from pj_itens i join atividades a on a.id = i.atividade_id
   where i.plano_id = v_plano and not a.arquivada;
  get diagnostics v_n = row_count;
  return jsonb_build_object('status','ok','id',v_lb,'n',v_n);
end $$;

create or replace function public.pj_linha_base_excluir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_lb pj_linhas_base%rowtype;
begin
  select * into v_lb from pj_linhas_base where id = nullif(p->>'id','')::uuid;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_gestor(v_lb.plano_id) then return jsonb_build_object('status','sem_permissao'); end if;
  delete from pj_linhas_base where id = v_lb.id;
  return jsonb_build_object('status','ok');
end $$;

-- ============================================================
-- 18. PESSOAS
-- ------------------------------------------------------------
-- As alocações de uma tarefa, a lista inteira:
-- {id, alocacoes:[{registro, unidades, trabalho_h?}]}. Quem é alocado e
-- ainda não está no cartão entra nele (responsável, se não houver; senão
-- nas outras pessoas), pelo atividade_editar: o aviso é o do portal.
create or replace function public.pj_alocacoes_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_id    uuid := nullif(p->>'id','')::uuid;
  v_i     pj_itens%rowtype;
  v_a     atividades%rowtype;
  v_regs  integer[];
  v_novos integer[];
  v_resp  integer;
  v_r     jsonb;
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into v_i from pj_itens where atividade_id = v_id;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not (public.pj_editor(v_i.plano_id) or public.posso_editar_atividade(v_id)) then
    return jsonb_build_object('status','sem_permissao'); end if;
  if coalesce(jsonb_typeof(p->'alocacoes'), '') <> 'array' then return jsonb_build_object('status','invalido','campo','alocacoes'); end if;
  begin
    create temp table if not exists pj_tmp_aloc (registro integer primary key, unidades numeric, trabalho_h numeric) on commit drop;
    truncate pj_tmp_aloc;
    insert into pj_tmp_aloc
    select (x->>'registro')::integer, coalesce(nullif(x->>'unidades','')::numeric, 1), nullif(x->>'trabalho_h','')::numeric
      from jsonb_array_elements(p->'alocacoes') x
    on conflict (registro) do update set unidades = excluded.unidades, trabalho_h = excluded.trabalho_h;
  exception when others then return jsonb_build_object('status','invalido','detalhe',sqlerrm); end;
  if exists (select 1 from pj_tmp_aloc t where t.unidades <= 0 or t.unidades > 10 or t.trabalho_h < 0
              or not exists (select 1 from membros m where m.registro = t.registro and not public.status_bloqueado(m.status))) then
    return jsonb_build_object('status','invalido','campo','alocacoes');
  end if;
  delete from pj_alocacoes where atividade_id = v_id and registro not in (select registro from pj_tmp_aloc);
  insert into pj_alocacoes (atividade_id, registro, unidades, trabalho_h)
  select v_id, registro, unidades, trabalho_h from pj_tmp_aloc
  on conflict (atividade_id, registro) do update set unidades = excluded.unidades, trabalho_h = excluded.trabalho_h;

  select array_agg(registro order by registro) into v_regs from pj_tmp_aloc;
  select * into v_a from atividades where id = v_id;
  v_novos := array(select unnest(coalesce(v_regs, '{}'))
                   except select unnest(array[v_a.responsavel] || v_a.pessoas));
  if cardinality(v_novos) > 0 then
    v_resp := coalesce(v_a.responsavel, v_novos[1]);
    v_r := public.atividade_editar(jsonb_build_object('id', v_id, 'responsavel', v_resp,
             'pessoas', to_jsonb(array(select distinct x from unnest(v_a.pessoas || v_novos) x where x is distinct from v_resp))));
    if v_r->>'status' <> 'ok' then return v_r; end if;
  end if;
  return jsonb_build_object('status','ok','n',coalesce(cardinality(v_regs), 0));
end $$;

-- O engajamento de uma pessoa no projeto (a distribuição de FTE):
-- {id?, plano_id, registro, inicio, fim, fte, papel?, estado?, observacao?}.
-- Quem gere o plano. A pessoa é avisada quando a alocação é confirmada.
create or replace function public.pj_engajamento_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_id    uuid := nullif(p->>'id','')::uuid;
  v_e     pj_engajamentos%rowtype;
  v_plano uuid;
  v_reg   integer;
  v_ini   date; v_fim date; v_fte numeric; v_est text;
  v_antes text;
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  if v_id is not null then
    select * into v_e from pj_engajamentos where id = v_id;
    if not found then return jsonb_build_object('status','nao_encontrado'); end if;
    v_plano := v_e.plano_id; v_antes := v_e.estado;
  else
    v_plano := nullif(p->>'plano_id','')::uuid;
  end if;
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_gestor(v_plano) then return jsonb_build_object('status','sem_permissao'); end if;
  begin
    v_reg := coalesce(nullif(p->>'registro','')::integer, v_e.registro);
    v_ini := coalesce(nullif(p->>'inicio','')::date, v_e.inicio);
    v_fim := coalesce(nullif(p->>'fim','')::date, v_e.fim);
    v_fte := coalesce(nullif(p->>'fte','')::numeric, v_e.fte);
    v_est := coalesce(nullif(p->>'estado',''), v_e.estado, 'proposto');
  exception when others then return jsonb_build_object('status','invalido','detalhe',sqlerrm); end;
  if v_reg is null or not exists (select 1 from membros where registro = v_reg and not public.status_bloqueado(status)) then
    return jsonb_build_object('status','invalido','campo','registro'); end if;
  if v_ini is null or v_fim is null or v_fim < v_ini then return jsonb_build_object('status','invalido','campo','datas'); end if;
  if v_fte is null or v_fte <= 0 or v_fte > 2 then return jsonb_build_object('status','invalido','campo','fte'); end if;
  if v_est not in ('proposto','confirmado') then return jsonb_build_object('status','invalido','campo','estado'); end if;
  if v_id is null then
    insert into pj_engajamentos (plano_id, registro, inicio, fim, fte, papel, estado, observacao, criado_por)
    values (v_plano, v_reg, v_ini, v_fim, round(v_fte, 2), nullif(btrim(p->>'papel'),''), v_est,
            nullif(btrim(p->>'observacao'),''), public.portal_registro_atual())
    returning id into v_id;
  else
    update pj_engajamentos set registro = v_reg, inicio = v_ini, fim = v_fim, fte = round(v_fte, 2), estado = v_est,
           papel = case when p ? 'papel' then nullif(btrim(p->>'papel'),'') else papel end,
           observacao = case when p ? 'observacao' then nullif(btrim(p->>'observacao'),'') else observacao end,
           atualizado_em = now()
     where id = v_id;
  end if;
  if v_est = 'confirmado' and v_antes is distinct from 'confirmado' then
    perform public.notificar(array[v_reg], 'atividade_alocacao',
      public.pj_plano_codigo(v_plano) || ': ' || public.pj_plano_nome(v_plano),
      'Você está alocado com ' || replace(trim(to_char(v_fte, 'FM0.00')), '.', ',') || ' FTE de '
        || to_char(v_ini, 'DD/MM/YYYY') || ' a ' || to_char(v_fim, 'DD/MM/YYYY') || '.',
      public.pj_link('p/' || public.pj_plano_codigo(v_plano) || '/recursos'));
  end if;
  return jsonb_build_object('status','ok','id',v_id);
end $$;

create or replace function public.pj_engajamento_excluir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_e pj_engajamentos%rowtype;
begin
  select * into v_e from pj_engajamentos where id = nullif(p->>'id','')::uuid;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_gestor(v_e.plano_id) then return jsonb_build_object('status','sem_permissao'); end if;
  delete from pj_engajamentos where id = v_e.id;
  return jsonb_build_object('status','ok');
end $$;

-- A capacidade semanal: {registro, desde, horas_semana, observacao?, excluir?}.
-- Cada um a sua; a gestão, a de qualquer um.
create or replace function public.pj_capacidade_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_eu  integer := public.portal_registro_atual();
  v_reg integer;
  v_de  date;
  v_h   numeric;
begin
  if v_eu is null then return jsonb_build_object('status','sem_registro'); end if;
  begin
    v_reg := coalesce(nullif(p->>'registro','')::integer, v_eu);
    v_de  := coalesce(nullif(p->>'desde','')::date, public.pj_hoje());
    v_h   := nullif(p->>'horas_semana','')::numeric;
  exception when others then return jsonb_build_object('status','invalido','detalhe',sqlerrm); end;
  if v_reg <> v_eu and not (public.eh_gestao() or public.doc_gestor()) then
    return jsonb_build_object('status','sem_permissao'); end if;
  if not exists (select 1 from membros where registro = v_reg) then return jsonb_build_object('status','nao_encontrado'); end if;
  if coalesce(nullif(p->>'excluir','')::boolean, false) then
    delete from pj_capacidades where registro = v_reg and desde = v_de;
    return jsonb_build_object('status','ok');
  end if;
  if v_h is null or v_h < 0 or v_h > 80 then return jsonb_build_object('status','invalido','campo','horas_semana'); end if;
  insert into pj_capacidades (registro, desde, horas_semana, observacao, definido_por)
  values (v_reg, v_de, v_h, nullif(btrim(p->>'observacao'),''), v_eu)
  on conflict (registro, desde) do update
    set horas_semana = excluded.horas_semana, observacao = excluded.observacao,
        definido_por = excluded.definido_por, definido_em = now();
  return jsonb_build_object('status','ok');
end $$;

-- A taxa da hora de uma pessoa: {registro, desde, valor_hora, excluir?}. Só a gestão.
create or replace function public.pj_taxa_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_reg integer; v_de date; v_v numeric;
begin
  if not public.pj_ve_custos() then return jsonb_build_object('status','sem_permissao'); end if;
  begin
    v_reg := nullif(p->>'registro','')::integer;
    v_de  := coalesce(nullif(p->>'desde','')::date, public.pj_hoje());
    v_v   := nullif(p->>'valor_hora','')::numeric;
  exception when others then return jsonb_build_object('status','invalido','detalhe',sqlerrm); end;
  if not exists (select 1 from membros where registro = v_reg) then return jsonb_build_object('status','nao_encontrado'); end if;
  if coalesce(nullif(p->>'excluir','')::boolean, false) then
    delete from pj_taxas where registro = v_reg and desde = v_de;
    return jsonb_build_object('status','ok');
  end if;
  if v_v is null or v_v < 0 then return jsonb_build_object('status','invalido','campo','valor_hora'); end if;
  insert into pj_taxas (registro, desde, valor_hora, definido_por)
  values (v_reg, v_de, v_v, public.portal_registro_atual())
  on conflict (registro, desde) do update set valor_hora = excluded.valor_hora,
    definido_por = excluded.definido_por, definido_em = now();
  return jsonb_build_object('status','ok');
end $$;

-- A configuração. Ler: a equipe toda, e a taxa padrão só quem vê custos;
-- pode_editar diz se a pessoa salva.
create or replace function public.pj_config_ler()
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare v_custos boolean := public.pj_ve_custos();
begin
  if not public.conta_ativa() then return jsonb_build_object('status','sem_permissao'); end if;
  return (select jsonb_build_object('status','ok',
             'horas_fte', c.horas_fte, 'capacidade_padrao_h', c.capacidade_padrao_h, 'horas_dia', c.horas_dia,
             'moeda', c.moeda, 'url_base', c.url_base, 'taxa_padrao', case when v_custos then c.taxa_padrao end,
             'sprint_semanas', c.sprint_semanas, 'sprint_inicio', c.sprint_inicio,
             'atualizado_em', c.atualizado_em, 'atualizado_por', c.atualizado_por,
             've_custos', v_custos,
             'pode_editar', public.papel_atual() = 'admin' or public.doc_gestor())
            from pj_config c where c.id);
end $$;

-- Salvar: admin e o PMO. Cada chave presente é conferida à parte, e a que
-- não serve volta em campo; a ausente fica como está. Os números aceitam
-- vírgula; taxa_padrao vazia (ou null) tira a taxa padrão. O dia de 1 FTE
-- não passa da semana de 1 FTE. A sprint dura de 1 a 8 semanas.
create or replace function public.pj_config_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  c     pj_config;
  n     pj_config;
  v_mud jsonb := '{}';
  v_k   text;
  v_t   text;
  v_v   numeric;
  v_d   date;
  v_ruim boolean;
begin
  if not (public.conta_ativa() and (public.papel_atual() = 'admin' or public.doc_gestor())) then
    return jsonb_build_object('status','sem_permissao','detalhe','A configuração é de admin, da liderança e do PMO.'); end if;
  if jsonb_typeof(p) is distinct from 'object' then return jsonb_build_object('status','invalido'); end if;
  select * into c from pj_config where id for update;

  foreach v_k in array array['horas_fte','capacidade_padrao_h','horas_dia','taxa_padrao'] loop
    continue when not p ? v_k;
    v_t := case when jsonb_typeof(p->v_k) in ('number','string') then nullif(btrim(p->>v_k), '') end;
    if v_t is null and jsonb_typeof(p->v_k) not in ('null','string') then
      return jsonb_build_object('status','invalido','campo',v_k); end if;
    v_v := null;
    if v_t is not null then
      if v_t !~ '^[0-9]{1,9}([.,][0-9]+)?$' then return jsonb_build_object('status','invalido','campo',v_k); end if;
      v_v := round(replace(v_t, ',', '.')::numeric, 2);
    end if;
    v_ruim := case v_k when 'horas_fte'           then v_v is null or v_v <= 0 or v_v > 80
                       when 'capacidade_padrao_h' then v_v is null or v_v > 80
                       when 'horas_dia'           then v_v is null or v_v <= 0 or v_v > 24
                       else coalesce(v_v >= 100000000, false) end;
    if v_ruim then return jsonb_build_object('status','invalido','campo',v_k); end if;
    v_mud := v_mud || jsonb_build_object(v_k, v_v);
  end loop;

  if p ? 'moeda' then
    v_t := upper(btrim(coalesce(p->>'moeda', '')));
    if jsonb_typeof(p->'moeda') is distinct from 'string' or v_t !~ '^[A-Z]{3}$' then
      return jsonb_build_object('status','invalido','campo','moeda'); end if;
    v_mud := v_mud || jsonb_build_object('moeda', v_t);
  end if;

  if p ? 'url_base' then
    v_t := rtrim(btrim(coalesce(p->>'url_base', '')), '/');
    if jsonb_typeof(p->'url_base') is distinct from 'string' or length(v_t) > 200
       or v_t !~ '^https?://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?(/[A-Za-z0-9._~%/-]*)?$' then
      return jsonb_build_object('status','invalido','campo','url_base'); end if;
    v_mud := v_mud || jsonb_build_object('url_base', v_t);
  end if;

  if p ? 'sprint_semanas' then
    v_t := case when jsonb_typeof(p->'sprint_semanas') in ('number','string') then btrim(p->>'sprint_semanas') end;
    if v_t is null or v_t !~ '^[1-8]$' then return jsonb_build_object('status','invalido','campo','sprint_semanas'); end if;
    v_mud := v_mud || jsonb_build_object('sprint_semanas', v_t::integer);
  end if;
  if p ? 'sprint_inicio' then
    v_t := case when jsonb_typeof(p->'sprint_inicio') = 'string' then btrim(p->>'sprint_inicio') end;
    v_d := null;
    if v_t ~ '^\d{4}-\d{2}-\d{2}$' then
      begin v_d := v_t::date; exception when others then v_d := null; end;
    end if;
    if v_d is null or v_d not between date '2000-01-01' and date '2100-12-31' then
      return jsonb_build_object('status','invalido','campo','sprint_inicio'); end if;
    v_mud := v_mud || jsonb_build_object('sprint_inicio', v_d);
  end if;

  n := jsonb_populate_record(c, to_jsonb(c) || v_mud);
  if n.horas_dia > n.horas_fte then
    return jsonb_build_object('status','invalido','campo', case when p ? 'horas_dia' then 'horas_dia' else 'horas_fte' end);
  end if;
  if n is not distinct from c then return jsonb_build_object('status','ok'); end if;
  update pj_config set horas_fte = n.horas_fte, capacidade_padrao_h = n.capacidade_padrao_h, horas_dia = n.horas_dia,
         taxa_padrao = n.taxa_padrao, moeda = n.moeda, url_base = n.url_base,
         sprint_semanas = n.sprint_semanas, sprint_inicio = n.sprint_inicio,
         atualizado_em = now(), atualizado_por = public.portal_registro_atual()
   where id;
  return jsonb_build_object('status','ok');
end $$;

-- ============================================================
-- 19. O CALENDÁRIO DO PLANO
-- ------------------------------------------------------------
-- Dia útil no plano: a exceção do plano manda; senão, o dia da semana
-- está em dias_uteis e não é feriado da equipe (calendario_itens do tipo
-- feriado, sem registro), se o plano usa os feriados.
create or replace function public.pj_dias_uteis(p_plano uuid, p_de date, p_ate date)
returns setof date language sql stable security definer
set search_path = public as $$
  with pl as (select dias_uteis, usar_feriados from pj_planos where id = p_plano)
  select d::date
    from generate_series(p_de::timestamp, p_ate::timestamp, interval '1 day') d
    left join pl on true
    left join pj_calendario_excecoes e on e.plano_id = p_plano and e.data = d::date
   where coalesce(e.util,
           extract(isodow from d)::smallint = any(coalesce(pl.dias_uteis, '{1,2,3,4,5}'::smallint[]))
           and not (coalesce(pl.usar_feriados, true) and exists (
                 select 1 from calendario_itens ci
                  where ci.tipo = 'feriado' and ci.registro is null
                    and d::date between ci.data_inicio and coalesce(ci.data_fim, ci.data_inicio))));
$$;

create or replace function public.pj_n_dias_uteis(p_plano uuid, p_de date, p_ate date)
returns integer language sql stable security definer
set search_path = public as $$
  select count(*)::integer from public.pj_dias_uteis(p_plano, p_de, p_ate);
$$;

-- ============================================================
-- 20. O CARTÃO E O CRONOGRAMA ANDAM JUNTOS
-- ------------------------------------------------------------
-- Quando o prazo ou o status de um cartão que está num plano muda (no
-- Projects ou no portal):
--   o prazo é o fim: a duração se refaz a partir do início (o marco
--   anda inteiro; sem início, ou com o prazo antes dele, a tarefa vira
--   de um dia, no prazo);
--   concluir põe 100 %, o fim real (hoje) e o início real, se faltava;
--   reabrir tira o fim real e devolve o progresso de antes de concluir;
--   começar (fazendo, revisão) marca o início real.
create or replace function public.tg_pj_atividade()
returns trigger language plpgsql security definer
set search_path = public as $$
declare
  v_i    pj_itens%rowtype;
  v_hoje date := public.pj_hoje();
begin
  select * into v_i from pj_itens where atividade_id = new.id;
  if not found then return null; end if;

  if new.prazo is distinct from old.prazo and new.prazo is not null then
    if v_i.tipo = 'marco' then
      update pj_itens set inicio = new.prazo, duracao = 0, atualizado_em = now() where atividade_id = new.id;
    elsif v_i.inicio is null or v_i.inicio > new.prazo then
      update pj_itens set inicio = new.prazo, duracao = 1, atualizado_em = now() where atividade_id = new.id;
    else
      update pj_itens set duracao = greatest(1, public.pj_n_dias_uteis(v_i.plano_id, v_i.inicio, new.prazo)),
                          atualizado_em = now()
       where atividade_id = new.id;
    end if;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'concluida' then
      update pj_itens set progresso = 100, restante_h = 0,
             progresso_antes = case when progresso < 100 then progresso else progresso_antes end,
             inicio_real = coalesce(inicio_real, least(coalesce(inicio, v_hoje), v_hoje)),
             fim_real    = coalesce(fim_real, greatest(v_hoje, coalesce(inicio_real, v_hoje))),
             atualizado_em = now()
       where atividade_id = new.id;
    elsif old.status = 'concluida' then
      update pj_itens set fim_real = null, restante_h = null,
             progresso = case when progresso >= 100 then coalesce(progresso_antes, 0) else progresso end,
             progresso_antes = null,
             atualizado_em = now()
       where atividade_id = new.id;
    end if;
    if new.status in ('fazendo','revisao') then
      update pj_itens set inicio_real = v_hoje, atualizado_em = now()
       where atividade_id = new.id and inicio_real is null;
    end if;
    insert into pj_progresso_hist (atividade_id, data, progresso, restante_h, registro)
    select i.atividade_id, v_hoje, i.progresso, i.restante_h, public.portal_registro_atual()
      from pj_itens i where i.atividade_id = new.id
    on conflict (atividade_id, data) do update
      set progresso = excluded.progresso, restante_h = excluded.restante_h, registro = excluded.registro;
  end if;
  return null;
end $$;
revoke execute on function public.tg_pj_atividade() from public, anon, authenticated;

drop trigger if exists pj_atividade on public.atividades;
create trigger pj_atividade after update of prazo, status on public.atividades
  for each row when (old.prazo is distinct from new.prazo or old.status is distinct from new.status)
  execute function public.tg_pj_atividade();

-- ============================================================
-- 21. HORAS (o apontamento)
-- ------------------------------------------------------------
-- {id?, plano_id, atividade_id?, data, horas, categoria?, descricao?,
--  registro?}. Cada um lança as suas, nos planos em que está (a equipe,
-- um engajamento ou uma tarefa em que escreve); a gestão do plano lança
-- por qualquer um. O que já foi aprovado só a gestão muda. Mudou, volta
-- para a aprovação.
create or replace function public.pj_horas_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_eu    integer := public.portal_registro_atual();
  v_id    uuid;
  v_h     pj_horas%rowtype;
  v_plano uuid;
  v_gest  boolean;
  v_reg   integer;
  v_ativ  uuid;
  v_data  date;
  v_horas numeric;
  v_cat   text;
  v_dia   numeric;
begin
  if v_eu is null then return jsonb_build_object('status','sem_registro'); end if;
  begin
    v_id := nullif(p->>'id','')::uuid;
    if v_id is not null then
      select * into v_h from pj_horas where id = v_id;
      if not found then return jsonb_build_object('status','nao_encontrado'); end if;
      v_plano := v_h.plano_id;
    else
      v_plano := nullif(p->>'plano_id','')::uuid;
    end if;
    v_reg   := coalesce(nullif(p->>'registro','')::integer, v_h.registro, v_eu);
    v_ativ  := case when p ? 'atividade_id' then nullif(p->>'atividade_id','')::uuid else v_h.atividade_id end;
    v_data  := coalesce(nullif(p->>'data','')::date, v_h.data, public.pj_hoje());
    v_horas := coalesce(nullif(p->>'horas','')::numeric, v_h.horas);
    v_cat   := coalesce(nullif(p->>'categoria',''), v_h.categoria, 'desenvolvimento');
  exception when others then return jsonb_build_object('status','invalido','detalhe',sqlerrm); end;
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  -- um lançamento novo, só nos planos que acompanham horas; os que já existem ainda se corrigem
  if v_id is null and not (select lanca_horas from pj_planos where id = v_plano) then
    return jsonb_build_object('status','sem_horas','detalhe',
      'Este plano não lança horas: o acompanhamento dele é por sprint. Quem gere o plano liga as horas nos ajustes.');
  end if;
  v_gest := public.pj_gestor(v_plano);

  if not v_gest then
    if v_reg <> v_eu or (v_id is not null and v_h.registro <> v_eu) then
      return jsonb_build_object('status','sem_permissao'); end if;
    if v_id is not null and v_h.estado = 'aprovado' then
      return jsonb_build_object('status','sem_permissao','campo','estado'); end if;
    if not (public.pj_editor(v_plano)
            or exists (select 1 from pj_engajamentos e where e.plano_id = v_plano and e.registro = v_eu)
            or (v_ativ is not null and public.posso_editar_atividade(v_ativ))) then
      return jsonb_build_object('status','sem_permissao'); end if;
  end if;
  if not exists (select 1 from membros where registro = v_reg) then return jsonb_build_object('status','invalido','campo','registro'); end if;
  if v_ativ is not null and not exists (select 1 from pj_itens where atividade_id = v_ativ and plano_id = v_plano) then
    return jsonb_build_object('status','invalido','campo','atividade_id'); end if;
  if v_horas is null or v_horas <= 0 or v_horas > 24 then return jsonb_build_object('status','invalido','campo','horas'); end if;
  if v_data > public.pj_hoje() then return jsonb_build_object('status','invalido','campo','data'); end if;
  if v_cat not in ('desenvolvimento','pesquisa','teste','documentacao','reuniao','gestao','outro') then
    return jsonb_build_object('status','invalido','campo','categoria'); end if;
  select coalesce(sum(horas), 0) into v_dia from pj_horas
   where registro = v_reg and data = v_data and id is distinct from v_id;
  if v_dia + v_horas > 24 then return jsonb_build_object('status','invalido','campo','horas','detalhe','dia'); end if;

  if v_id is null then
    insert into pj_horas (plano_id, atividade_id, registro, data, horas, categoria, descricao)
    values (v_plano, v_ativ, v_reg, v_data, round(v_horas, 2), v_cat, nullif(btrim(p->>'descricao'),''))
    returning id into v_id;
  else
    update pj_horas set
      atividade_id = v_ativ, registro = v_reg, data = v_data, horas = round(v_horas, 2), categoria = v_cat,
      descricao    = case when p ? 'descricao' then nullif(btrim(p->>'descricao'),'') else descricao end,
      -- a gestão corrigindo o lançamento de outra pessoa não reabre a aprovação
      estado       = case when v_gest and v_reg <> v_eu then estado else 'enviado' end,
      decidido_por = case when v_gest and v_reg <> v_eu then decidido_por end,
      decidido_em  = case when v_gest and v_reg <> v_eu then decidido_em end,
      motivo       = case when v_gest and v_reg <> v_eu then motivo end,
      atualizado_em = now()
    where id = v_id;
  end if;
  return jsonb_build_object('status','ok','id',v_id);
end $$;

create or replace function public.pj_horas_excluir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_h pj_horas%rowtype;
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into v_h from pj_horas where id = nullif(p->>'id','')::uuid;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not (public.pj_gestor(v_h.plano_id)
          or (v_h.registro = public.portal_registro_atual() and v_h.estado <> 'aprovado' and public.conta_ativa())) then
    return jsonb_build_object('status','sem_permissao'); end if;
  delete from pj_horas where id = v_h.id;
  return jsonb_build_object('status','ok');
end $$;

-- Aprovar ou recusar: {ids:[...], estado: aprovado|recusado|enviado, motivo?}.
-- A gestão do plano, nunca nas próprias horas. Recusar pede o motivo, e
-- quem lançou é avisado (um aviso por pessoa).
create or replace function public.pj_horas_decidir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_eu   integer := public.portal_registro_atual();
  v_est  text := p->>'estado';
  v_mot  text := nullif(btrim(p->>'motivo'),'');
  v_ids  uuid[];
  v_n    integer;
  r      record;
begin
  if v_eu is null then return jsonb_build_object('status','sem_registro'); end if;
  if v_est is null or v_est not in ('aprovado','recusado','enviado') then
    return jsonb_build_object('status','invalido','campo','estado'); end if;
  if v_est = 'recusado' and v_mot is null then return jsonb_build_object('status','invalido','campo','motivo'); end if;
  begin
    select coalesce(array_agg(distinct x::uuid), '{}') into v_ids
      from jsonb_array_elements_text(case when jsonb_typeof(p->'ids') = 'array' then p->'ids' else '[]'::jsonb end) t(x);
  exception when others then return jsonb_build_object('status','invalido','campo','ids'); end;
  if cardinality(v_ids) = 0 or cardinality(v_ids) > 2000 then return jsonb_build_object('status','invalido','campo','ids'); end if;
  if (select count(*) from pj_horas where id = any(v_ids)) <> cardinality(v_ids) then
    return jsonb_build_object('status','nao_encontrado'); end if;
  if exists (select 1 from pj_horas h where h.id = any(v_ids) and h.registro = v_eu) then
    return jsonb_build_object('status','sem_permissao','campo','proprias'); end if;
  if exists (select 1 from (select distinct plano_id from pj_horas where id = any(v_ids)) x where not public.pj_gestor(x.plano_id)) then
    return jsonb_build_object('status','sem_permissao'); end if;

  update pj_horas set estado = v_est,
         decidido_por = case when v_est = 'enviado' then null else v_eu end,
         decidido_em  = case when v_est = 'enviado' then null else now() end,
         motivo       = case when v_est = 'recusado' then v_mot end,
         atualizado_em = now()
   where id = any(v_ids) and estado is distinct from v_est;
  get diagnostics v_n = row_count;

  if v_est = 'recusado' then
    for r in select h.registro, h.plano_id, count(*) as n from pj_horas h where h.id = any(v_ids)
              group by h.registro, h.plano_id loop
      perform public.notificar(array[r.registro], 'atividade_horas',
        public.pj_plano_codigo(r.plano_id) || ': horas recusadas',
        case when r.n = 1 then 'Um lançamento de horas foi recusado: ' else r.n || ' lançamentos de horas foram recusados: ' end || v_mot,
        public.pj_link('p/' || public.pj_plano_codigo(r.plano_id) || '/horas'));
    end loop;
  end if;
  return jsonb_build_object('status','ok','n',v_n);
end $$;

-- ============================================================
-- 22. RISCOS, PROBLEMAS, PREMISSAS E DECISÕES
-- ------------------------------------------------------------
-- {id?, plano_id, tipo, titulo, descricao, probabilidade, impacto,
--  estrategia, resposta, gatilho, responsavel, status, revisar_em,
--  atividades:[ids], mencionados:[registros]}. Quem edita o plano.
create or replace function public.pj_risco_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_eu    integer := public.portal_registro_atual();
  v_id    uuid;
  v_r     pj_riscos%rowtype;
  v_plano uuid;
  v_resp  integer;
  v_ativs uuid[];
  v_menc  integer[];
  v_cod   text;
  v_tit   text;
  v_rotulo text;
  v_antes integer;
begin
  if v_eu is null then return jsonb_build_object('status','sem_registro'); end if;
  begin
    v_id := nullif(p->>'id','')::uuid;
    if v_id is not null then
      select * into v_r from pj_riscos where id = v_id;
      if not found then return jsonb_build_object('status','nao_encontrado'); end if;
      v_plano := v_r.plano_id;
      v_antes := v_r.responsavel;
    else
      v_plano := nullif(p->>'plano_id','')::uuid;
    end if;
    v_resp := case when p ? 'responsavel' then nullif(p->>'responsavel','')::integer else v_r.responsavel end;
    if p ? 'atividades' then
      -- na ordem em que vieram, sem repetir
      select coalesce(array_agg(d.u order by d.k), '{}') into v_ativs
        from (select distinct on (x::uuid) x::uuid as u, k
                from jsonb_array_elements_text(case when jsonb_typeof(p->'atividades') = 'array' then p->'atividades' else '[]'::jsonb end)
                     with ordinality t(x, k)
               where exists (select 1 from pj_itens i where i.atividade_id = x::uuid and i.plano_id = v_plano)
               order by x::uuid, k) d;
    end if;
  exception when others then return jsonb_build_object('status','invalido','detalhe',sqlerrm); end;
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_editor(v_plano) then return jsonb_build_object('status','sem_permissao'); end if;
  if v_resp is not null and not exists (select 1 from membros where registro = v_resp) then
    return jsonb_build_object('status','invalido','campo','responsavel'); end if;
  v_tit := coalesce(nullif(btrim(p->>'titulo'),''), v_r.titulo);
  if v_tit is null then return jsonb_build_object('status','invalido','campo','titulo'); end if;

  begin
    if v_id is null then
      insert into pj_riscos (plano_id, tipo, titulo, descricao, probabilidade, impacto, estrategia, resposta, gatilho,
                             responsavel, status, revisar_em, atividades, criado_por)
      values (v_plano, coalesce(nullif(p->>'tipo',''), 'risco'), v_tit, nullif(btrim(p->>'descricao'),''),
              nullif(p->>'probabilidade','')::smallint, nullif(p->>'impacto','')::smallint,
              nullif(p->>'estrategia',''), nullif(btrim(p->>'resposta'),''), nullif(btrim(p->>'gatilho'),''),
              v_resp, coalesce(nullif(p->>'status',''), 'aberto'), nullif(p->>'revisar_em','')::date,
              coalesce(v_ativs, '{}'), v_eu)
      returning * into v_r;
    else
      update pj_riscos set
        tipo          = coalesce(nullif(p->>'tipo',''), tipo),
        titulo        = v_tit,
        descricao     = case when p ? 'descricao' then nullif(btrim(p->>'descricao'),'') else descricao end,
        probabilidade = case when p ? 'probabilidade' then nullif(p->>'probabilidade','')::smallint else probabilidade end,
        impacto       = case when p ? 'impacto' then nullif(p->>'impacto','')::smallint else impacto end,
        estrategia    = case when p ? 'estrategia' then nullif(p->>'estrategia','') else estrategia end,
        resposta      = case when p ? 'resposta' then nullif(btrim(p->>'resposta'),'') else resposta end,
        gatilho       = case when p ? 'gatilho' then nullif(btrim(p->>'gatilho'),'') else gatilho end,
        responsavel   = v_resp,
        status        = coalesce(nullif(p->>'status',''), status),
        revisar_em    = case when p ? 'revisar_em' then nullif(p->>'revisar_em','')::date else revisar_em end,
        atividades    = coalesce(v_ativs, atividades),
        atualizado_em = now()
      where id = v_id
      returning * into v_r;
    end if;
  exception when check_violation or invalid_text_representation or invalid_datetime_format
                  or numeric_value_out_of_range or datetime_field_overflow then
    return jsonb_build_object('status','invalido','detalhe',sqlerrm);
  end;

  v_cod := public.pj_plano_codigo(v_plano);
  v_rotulo := case v_r.tipo when 'risco' then 'este risco' when 'problema' then 'este problema'
                            when 'premissa' then 'esta premissa' else 'esta decisão' end;
  -- quem passou a responder é avisado; as menções do texto também
  if v_resp is not null and v_resp is distinct from v_antes then
    perform public.notificar(array[v_resp], 'atividade_risco', v_r.codigo || ' — ' || v_r.titulo,
      'Você é responsável por ' || v_rotulo || ' (' || v_cod || ').',
      public.pj_link('p/' || v_cod || '/riscos/' || v_r.codigo));
  end if;
  v_menc := array(select unnest(public.pj_registros_de(p->'mencionados')) except select v_resp where v_resp is not null);
  if cardinality(v_menc) > 0 then
    perform public.notificar(v_menc, 'atividade_mencao', v_r.codigo || ' — ' || v_r.titulo,
      'Você foi mencionado em ' || v_rotulo || ' (' || v_cod || ').',
      public.pj_link('p/' || v_cod || '/riscos/' || v_r.codigo));
  end if;
  return jsonb_build_object('status','ok','id',v_r.id,'codigo',v_r.codigo);
end $$;

create or replace function public.pj_risco_excluir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_r pj_riscos%rowtype;
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into v_r from pj_riscos where id = nullif(p->>'id','')::uuid;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not (public.pj_gestor(v_r.plano_id)
          or (v_r.criado_por = public.portal_registro_atual() and public.pj_editor(v_r.plano_id))) then
    return jsonb_build_object('status','sem_permissao'); end if;
  delete from pj_riscos where id = v_r.id;
  return jsonb_build_object('status','ok');
end $$;

-- ============================================================
-- 23. RELATÓRIOS DE STATUS
-- ------------------------------------------------------------
-- {id?, plano_id, data?, saude, resumo, realizacoes?, proximos?,
--  mencionados?, avisar_equipe?}. Quem gere o plano. O relatório guarda
-- a fotografia dos indicadores do dia; o mais recente dá a saúde do
-- plano. Com avisar_equipe, a equipe e quem está engajado são avisados.
create or replace function public.pj_status_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_eu    integer := public.portal_registro_atual();
  v_id    uuid;
  v_s     pj_status%rowtype;
  v_plano uuid;
  v_data  date;
  v_saude text;
  v_res   text;
  v_cod   text;
  v_regs  integer[];
begin
  if v_eu is null then return jsonb_build_object('status','sem_registro'); end if;
  begin
    v_id := nullif(p->>'id','')::uuid;
    if v_id is not null then
      select * into v_s from pj_status where id = v_id;
      if not found then return jsonb_build_object('status','nao_encontrado'); end if;
      v_plano := v_s.plano_id;
    else
      v_plano := nullif(p->>'plano_id','')::uuid;
    end if;
    v_data := coalesce(nullif(p->>'data','')::date, v_s.data, public.pj_hoje());
  exception when others then return jsonb_build_object('status','invalido','detalhe',sqlerrm); end;
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_gestor(v_plano) then return jsonb_build_object('status','sem_permissao'); end if;
  v_saude := coalesce(nullif(p->>'saude',''), v_s.saude);
  v_res   := coalesce(nullif(btrim(p->>'resumo'),''), v_s.resumo);
  if v_saude is null or v_saude not in ('nao_iniciado','no_prazo','em_risco','fora_do_prazo','concluido','descontinuado') then
    return jsonb_build_object('status','invalido','campo','saude'); end if;
  if v_res is null then return jsonb_build_object('status','invalido','campo','resumo'); end if;

  if v_id is null then
    insert into pj_status (plano_id, data, saude, resumo, realizacoes, proximos, indicadores, autor)
    values (v_plano, v_data, v_saude, v_res, nullif(btrim(p->>'realizacoes'),''), nullif(btrim(p->>'proximos'),''),
            coalesce(public.pj_indicadores(v_plano), '{}'::jsonb) - 'status', v_eu)
    returning id into v_id;
  else
    update pj_status set data = v_data, saude = v_saude, resumo = v_res,
           realizacoes = case when p ? 'realizacoes' then nullif(btrim(p->>'realizacoes'),'') else realizacoes end,
           proximos    = case when p ? 'proximos' then nullif(btrim(p->>'proximos'),'') else proximos end,
           indicadores = case when coalesce(nullif(p->>'atualizar_indicadores','')::boolean, false)
                              then coalesce(public.pj_indicadores(v_plano), '{}'::jsonb) - 'status' else indicadores end
     where id = v_id;
  end if;
  -- o mais recente manda na saúde do plano
  if not exists (select 1 from pj_status where plano_id = v_plano and id <> v_id
                  and (data > v_data or (data = v_data and criado_em > (select criado_em from pj_status where id = v_id)))) then
    update pj_planos set saude = v_saude, saude_texto = left(v_res, 500), atualizado_em = now() where id = v_plano;
  end if;

  v_cod := public.pj_plano_codigo(v_plano);
  v_regs := public.pj_registros_de(p->'mencionados');
  if coalesce(nullif(p->>'avisar_equipe','')::boolean, false) then
    v_regs := v_regs || array(
      select m.registro from membros m
       where not public.status_bloqueado(m.status)
         and (public.esta_no_grupo(public.pj_plano_grupo(v_plano), m.registro)
              or exists (select 1 from pj_engajamentos e where e.plano_id = v_plano and e.registro = m.registro
                           and e.fim >= v_data)));
  end if;
  if cardinality(v_regs) > 0 then
    perform public.notificar(v_regs, 'atividade_status',
      v_cod || ': relatório de status de ' || to_char(v_data, 'DD/MM'),
      'Saúde: ' || case v_saude when 'nao_iniciado' then 'não iniciado' when 'no_prazo' then 'no prazo'
                                when 'em_risco' then 'em risco' when 'fora_do_prazo' then 'fora do prazo'
                                when 'concluido' then 'concluído' else 'descontinuado' end || '.',
      public.pj_link('p/' || v_cod || '/status'));
  end if;
  return jsonb_build_object('status','ok','id',v_id);
end $$;

create or replace function public.pj_status_excluir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_s pj_status%rowtype;
begin
  select * into v_s from pj_status where id = nullif(p->>'id','')::uuid;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_gestor(v_s.plano_id) then return jsonb_build_object('status','sem_permissao'); end if;
  delete from pj_status where id = v_s.id;
  return jsonb_build_object('status','ok');
end $$;

-- ============================================================
-- 24. QUADROS (kanban)
-- ------------------------------------------------------------
-- {id?, plano_id, nome, tipo, config, ordem, colunas?:[{id?, nome,
--  ordem, cor, wip, conclui}]}. Quem edita o plano. As colunas só valem
-- no quadro manual; quando vêm, são a lista inteira.
create or replace function public.pj_quadro_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_eu    integer := public.portal_registro_atual();
  v_id    uuid;
  v_q     pj_quadros%rowtype;
  v_plano uuid;
  v_c     jsonb;
  v_cid   uuid;
  v_ids   uuid[] := '{}';
  v_k     integer := 0;
begin
  if v_eu is null then return jsonb_build_object('status','sem_registro'); end if;
  begin
    v_id := nullif(p->>'id','')::uuid;
    if v_id is not null then
      select * into v_q from pj_quadros where id = v_id;
      if not found then return jsonb_build_object('status','nao_encontrado'); end if;
      v_plano := v_q.plano_id;
    else
      v_plano := nullif(p->>'plano_id','')::uuid;
    end if;
  exception when others then return jsonb_build_object('status','invalido','campo','id'); end;
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_editor(v_plano) then return jsonb_build_object('status','sem_permissao'); end if;
  if p ? 'config' and (jsonb_typeof(p->'config') <> 'object' or length((p->'config')::text) > 20000) then
    return jsonb_build_object('status','invalido','campo','config'); end if;

  begin
    if v_id is null then
      insert into pj_quadros (plano_id, nome, tipo, config, ordem, criado_por)
      values (v_plano, btrim(coalesce(p->>'nome','')), coalesce(nullif(p->>'tipo',''), 'status'),
              coalesce(p->'config', '{}'::jsonb),
              coalesce(nullif(p->>'ordem','')::numeric, (select coalesce(max(ordem), 0) + 1 from pj_quadros where plano_id = v_plano)),
              v_eu)
      returning * into v_q;
    else
      update pj_quadros set
        nome   = coalesce(nullif(btrim(p->>'nome'),''), nome),
        tipo   = coalesce(nullif(p->>'tipo',''), tipo),
        config = coalesce(p->'config', config),
        ordem  = coalesce(nullif(p->>'ordem','')::numeric, ordem),
        atualizado_em = now()
      where id = v_id
      returning * into v_q;
    end if;

    if jsonb_typeof(p->'colunas') = 'array' then
      for v_c in select * from jsonb_array_elements(p->'colunas') loop
        v_k := v_k + 1;
        v_cid := nullif(v_c->>'id','')::uuid;
        if v_cid is not null and exists (select 1 from pj_quadro_colunas where id = v_cid and quadro_id = v_q.id) then
          update pj_quadro_colunas set nome = btrim(v_c->>'nome'),
                 ordem = coalesce(nullif(v_c->>'ordem','')::numeric, v_k), cor = nullif(v_c->>'cor',''),
                 wip = nullif(v_c->>'wip','')::integer, conclui = coalesce(nullif(v_c->>'conclui','')::boolean, false)
           where id = v_cid;
        else
          insert into pj_quadro_colunas (quadro_id, nome, ordem, cor, wip, conclui)
          values (v_q.id, btrim(coalesce(v_c->>'nome','')), coalesce(nullif(v_c->>'ordem','')::numeric, v_k),
                  nullif(v_c->>'cor',''), nullif(v_c->>'wip','')::integer, coalesce(nullif(v_c->>'conclui','')::boolean, false))
          returning id into v_cid;
        end if;
        v_ids := v_ids || v_cid;
      end loop;
      delete from pj_quadro_colunas where quadro_id = v_q.id and id <> all(v_ids);
    end if;
  exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
    return jsonb_build_object('status','invalido','detalhe',sqlerrm);
  end;
  return jsonb_build_object('status','ok','id',v_q.id);
end $$;

create or replace function public.pj_quadro_excluir(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_q pj_quadros%rowtype;
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  select * into v_q from pj_quadros where id = nullif(p->>'id','')::uuid;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_editor(v_q.plano_id) then return jsonb_build_object('status','sem_permissao'); end if;
  delete from pj_quadros where id = v_q.id;
  return jsonb_build_object('status','ok');
end $$;

-- Mover um cartão no quadro: {quadro_id, atividade_id, para, ordem?}.
-- "para" é a coluna: o status (quadro por status), o registro ou ''
-- (por responsável), a prioridade, a fase (o id dela, ou '' para fora de
-- fase) ou o id da coluna (manual). A troca é a do campo, pelo
-- atividade_editar (o histórico e os avisos do portal). Com
-- config.wip_estrito, uma coluna cheia recusa o cartão (status limite).
-- No por sprint, "para" é o número da sprint, da atual em diante: aqui
-- se confere (mudar de sprint é de quem edita o plano, e só para a
-- tarefa que não começou nem terminou; reordenar na mesma sprint, quem
-- pode editar o cartão) e se guarda a ordem. A data quem grava é o app,
-- pelo cronograma (pj_itens_salvar: "não iniciar antes de" o começo da
-- sprint, como ao arrastar no Gantt), porque o cálculo é dele. O limite
-- de cartões vale para quem entra na coluna: reordenar nela sempre passa.
create or replace function public.pj_quadro_mover(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_q     pj_quadros%rowtype;
  v_id    uuid;
  v_para  text := coalesce(p->>'para', '');
  v_ordem numeric;
  v_a     atividades%rowtype;
  v_i     pj_itens%rowtype;
  v_col   pj_quadro_colunas%rowtype;
  v_wip   integer;
  v_n     integer;
  v_r     jsonb := jsonb_build_object('status','ok');
  v_fase  uuid;
  v_mesma boolean;
begin
  if public.portal_registro_atual() is null then return jsonb_build_object('status','sem_registro'); end if;
  begin
    select * into v_q from pj_quadros where id = nullif(p->>'quadro_id','')::uuid;
    v_id := nullif(p->>'atividade_id','')::uuid;
    v_ordem := nullif(p->>'ordem','')::numeric;
  exception when others then return jsonb_build_object('status','invalido'); end;
  if v_q.id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  select * into v_i from pj_itens where atividade_id = v_id and plano_id = v_q.plano_id;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  select * into v_a from atividades where id = v_id;
  if not (public.posso_editar_atividade(v_id) or public.pj_editor(v_q.plano_id)) then
    return jsonb_build_object('status','sem_permissao'); end if;

  -- a coluna de destino; o limite dela vale para quem entra (reordenar na mesma coluna passa)
  if v_q.tipo = 'sprint' then
    -- a coluna é o número da sprint, da atual em diante (pj_sprint_do_cartao)
    v_n := public.pj_sprint_de(v_q.plano_id, public.pj_hoje());
    if v_para !~ '^-?[0-9]{1,4}$' or v_para::integer < v_n then
      return jsonb_build_object('status','invalido','campo','para'); end if;
    if v_i.tipo = 'fase' or exists (select 1 from pj_itens f where f.pai_id = v_id) then
      return jsonb_build_object('status','invalido','campo','atividade_id','detalhe','A fase segue as datas das tarefas dela.'); end if;
    v_mesma := public.pj_sprint_do_cartao(v_q.plano_id, coalesce(v_i.inicio_real, v_i.inicio), coalesce(v_i.fim_real, v_a.prazo),
                                          v_a.status = 'concluida') = v_para;
    if not v_mesma then
      -- mudar de sprint replaneja o cronograma: só quem edita o plano, e só a tarefa que não começou
      if not public.pj_editor(v_q.plano_id) then return jsonb_build_object('status','sem_permissao'); end if;
      if v_a.status = 'concluida' then
        return jsonb_build_object('status','invalido','campo','para','detalhe','A tarefa já está concluída.'); end if;
      if v_i.inicio_real is not null then
        return jsonb_build_object('status','invalido','campo','para','detalhe','A tarefa já começou.'); end if;
    end if;
    v_wip := nullif(v_q.config->'wip'->>'sprint', '')::integer;
    select count(*) into v_n
      from pj_itens i join atividades a on a.id = i.atividade_id
     where i.plano_id = v_q.plano_id and i.atividade_id <> v_id and not a.arquivada and i.tipo <> 'fase'
       and not exists (select 1 from pj_itens f where f.pai_id = i.atividade_id)
       and public.pj_sprint_do_cartao(i.plano_id, coalesce(i.inicio_real, i.inicio), coalesce(i.fim_real, a.prazo), a.status = 'concluida') = v_para;
  elsif v_q.tipo = 'manual' then
    begin
      select * into v_col from pj_quadro_colunas where id = nullif(v_para,'')::uuid and quadro_id = v_q.id;
    exception when others then return jsonb_build_object('status','invalido','campo','para'); end;
    if v_col.id is null then return jsonb_build_object('status','invalido','campo','para'); end if;
    v_mesma := exists (select 1 from pj_quadro_cartoes where quadro_id = v_q.id and atividade_id = v_id and coluna_id = v_col.id);
    v_wip := v_col.wip;
    select count(*) into v_n from pj_quadro_cartoes c join atividades a on a.id = c.atividade_id
     where c.coluna_id = v_col.id and c.atividade_id <> v_id and not a.arquivada;
  else
    v_mesma := case v_q.tipo when 'status'      then v_a.status = v_para
                             when 'prioridade'  then v_a.prioridade = v_para
                             when 'responsavel' then coalesce(v_a.responsavel::text, '') = v_para
                             else coalesce(v_i.pai_id::text, '') = v_para end;
    v_wip := nullif(v_q.config->'wip'->>v_para, '')::integer;
    select count(*) into v_n
      from pj_itens i join atividades a on a.id = i.atividade_id
     where i.plano_id = v_q.plano_id and i.atividade_id <> v_id and not a.arquivada and i.tipo <> 'fase'
       and case v_q.tipo when 'status'      then a.status = v_para
                         when 'prioridade'  then a.prioridade = v_para
                         when 'responsavel' then coalesce(a.responsavel::text, '') = v_para
                         else coalesce(i.pai_id::text, '') = v_para end;
  end if;
  if v_wip is not null and v_n >= v_wip and not coalesce(v_mesma, false) then
    if coalesce((v_q.config->>'wip_estrito')::boolean, false) then
      return jsonb_build_object('status','limite','wip',v_wip,'n',v_n);
    end if;
    v_r := v_r || jsonb_build_object('acima_do_limite', true, 'wip', v_wip, 'n', v_n + 1);
  end if;

  case v_q.tipo
    when 'status' then
      if v_para not in ('backlog','a_fazer','fazendo','revisao','concluida') then
        return jsonb_build_object('status','invalido','campo','para'); end if;
      return v_r || (public.atividade_editar(jsonb_build_object('id', v_id, 'status', v_para, 'ordem', v_ordem)) - 'codigo');
    when 'prioridade' then
      if v_para not in ('baixa','media','alta','urgente') then
        return jsonb_build_object('status','invalido','campo','para'); end if;
      return v_r || (public.atividade_editar(jsonb_build_object('id', v_id, 'prioridade', v_para, 'ordem', v_ordem)) - 'codigo');
    when 'responsavel' then
      if v_para <> '' and not exists (select 1 from membros where registro::text = v_para and not public.status_bloqueado(status)) then
        return jsonb_build_object('status','invalido','campo','para'); end if;
      return v_r || (public.atividade_editar(jsonb_build_object('id', v_id, 'responsavel', nullif(v_para,''), 'ordem', v_ordem)) - 'codigo');
    when 'fase' then
      if v_para <> '' then
        begin v_fase := v_para::uuid; exception when others then return jsonb_build_object('status','invalido','campo','para'); end;
        if not exists (select 1 from pj_itens where atividade_id = v_fase and plano_id = v_q.plano_id and tipo = 'fase') or v_fase = v_id
           or exists (with recursive acima(id) as (
                        select v_fase union
                        select i.pai_id from pj_itens i join acima on i.atividade_id = acima.id where i.pai_id is not null)
                      select 1 from acima where id = v_id) then
          return jsonb_build_object('status','invalido','campo','para'); end if;
        if public.pj_hierarquia_conflita(v_id, v_fase) then
          return jsonb_build_object('status','invalido','campo','para','detalhe','dependencia'); end if;
      end if;
      if not public.pj_editor(v_q.plano_id) then return jsonb_build_object('status','sem_permissao'); end if;
      update pj_itens set pai_id = v_fase,
             ordem = case when pai_id is distinct from v_fase
                          then (select coalesce(max(ordem), 0) + 1 from pj_itens where plano_id = v_q.plano_id and pai_id is not distinct from v_fase)
                          else ordem end,
             atualizado_em = now()
       where atividade_id = v_id;
      if v_ordem is not null then
        perform public.atividade_editar(jsonb_build_object('id', v_id, 'ordem', v_ordem));
      end if;
      return v_r;
    when 'sprint' then
      -- a restrição no cronograma o app grava (pj_itens_salvar, recalculado); aqui, a ordem na coluna
      if v_ordem is not null then
        return v_r || (public.atividade_editar(jsonb_build_object('id', v_id, 'ordem', v_ordem)) - 'codigo');
      end if;
      return v_r;
    else -- manual
      insert into pj_quadro_cartoes (quadro_id, coluna_id, atividade_id, ordem)
      values (v_q.id, v_col.id, v_id, coalesce(v_ordem, extract(epoch from now())))
      on conflict (quadro_id, atividade_id) do update set coluna_id = excluded.coluna_id, ordem = excluded.ordem;
      if v_col.conclui and v_a.status <> 'concluida' then
        return v_r || (public.atividade_editar(jsonb_build_object('id', v_id, 'status', 'concluida')) - 'codigo');
      end if;
      return v_r;
  end case;
end $$;

-- ============================================================
-- 25. IMPORTAR
-- ------------------------------------------------------------
-- Um cronograma inteiro de uma vez (MS Project XML, CSV ou JSON, lidos
-- no app): {plano_id, itens:[{chave, pai?, titulo, tipo?, descricao?,
-- status?, prioridade?, responsavel?, pessoas?, etiquetas?, inicio?,
-- prazo?, duracao?, modo?, restricao?, restricao_data?, data_limite?,
-- progresso?, estimativa_h?}], relacoes:[{de, para, tipo?, defasagem?}],
-- alocacoes:[{item, registro, unidades?, trabalho_h?}]}. chave, pai, de,
-- para e item são as chaves do arquivo (o UID do MS Project); o pai vem
-- antes do filho.
--
-- O JSON do Projects traz também o resto do plano, que entra junto:
--   riscos:[{tipo?, titulo, descricao?, probabilidade?, impacto?,
--     estrategia?, resposta?, gatilho?, responsavel?, status?,
--     revisar_em?, atividades?:[chave]}]
--   quadros:[{nome, tipo?, config?, colunas?:[{nome, cor?, wip?,
--     conclui?}], cartoes?:[{item, coluna (a posição em colunas, de 0),
--     ordem?}]}]
--   engajamentos:[{registro, inicio, fim, fte, papel?, estado?,
--     observacao?}]
--   linha_base:{numero?, nome?, itens:[{item, pai?, codigo, titulo, tipo,
--     inicio?, fim?, duracao?, trabalho_h?, custo?, progresso?}]}
-- Os engajamentos e a linha de base são de quem gere o plano. Um quadro
-- com o mesmo nome e tipo de um que o plano já tem fica de fora; se o do
-- plano nunca foi configurado (o que nasce com o plano), ele recebe a
-- configuração do arquivo. A linha de base entra no número dela, se
-- estiver livre (senão, no primeiro livre), e vira a ativa se o plano não
-- tinha uma. Os itens dela que não estão entre as tarefas (as que já
-- tinham saído do plano de origem) ficam, com um id só deles.
--
-- Tudo ou nada. Os cartões nascem no quadro da equipe sem o aviso de um
-- por um: cada pessoa recebe um aviso só, com a conta do que é dela.
create or replace function public.pj_importar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_reg    integer := public.portal_registro_atual();
  v_plano  uuid;
  v_g      integer;
  v_cod    text;
  v_it     jsonb;
  v_r      jsonb;
  v_id     uuid;
  v_pai    uuid;
  v_n      integer := 0;
  v_nr     integer := 0;
  v_na     integer := 0;
  v_nrs    integer := 0;
  v_nq     integer := 0;
  v_ne     integer := 0;
  v_k      text;
  v_i      integer;
  v_resp   integer;
  v_pes    integer[];
  -- a conta de cada pessoa, para o aviso: atividades, registros do RAID, engajamentos confirmados
  v_avisar jsonb := '{}'::jsonb;
  v_av_r   jsonb := '{}'::jsonb;
  v_av_e   jsonb := '{}'::jsonb;
  v_qa     integer; v_qr integer; v_qe integer;
  v_partes text[];
  v_tipo   text; v_modo text; v_res text; v_resd date;
  v_ini    date; v_fim date; v_dur integer; v_prog numeric;
  v_base   numeric;
  v_cfg    jsonb;
  v_ex     pj_quadros%rowtype;
  v_cols   uuid[];
  v_ativs  uuid[];
  v_lb     uuid;
  v_lb_num smallint;
  v_ativa  boolean;
  v_nome   text;
begin
  if v_reg is null then return jsonb_build_object('status','sem_registro'); end if;
  begin v_plano := nullif(p->>'plano_id','')::uuid;
  exception when others then return jsonb_build_object('status','invalido','campo','plano_id'); end;
  if not exists (select 1 from pj_planos where id = v_plano) then return jsonb_build_object('status','nao_encontrado'); end if;
  if not public.pj_editor(v_plano) then return jsonb_build_object('status','sem_permissao'); end if;
  v_g := public.pj_plano_grupo(v_plano);
  if not public.sou_do_grupo(v_g) then return jsonb_build_object('status','sem_permissao','campo','quadro'); end if;
  if coalesce(jsonb_typeof(p->'itens'), '') <> 'array' or jsonb_array_length(p->'itens') not between 1 and 3000 then
    return jsonb_build_object('status','invalido','campo','itens'); end if;
  -- as listas do JSON do Projects: listas mesmo, e de tamanho razoável
  foreach v_k in array array['riscos','quadros','engajamentos'] loop
    if coalesce(jsonb_typeof(p->v_k), 'null') not in ('array','null')
       or (jsonb_typeof(p->v_k) = 'array' and jsonb_array_length(case when jsonb_typeof(p->v_k) = 'array' then p->v_k else '[]' end)
                                              > case v_k when 'quadros' then 50 else 1000 end) then
      return jsonb_build_object('status','invalido','campo',v_k);
    end if;
  end loop;
  if coalesce(jsonb_typeof(p->'linha_base'), 'null') not in ('object','null') then
    return jsonb_build_object('status','invalido','campo','linha_base'); end if;
  -- os engajamentos e a linha de base são de quem gere
  if not public.pj_gestor(v_plano) then
    if jsonb_typeof(p->'engajamentos') = 'array' and jsonb_array_length(p->'engajamentos') > 0 then
      return jsonb_build_object('status','sem_permissao','campo','engajamentos'); end if;
    if jsonb_typeof(p->'linha_base') = 'object' then
      return jsonb_build_object('status','sem_permissao','campo','linha_base'); end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('pj_plano'), hashtext(v_plano::text));
  v_cod  := public.pj_plano_codigo(v_plano);
  v_base := (select coalesce(max(ordem), 0) from pj_itens where plano_id = v_plano and pai_id is null);

  if to_regclass('pg_temp.pj_tmp_mapa') is not null then drop table pg_temp.pj_tmp_mapa; end if;
  create temp table pj_tmp_mapa (chave text primary key, id uuid not null) on commit drop;

  begin
    -- 1. os itens
    for v_it in select * from jsonb_array_elements(p->'itens') loop
      v_n := v_n + 1;
      if nullif(btrim(v_it->>'chave'),'') is null or exists (select 1 from pj_tmp_mapa where chave = v_it->>'chave') then
        raise exception 'pj:invalido:chave:%', coalesce(v_it->>'chave', v_n::text);
      end if;
      v_pai := null;
      if nullif(v_it->>'pai','') is not null then
        select id into v_pai from pj_tmp_mapa where chave = v_it->>'pai';
        if v_pai is null then raise exception 'pj:invalido:pai:%', v_it->>'chave'; end if;
      end if;
      v_tipo := coalesce(nullif(v_it->>'tipo',''), 'tarefa');
      v_modo := coalesce(nullif(v_it->>'modo',''), 'automatico');
      v_res  := coalesce(nullif(v_it->>'restricao',''), 'asap');
      begin
        v_ini  := nullif(v_it->>'inicio','')::date;
        v_fim  := nullif(v_it->>'prazo','')::date;
        v_dur  := nullif(v_it->>'duracao','')::numeric::integer;
        v_resd := nullif(v_it->>'restricao_data','')::date;
        v_prog := coalesce(nullif(v_it->>'progresso','')::numeric, 0);
      exception when others then raise exception 'pj:invalido:datas:%', v_it->>'chave'; end;
      if v_tipo not in ('tarefa','fase','marco') then raise exception 'pj:invalido:tipo:%', v_it->>'chave'; end if;
      if v_modo not in ('automatico','manual') then raise exception 'pj:invalido:modo:%', v_it->>'chave'; end if;
      if v_res not in ('asap','alap','mso','mfo','snet','snlt','fnet','fnlt') then raise exception 'pj:invalido:restricao:%', v_it->>'chave'; end if;
      if v_res in ('asap','alap') then v_resd := null; elsif v_resd is null then v_res := 'asap'; end if;
      if v_tipo = 'marco' then v_dur := 0; v_fim := coalesce(v_fim, v_ini); v_ini := coalesce(v_ini, v_fim); end if;
      if v_fim is not null and v_ini is not null and v_fim < v_ini then raise exception 'pj:invalido:prazo:%', v_it->>'chave'; end if;
      if v_prog not between 0 and 100 then raise exception 'pj:invalido:progresso:%', v_it->>'chave'; end if;

      v_r := public.atividade_criar(jsonb_build_object(
        'grupo_id', v_g, 'titulo', left(btrim(coalesce(v_it->>'titulo','')), 300), 'descricao', v_it->>'descricao',
        -- o status segue o progresso; o do arquivo vale quando combina com ele (o "em revisão" de um JSON do Projects)
        'status', case when v_prog >= 100 then 'concluida'
                       when v_prog > 0 then case when v_it->>'status' = 'revisao' then 'revisao' else 'fazendo' end
                       else coalesce(nullif(v_it->>'status',''), 'a_fazer') end,
        'prioridade', v_it->>'prioridade', 'etiquetas', v_it->'etiquetas', 'prazo', v_fim,
        'estimativa_h', case when nullif(v_it->>'estimativa_h','') is not null
                             then least(round((v_it->>'estimativa_h')::numeric, 1), 9999.9) end));
      if v_r->>'status' <> 'ok' then
        raise exception 'pj:%:%:%', v_r->>'status', coalesce(v_r->>'campo','titulo'), v_it->>'chave';
      end if;
      v_id := (v_r->>'id')::uuid;
      insert into pj_itens (atividade_id, plano_id, pai_id, ordem, tipo, modo, inicio, duracao, restricao, restricao_data,
                            data_limite, progresso, inicio_real, fim_real)
      values (v_id, v_plano, v_pai, v_base + v_n, v_tipo, v_modo, v_ini, v_dur, v_res, v_resd,
              nullif(v_it->>'data_limite','')::date, v_prog,
              case when v_prog > 0 then coalesce(nullif(v_it->>'inicio_real','')::date, v_ini) end,
              case when v_prog >= 100 then coalesce(nullif(v_it->>'fim_real','')::date, v_fim) end);
      if v_prog > 0 then
        insert into pj_progresso_hist (atividade_id, data, progresso, registro) values (v_id, public.pj_hoje(), v_prog, v_reg);
      end if;
      update atividades set concluida_em = coalesce(concluida_em, now()) where id = v_id and status = 'concluida';

      -- o responsável e as pessoas direto no cartão, com o histórico; o aviso é um só, no fim
      v_resp := (public.pj_registros_de(jsonb_build_array(v_it->'responsavel')))[1];
      v_pes  := array(select x from unnest(public.pj_registros_de(v_it->'pessoas')) x where x is distinct from v_resp);
      if v_resp is not null or cardinality(v_pes) > 0 then
        update atividades set responsavel = v_resp, pessoas = v_pes where id = v_id;
        insert into atividade_seguidores (atividade_id, registro)
        select v_id, x from unnest(array[v_resp] || v_pes) x where x is not null on conflict do nothing;
        if v_resp is not null then
          insert into atividade_log (atividade_id, registro, tipo, campo, para)
          values (v_id, v_reg, 'atribuiu', 'responsavel', (select nome from membros where registro = v_resp));
        end if;
        if cardinality(v_pes) > 0 then
          insert into atividade_log (atividade_id, registro, tipo, campo, para)
          values (v_id, v_reg, 'incluiu', 'pessoas', public.atividade_nomes(v_pes));
        end if;
        foreach v_k in array coalesce((select array_agg(x::text) from unnest(array[v_resp] || v_pes) x where x is not null), '{}'::text[]) loop
          v_avisar := jsonb_set(v_avisar, array[v_k], to_jsonb(coalesce((v_avisar->>v_k)::integer, 0) + 1));
        end loop;
      end if;
      insert into pj_tmp_mapa values (v_it->>'chave', v_id);
    end loop;

    -- 2. as dependências
    for v_it in select * from jsonb_array_elements(case when jsonb_typeof(p->'relacoes') = 'array' then p->'relacoes' else '[]'::jsonb end) loop
      insert into pj_relacoes (de_id, para_id, tipo, defasagem, criado_por)
      select d.id, s.id, coalesce(nullif(v_it->>'tipo',''), 'fs'),
             coalesce(round(nullif(v_it->>'defasagem','')::numeric)::integer, 0), v_reg
        from pj_tmp_mapa d, pj_tmp_mapa s
       where d.chave = v_it->>'de' and s.chave = v_it->>'para' and d.id <> s.id
      on conflict (de_id, para_id) do nothing;
      if not found and not exists (select 1 from pj_tmp_mapa d, pj_tmp_mapa s
                                    where d.chave = v_it->>'de' and s.chave = v_it->>'para' and d.id <> s.id) then
        raise exception 'pj:invalido:relacao:%', coalesce(v_it->>'de','') || '>' || coalesce(v_it->>'para','');
      end if;
      v_nr := v_nr + 1;
    end loop;
    -- sem ciclo (Kahn: tira as arestas que saem de quem não tem entrada; sobrou, é ciclo)
    if to_regclass('pg_temp.pj_tmp_arestas') is not null then drop table pg_temp.pj_tmp_arestas; end if;
    create temp table pj_tmp_arestas on commit drop as
      select r.de_id, r.para_id from pj_relacoes r join pj_itens i on i.atividade_id = r.para_id
       where i.plano_id = v_plano and r.tipo in ('fs','ss','ff','sf');
    loop
      delete from pj_tmp_arestas a where not exists (select 1 from pj_tmp_arestas b where b.para_id = a.de_id);
      exit when not found;
    end loop;
    if exists (select 1 from pj_tmp_arestas) then raise exception 'pj:ciclo:relacoes:'; end if;
    -- e nenhuma entre um item e quem está acima dele na EAP
    if exists (
         with recursive anc(id, acima) as (
           select atividade_id, pai_id from pj_itens where plano_id = v_plano and pai_id is not null
           union
           select anc.id, i.pai_id from anc join pj_itens i on i.atividade_id = anc.acima where i.pai_id is not null)
         select 1 from pj_relacoes r join anc on (anc.id = r.para_id and anc.acima = r.de_id) or (anc.id = r.de_id and anc.acima = r.para_id)
          where r.tipo in ('fs','ss','ff','sf')) then
      raise exception 'pj:invalido:hierarquia:';
    end if;

    -- 3. as alocações (quem não está no cartão entra nas pessoas)
    for v_it in select * from jsonb_array_elements(case when jsonb_typeof(p->'alocacoes') = 'array' then p->'alocacoes' else '[]'::jsonb end) loop
      select id into v_id from pj_tmp_mapa where chave = v_it->>'item';
      v_resp := (public.pj_registros_de(jsonb_build_array(v_it->'registro')))[1];
      if v_id is null or v_resp is null then raise exception 'pj:invalido:alocacao:%', coalesce(v_it->>'item',''); end if;
      insert into pj_alocacoes (atividade_id, registro, unidades, trabalho_h)
      values (v_id, v_resp, coalesce(nullif(v_it->>'unidades','')::numeric, 1), nullif(v_it->>'trabalho_h','')::numeric)
      on conflict (atividade_id, registro) do update set unidades = excluded.unidades, trabalho_h = excluded.trabalho_h;
      if not exists (select 1 from atividades where id = v_id and (responsavel = v_resp or v_resp = any(pessoas))) then
        update atividades set responsavel = coalesce(responsavel, v_resp),
               pessoas = case when responsavel is null then pessoas else pessoas || v_resp end
         where id = v_id;
        insert into atividade_seguidores (atividade_id, registro) values (v_id, v_resp) on conflict do nothing;
        v_avisar := jsonb_set(v_avisar, array[v_resp::text], to_jsonb(coalesce((v_avisar->>v_resp::text)::integer, 0) + 1));
      end if;
      v_na := v_na + 1;
    end loop;

    -- 4. o RAID: as tarefas seguem as chaves do arquivo (na ordem em que vieram, sem repetir)
    for v_it in select * from jsonb_array_elements(case when jsonb_typeof(p->'riscos') = 'array' then p->'riscos' else '[]'::jsonb end) loop
      v_nrs := v_nrs + 1;
      v_resp := (public.pj_registros_de(jsonb_build_array(v_it->'responsavel')))[1];
      select coalesce(array_agg(d.id order by d.k), '{}') into v_ativs
        from (select distinct on (m.id) m.id, t.k
                from jsonb_array_elements_text(case when jsonb_typeof(v_it->'atividades') = 'array' then v_it->'atividades' else '[]'::jsonb end)
                     with ordinality t(x, k)
                join pj_tmp_mapa m on m.chave = t.x
               order by m.id, t.k) d;
      begin
        insert into pj_riscos (plano_id, tipo, titulo, descricao, probabilidade, impacto, estrategia, resposta, gatilho,
                               responsavel, status, revisar_em, atividades, criado_por)
        values (v_plano, coalesce(nullif(v_it->>'tipo',''), 'risco'), btrim(coalesce(v_it->>'titulo','')),
                nullif(btrim(v_it->>'descricao'),''), nullif(v_it->>'probabilidade','')::smallint, nullif(v_it->>'impacto','')::smallint,
                nullif(v_it->>'estrategia',''), nullif(btrim(v_it->>'resposta'),''), nullif(btrim(v_it->>'gatilho'),''),
                v_resp, coalesce(nullif(v_it->>'status',''), 'aberto'), nullif(v_it->>'revisar_em','')::date, v_ativs, v_reg);
      exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format
                     or numeric_value_out_of_range or datetime_field_overflow then
        raise exception 'pj:invalido:risco:%', v_nrs;
      end;
      if v_resp is not null then
        v_av_r := jsonb_set(v_av_r, array[v_resp::text], to_jsonb(coalesce((v_av_r->>v_resp::text)::integer, 0) + 1));
      end if;
    end loop;

    -- 5. os quadros
    v_i := 0;
    for v_it in select * from jsonb_array_elements(case when jsonb_typeof(p->'quadros') = 'array' then p->'quadros' else '[]'::jsonb end) loop
      v_i := v_i + 1;
      v_tipo := coalesce(nullif(v_it->>'tipo',''), 'status');
      v_nome := btrim(coalesce(v_it->>'nome',''));
      v_cfg  := case when jsonb_typeof(v_it->'config') = 'object' then v_it->'config' else '{}'::jsonb end;
      if v_tipo not in ('status','responsavel','fase','prioridade','manual','sprint') or v_nome = '' or length(v_cfg::text) > 20000
         or (jsonb_typeof(v_it->'colunas') = 'array' and jsonb_array_length(v_it->'colunas') > 30) then
        raise exception 'pj:invalido:quadro:%', v_i;
      end if;
      -- os limites por coluna: por fase, seguem os ids novos; por pessoa, só quem existe
      if v_tipo in ('fase','responsavel') and jsonb_typeof(v_cfg->'wip') = 'object' then
        v_cfg := jsonb_set(v_cfg, '{wip}', coalesce((
          select jsonb_object_agg(coalesce(m.id::text, w.key), w.value)
            from jsonb_each(v_cfg->'wip') w left join pj_tmp_mapa m on v_tipo = 'fase' and m.chave = w.key
           where w.key = '' or m.id is not null
              or (v_tipo = 'responsavel' and exists (select 1 from membros x where x.registro::text = w.key))), '{}'::jsonb));
      end if;
      select * into v_ex from pj_quadros
       where plano_id = v_plano and tipo = v_tipo and lower(btrim(nome)) = lower(v_nome) order by ordem limit 1;
      if found then
        -- o mesmo quadro: recebe a configuração só se nunca foi configurado (o que nasce com o plano)
        if v_tipo <> 'manual' and v_ex.config = '{}'::jsonb and v_cfg <> '{}'::jsonb then
          update pj_quadros set config = v_cfg, atualizado_em = now() where id = v_ex.id;
          v_nq := v_nq + 1;
        end if;
        continue;
      end if;
      begin
        insert into pj_quadros (plano_id, nome, tipo, config, ordem, criado_por)
        values (v_plano, v_nome, v_tipo, v_cfg, (select coalesce(max(ordem), 0) + 1 from pj_quadros where plano_id = v_plano), v_reg)
        returning id into v_id;
        if v_tipo = 'manual' then
          v_cols := '{}';
          for v_r in select * from jsonb_array_elements(case when jsonb_typeof(v_it->'colunas') = 'array' then v_it->'colunas' else '[]'::jsonb end) loop
            insert into pj_quadro_colunas (quadro_id, nome, ordem, cor, wip, conclui)
            values (v_id, btrim(coalesce(v_r->>'nome','')), cardinality(v_cols) + 1, nullif(v_r->>'cor',''),
                    nullif(v_r->>'wip','')::integer, coalesce(nullif(v_r->>'conclui','')::boolean, false))
            returning id into v_pai;
            v_cols := v_cols || v_pai;
          end loop;
          -- os cartões, na coluna da mesma posição
          insert into pj_quadro_cartoes (quadro_id, coluna_id, atividade_id, ordem)
          select v_id, v_cols[(c->>'coluna')::integer + 1], m.id, coalesce(nullif(c->>'ordem','')::numeric, k)
            from jsonb_array_elements(case when jsonb_typeof(v_it->'cartoes') = 'array' then v_it->'cartoes' else '[]'::jsonb end)
                 with ordinality t(c, k)
            join pj_tmp_mapa m on m.chave = c->>'item'
           where c->>'coluna' ~ '^[0-9]{1,2}$' and (c->>'coluna')::integer < cardinality(v_cols)
          on conflict (quadro_id, atividade_id) do nothing;
        end if;
      exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
        raise exception 'pj:invalido:quadro:%', v_i;
      end;
      v_nq := v_nq + 1;
    end loop;

    -- 6. os engajamentos (quem gere; conferido acima)
    for v_it in select * from jsonb_array_elements(case when jsonb_typeof(p->'engajamentos') = 'array' then p->'engajamentos' else '[]'::jsonb end) loop
      v_ne := v_ne + 1;
      v_resp := (public.pj_registros_de(jsonb_build_array(v_it->'registro')))[1];
      if v_resp is null or exists (select 1 from membros where registro = v_resp and public.status_bloqueado(status)) then
        raise exception 'pj:invalido:engajamento:%', v_ne; end if;
      begin
        insert into pj_engajamentos (plano_id, registro, inicio, fim, fte, papel, estado, observacao, criado_por)
        values (v_plano, v_resp, (v_it->>'inicio')::date, (v_it->>'fim')::date, round((v_it->>'fte')::numeric, 2),
                nullif(btrim(v_it->>'papel'),''), coalesce(nullif(v_it->>'estado',''), 'proposto'),
                nullif(btrim(v_it->>'observacao'),''), v_reg);
      exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format
                     or numeric_value_out_of_range or datetime_field_overflow then
        raise exception 'pj:invalido:engajamento:%', v_ne;
      end;
      if v_it->>'estado' = 'confirmado' then
        v_av_e := jsonb_set(v_av_e, array[v_resp::text], to_jsonb(coalesce((v_av_e->>v_resp::text)::integer, 0) + 1));
      end if;
    end loop;

    -- 7. a linha de base (quem gere; conferido acima)
    if jsonb_typeof(p->'linha_base') = 'object' then
      v_it := p->'linha_base';
      if coalesce(jsonb_typeof(v_it->'itens'), '') <> 'array' or jsonb_array_length(v_it->'itens') not between 1 and 6000 then
        raise exception 'pj:invalido:linha_base:itens'; end if;
      v_ativa := exists (select 1 from pj_linhas_base l join pj_planos pl on pl.id = l.plano_id and l.numero = pl.linha_base_ativa
                          where l.plano_id = v_plano);
      -- no número dela, se estiver livre; senão, no primeiro livre
      select c.n into v_lb_num
        from (select case when v_it->>'numero' ~ '^[0-9]{1,2}$' then (v_it->>'numero')::smallint end as n, 0 as pref
              union all select g::smallint, 1 from generate_series(0, 10) g) c
       where c.n between 0 and 10 and not exists (select 1 from pj_linhas_base where plano_id = v_plano and numero = c.n)
       order by c.pref, c.n limit 1;
      if v_lb_num is null then raise exception 'pj:invalido:linha_base:cheio'; end if;
      v_nome := coalesce(nullif(btrim(v_it->>'nome'),''), 'Linha de base ' || v_lb_num);
      if v_nome ~ '^Linha de base [0-9]+$' then v_nome := 'Linha de base ' || v_lb_num; end if;
      insert into pj_linhas_base (plano_id, numero, nome, criado_por) values (v_plano, v_lb_num, v_nome, v_reg)
      returning id into v_lb;
      -- os itens seguem os ids novos; os das tarefas que já tinham saído do plano ganham um id só deles
      if to_regclass('pg_temp.pj_tmp_lb') is not null then drop table pg_temp.pj_tmp_lb; end if;
      create temp table pj_tmp_lb on commit drop as
        select distinct on (x->>'item') x->>'item' as chave, coalesce(m.id, gen_random_uuid()) as id
          from jsonb_array_elements(v_it->'itens') x left join pj_tmp_mapa m on m.chave = x->>'item'
         where nullif(x->>'item','') is not null
         order by x->>'item';
      begin
        insert into pj_linha_base_itens (linha_base_id, atividade_id, codigo, titulo, tipo, pai_id, ordem, inicio, fim,
                                         duracao, trabalho_h, custo, progresso)
        select v_lb, l.id, coalesce(a.codigo, nullif(btrim(x->>'codigo'),''), '?'),
               coalesce(nullif(btrim(x->>'titulo'),''), a.titulo, 'Sem título'),
               case when x->>'tipo' in ('tarefa','fase','marco') then x->>'tipo' else 'tarefa' end,
               lp.id, t.k, nullif(x->>'inicio','')::date, nullif(x->>'fim','')::date, nullif(x->>'duracao','')::numeric::integer,
               nullif(x->>'trabalho_h','')::numeric, nullif(x->>'custo','')::numeric, nullif(x->>'progresso','')::numeric
          from jsonb_array_elements(v_it->'itens') with ordinality t(x, k)
          join pj_tmp_lb l on l.chave = x->>'item'
          left join atividades a on a.id = l.id
          left join pj_tmp_lb lp on lp.chave = x->>'pai' and lp.chave <> l.chave
        on conflict (linha_base_id, atividade_id) do nothing;
      exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format
                     or numeric_value_out_of_range or datetime_field_overflow then
        raise exception 'pj:invalido:linha_base:itens';
      end;
      -- vira a ativa se o plano não tinha uma
      if not v_ativa then update pj_planos set linha_base_ativa = v_lb_num where id = v_plano; end if;
    end if;
  exception when others then
    if sqlerrm like 'pj:%' then
      return jsonb_build_object('status', split_part(sqlerrm, ':', 2), 'campo', split_part(sqlerrm, ':', 3),
                                'chave', nullif(split_part(sqlerrm, ':', 4), ''));
    end if;
    return jsonb_build_object('status','invalido','detalhe',sqlerrm);
  end;

  -- um aviso por pessoa, com a conta do que é dela
  for v_k in select jsonb_object_keys(v_avisar || v_av_r || v_av_e) loop
    v_qa := coalesce((v_avisar->>v_k)::integer, 0);
    v_qr := coalesce((v_av_r->>v_k)::integer, 0);
    v_qe := coalesce((v_av_e->>v_k)::integer, 0);
    v_partes := array_remove(array[
      case when v_qa = 1 then 'uma atividade' when v_qa > 1 then v_qa || ' atividades' end,
      case when v_qr = 1 then 'um registro do RAID' when v_qr > 1 then v_qr || ' registros do RAID' end,
      case when v_qe = 1 then 'um engajamento confirmado' when v_qe > 1 then v_qe || ' engajamentos confirmados' end], null);
    perform public.notificar(array[v_k::integer],
      case when v_qa > 0 then 'atividade_atribuida' when v_qr > 0 then 'atividade_risco' else 'atividade_alocacao' end,
      v_cod || ': cronograma importado',
      case when v_qr = 0 and v_qe = 0 then
             case when v_qa = 1 then 'Uma atividade do cronograma é sua.' else v_qa || ' atividades do cronograma são suas.' end
           when cardinality(v_partes) = 1 then 'Com você: ' || v_partes[1] || '.'
           else 'Com você: ' || array_to_string(v_partes[1:cardinality(v_partes) - 1], ', ') || ' e '
                || v_partes[cardinality(v_partes)] || '.' end,
      public.pj_link('p/' || v_cod || case when v_qa > 0 then '/gantt' when v_qr > 0 then '/riscos' else '/recursos' end));
  end loop;
  update pj_planos set atualizado_em = now() where id = v_plano;
  return jsonb_build_object('status','ok','itens',v_n,'relacoes',v_nr,'alocacoes',v_na,
           'riscos',v_nrs,'quadros',v_nq,'engajamentos',v_ne,'linha_base',v_lb_num,
           'ids', (select jsonb_object_agg(chave, id) from pj_tmp_mapa));
end $$;

-- ============================================================
-- 26. LEITURA: o plano inteiro, a carteira, os indicadores, o valor
--     agregado e a carga das pessoas
-- ------------------------------------------------------------
-- O plano inteiro numa ida (o que o Gantt, a EAP, o quadro e os
-- recursos precisam). Os cartões seguem a regra do quadro: só os que a
-- pessoa vê (os quadros que vê e os espelhados num deles). Os custos só
-- para quem vê custos.
create or replace function public.pj_plano_dados(p_plano uuid)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_pl     pj_planos%rowtype;
  v_vejo   integer[];
  v_esp    uuid[];
  v_custos boolean;
  v_gestor boolean;
  v_editor boolean;
  v_lb     uuid;
  v_g      integer;
  v_base   date;
  v_r      jsonb;
begin
  if not public.conta_ativa() then return jsonb_build_object('status','sem_permissao'); end if;
  select * into v_pl from pj_planos where id = p_plano;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  v_vejo   := public.quadros_que_vejo();
  v_esp    := public.espelhados_que_vejo();
  v_custos := public.pj_ve_custos();
  v_gestor := public.pj_gestor(p_plano);
  v_editor := public.pj_editor(p_plano);
  v_g      := public.pj_plano_grupo(p_plano);
  v_base   := coalesce(v_pl.inicio, public.pj_hoje());
  select id into v_lb from pj_linhas_base where plano_id = p_plano and numero = v_pl.linha_base_ativa;

  with vis as (
    select i.*, a.codigo, a.titulo, a.status, a.prioridade, a.responsavel, a.pessoas, a.etiquetas, a.prazo,
           a.estimativa_h, a.grupo_id, a.sinalizada, a.ordem as ordem_cartao, a.concluida_em,
           a.descricao is not null as tem_descricao, a.atualizado_em as cartao_atualizado_em, a.seq as cartao_seq
      from pj_itens i join atividades a on a.id = i.atividade_id
     where i.plano_id = p_plano and not a.arquivada and (a.grupo_id = any(v_vejo) or a.id = any(v_esp))
  ),
  rel as (
    select r.*, ad.seq as de_seq, ap.seq as para_seq from pj_relacoes r
      join atividades ad on ad.id = r.de_id join atividades ap on ap.id = r.para_id
     where (r.de_id in (select atividade_id from vis) or r.para_id in (select atividade_id from vis))
       and (ad.grupo_id = any(v_vejo) or ad.id = any(v_esp)) and (ap.grupo_id = any(v_vejo) or ap.id = any(v_esp))
       and not ad.arquivada and not ap.arquivada
  )
  select jsonb_build_object(
    'status', 'ok',
    'plano', (to_jsonb(v_pl) - 'orcamento') || jsonb_build_object(
        'orcamento', case when v_custos or v_gestor then v_pl.orcamento end,
        'codigo', public.pj_plano_codigo(p_plano), 'nome', public.pj_plano_nome(p_plano), 'grupo_id', v_g,
        'tipo', case when v_pl.projeto_id is not null then 'projeto' else 'trabalho' end,
        'projeto', (select jsonb_build_object('id', pj.id, 'codigo', pj.codigo, 'nome', pj.nome, 'status', pj.status,
                                              'supervisor', pj.supervisor, 'logo_semente', pj.logo_semente, 'descricao', pj.descricao)
                      from projetos pj where pj.id = v_pl.projeto_id),
        'trabalho', (select jsonb_build_object('id', t.id, 'codigo', t.codigo, 'referencia', t.referencia, 'status', t.status,
                                               'tipo', t.tipo, 'responsaveis', t.responsaveis, 'inicio', t.inicio, 'fim', t.fim,
                                               'projeto_id', t.projeto_id)
                       from trabalhos t where t.id = v_pl.trabalho_id),
        'eu', jsonb_build_object('registro', public.portal_registro_atual(), 'editor', v_editor, 'gestor', v_gestor,
                                 've_custos', v_custos, 've_quadro', v_g = any(v_vejo))),
    'config', (select jsonb_build_object('horas_fte', c.horas_fte, 'capacidade_padrao_h', c.capacidade_padrao_h,
                                         'horas_dia', c.horas_dia, 'moeda', c.moeda, 'url_base', c.url_base,
                                         'taxa_padrao', case when v_custos then c.taxa_padrao end,
                                         'sprint_semanas', c.sprint_semanas, 'sprint_inicio', c.sprint_inicio)
                 from pj_config c where c.id),
    'feriados', (select coalesce(jsonb_agg(jsonb_build_object('inicio', ci.data_inicio, 'fim', coalesce(ci.data_fim, ci.data_inicio),
                                                              'nome', ci.titulo) order by ci.data_inicio), '[]'::jsonb)
                   from calendario_itens ci
                  where ci.tipo = 'feriado' and ci.registro is null
                    and coalesce(ci.data_fim, ci.data_inicio) >= v_base - 400 and ci.data_inicio <= v_base + 2200),
    'excecoes', (select coalesce(jsonb_agg(jsonb_build_object('data', e.data, 'util', e.util, 'nome', e.nome) order by e.data), '[]'::jsonb)
                   from pj_calendario_excecoes e where e.plano_id = p_plano),
    'itens', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', v.atividade_id, 'codigo', v.codigo, 'titulo', v.titulo, 'status', v.status, 'prioridade', v.prioridade,
                 'responsavel', v.responsavel, 'pessoas', v.pessoas, 'etiquetas', v.etiquetas, 'prazo', v.prazo,
                 'estimativa_h', v.estimativa_h, 'grupo_id', v.grupo_id, 'sinalizada', v.sinalizada,
                 'ordem_cartao', v.ordem_cartao, 'concluida_em', v.concluida_em, 'tem_descricao', v.tem_descricao,
                 'pai_id', v.pai_id, 'ordem', v.ordem, 'tipo', v.tipo, 'modo', v.modo, 'inicio', v.inicio, 'duracao', v.duracao,
                 'restricao', v.restricao, 'restricao_data', v.restricao_data, 'data_limite', v.data_limite,
                 'progresso', v.progresso, 'inicio_real', v.inicio_real, 'fim_real', v.fim_real, 'restante_h', v.restante_h,
                 'custo_fixo', case when v_custos or v_gestor then v.custo_fixo end,
                 'custo', case when v_custos then public.pj_custo_item(v.atividade_id) end,
                 'folga_total', v.folga_total, 'critica', v.critica,
                 'atualizado_em', greatest(v.atualizado_em, v.cartao_atualizado_em)) order by v.ordem, v.cartao_seq), '[]'::jsonb)
                from vis v),
    'relacoes', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'de_id', r.de_id, 'para_id', r.para_id, 'tipo', r.tipo,
                                                              'defasagem', r.defasagem, 'descricao', r.descricao)
                                           order by r.de_seq, r.para_seq, r.tipo), '[]'::jsonb)
                   from rel r),
    -- o outro lado das dependências com outros planos: entra no cálculo como data fixa
    'externos', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'codigo', a.codigo, 'titulo', a.titulo, 'status', a.status,
                                                              'tipo', i.tipo, 'inicio', i.inicio, 'prazo', a.prazo, 'plano_id', i.plano_id,
                                                              'plano_codigo', public.pj_plano_codigo(i.plano_id)) order by a.seq), '[]'::jsonb)
                   from pj_itens i join atividades a on a.id = i.atividade_id
                  where i.plano_id <> p_plano
                    and i.atividade_id in (select de_id from rel union select para_id from rel)),
    'alocacoes', (select coalesce(jsonb_agg(jsonb_build_object('atividade_id', al.atividade_id, 'registro', al.registro,
                                                               'unidades', al.unidades, 'trabalho_h', al.trabalho_h)
                                            order by v.cartao_seq, al.registro), '[]'::jsonb)
                    from pj_alocacoes al join vis v on v.atividade_id = al.atividade_id),
    'engajamentos', (select coalesce(jsonb_agg(to_jsonb(e) order by e.inicio, e.registro, e.fim, e.criado_em), '[]'::jsonb)
                       from pj_engajamentos e where e.plano_id = p_plano),
    'linhas_base', (select coalesce(jsonb_agg(jsonb_build_object('id', lb.id, 'numero', lb.numero, 'nome', lb.nome,
                                                                 'criado_por', lb.criado_por, 'criado_em', lb.criado_em) order by lb.numero), '[]'::jsonb)
                      from pj_linhas_base lb where lb.plano_id = p_plano),
    'linha_base', (select coalesce(jsonb_agg(jsonb_build_object(
                      'atividade_id', b.atividade_id, 'codigo', b.codigo, 'titulo', b.titulo, 'tipo', b.tipo, 'pai_id', b.pai_id,
                      'inicio', b.inicio, 'fim', b.fim, 'duracao', b.duracao, 'trabalho_h', b.trabalho_h, 'progresso', b.progresso,
                      'custo', case when v_custos then b.custo end) order by b.ordem, length(b.codigo), b.codigo), '[]'::jsonb)
                     from pj_linha_base_itens b
                    where b.linha_base_id = v_lb
                      and (b.atividade_id in (select atividade_id from vis)
                           or (not exists (select 1 from atividades a where a.id = b.atividade_id)
                               and (v_g = any(v_vejo) or v_gestor)))),
    'quadros', (select coalesce(jsonb_agg(to_jsonb(q) || jsonb_build_object(
                    'colunas', (select coalesce(jsonb_agg(to_jsonb(c) order by c.ordem), '[]'::jsonb)
                                  from pj_quadro_colunas c where c.quadro_id = q.id),
                    'cartoes', (select coalesce(jsonb_agg(jsonb_build_object('atividade_id', k.atividade_id, 'coluna_id', k.coluna_id,
                                                                             'ordem', k.ordem) order by k.ordem, v.cartao_seq), '[]'::jsonb)
                                  from pj_quadro_cartoes k join vis v on v.atividade_id = k.atividade_id
                                 where k.quadro_id = q.id))
                  order by q.ordem, q.nome), '[]'::jsonb)
                  from pj_quadros q where q.plano_id = p_plano),
    -- os registros abertos do RAID (o risco que ocorreu já saiu: vira problema)
    'riscos_abertos', (select count(*) from pj_riscos r where r.plano_id = p_plano and r.status in ('aberto','monitorando')),
    -- o que a pessoa tem a fazer: quem gere aprova as horas dos outros (nunca
    -- as próprias); quem não gere vê as próprias esperando aprovação
    'horas_pendentes', (select count(*) from pj_horas h where h.plano_id = p_plano and h.estado = 'enviado'
                          and case when v_gestor then h.registro is distinct from public.portal_registro_atual()
                                   else h.registro = public.portal_registro_atual() end)
  ) into v_r;
  return v_r;
end $$;

-- A carteira: cada projeto e cada trabalho, com o resumo do plano (se
-- houver). Só números e datas: o título do próximo marco, só para quem
-- vê o quadro da equipe.
create or replace function public.pj_carteira()
returns jsonb language sql stable security definer
set search_path = public as $$
  with v as (select public.quadros_que_vejo() as g, public.pj_hoje() as hoje),
  donos as (
    select 'projeto'::text as tipo, pj.id, pj.codigo, pj.nome, pj.status, pj.grupo_id, pj.logo_semente, pj.supervisor,
           '{}'::integer[] as responsaveis, null::date as d_inicio, null::date as d_fim, null::uuid as projeto_id,
           pj.status in ('ativo','pausado') as ativo
      from projetos pj
    union all
    select 'trabalho', t.id, t.codigo, t.referencia, t.status, t.grupo_id, null, null, t.responsaveis, t.inicio, t.fim,
           t.projeto_id, t.status in ('a_iniciar','em_andamento','pausado')
      from trabalhos t
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'tipo', d.tipo, 'id', d.id, 'codigo', d.codigo, 'nome', d.nome, 'status', d.status, 'ativo', d.ativo,
           'grupo_id', d.grupo_id, 'logo_semente', d.logo_semente, 'supervisor', d.supervisor,
           'responsaveis', d.responsaveis, 'projeto_id', d.projeto_id, 'vejo', d.grupo_id = any(v.g),
           'plano_id', p.id, 'saude', p.saude, 'lanca_horas', coalesce(p.lanca_horas, false),
           -- a cadência das sprints (a do plano ou, sem ela, a da equipe), para
           -- mostrar as datas em sprints, e os dias úteis de uma sprint do plano,
           -- para mostrar o desvio
           'sprint_semanas', k.semanas, 'sprint_inicio', k.inicio,
           'dias_sprint', case when p.id is not null then k.semanas * cardinality(p.dias_uteis) end,
           'inicio', coalesce(s.inicio, p.inicio, d.d_inicio), 'fim', coalesce(s.fim, d.d_fim),
           'fim_alvo', coalesce(p.fim_alvo, d.d_fim), 'fim_linha_base', lb.fim,
           -- em dias úteis do calendário do plano, como em pj_indicadores
           'desvio_fim', case when s.fim is null or lb.fim is null then null
                              when s.fim > lb.fim then public.pj_n_dias_uteis(p.id, lb.fim + 1, s.fim)
                              when s.fim < lb.fim then -public.pj_n_dias_uteis(p.id, s.fim + 1, lb.fim)
                              else 0 end,
           'progresso', s.progresso, 'tarefas', coalesce(s.n, 0), 'concluidas', coalesce(s.feitas, 0),
           'atrasadas', coalesce(s.atrasadas, 0), 'criticas', coalesce(s.criticas, 0),
           'marcos_atrasados', coalesce(s.marcos_atrasados, 0),
           'proximo_marco', case when m.atividade_id is not null then jsonb_build_object(
                               'data', m.prazo,
                               'codigo', case when d.grupo_id = any(v.g) then m.codigo end,
                               'titulo', case when d.grupo_id = any(v.g) then m.titulo end) end,
           'atualizado_em', p.atualizado_em)
         order by d.ativo desc, d.tipo, d.codigo), '[]'::jsonb)
    from v cross join donos d
    left join pj_planos p on p.projeto_id = d.id or p.trabalho_id = d.id
    cross join lateral public.pj_sprint_cadencia(p.id) k
    left join lateral (
      select count(*) filter (where x.folha and x.tipo <> 'marco') as n,
             count(*) filter (where x.folha and x.tipo <> 'marco' and x.status = 'concluida') as feitas,
             count(*) filter (where x.folha and x.status <> 'concluida' and x.prazo < v.hoje) as atrasadas,
             count(*) filter (where x.critica and x.status <> 'concluida') as criticas,
             count(*) filter (where x.tipo = 'marco' and x.status <> 'concluida' and x.prazo < v.hoje) as marcos_atrasados,
             round(sum(greatest(coalesce(x.duracao, 1), 1) * x.progresso) filter (where x.folha and x.tipo <> 'marco')
                   / nullif(sum(greatest(coalesce(x.duracao, 1), 1)) filter (where x.folha and x.tipo <> 'marco'), 0), 1) as progresso,
             min(x.inicio) as inicio, max(x.prazo) as fim
        from (select i.*, a.status, a.prazo,
                     not exists (select 1 from pj_itens c where c.pai_id = i.atividade_id) as folha
                from pj_itens i join atividades a on a.id = i.atividade_id
               where i.plano_id = p.id and not a.arquivada) x
    ) s on true
    left join lateral (
      select max(b.fim) as fim from pj_linhas_base l join pj_linha_base_itens b on b.linha_base_id = l.id
       where l.plano_id = p.id and l.numero = p.linha_base_ativa
    ) lb on true
    left join lateral (
      select i.atividade_id, a.codigo, a.titulo, a.prazo
        from pj_itens i join atividades a on a.id = i.atividade_id
       where i.plano_id = p.id and i.tipo = 'marco' and not a.arquivada and a.status <> 'concluida' and a.prazo is not null
       order by a.prazo limit 1
    ) m on true
   where public.conta_ativa();
$$;

-- O valor agregado de um plano numa data, em horas (e em dinheiro, onde
-- há taxa). O planejado é o da linha de base ativa ou, sem ela, o plano
-- de hoje. O trabalho de cada folha é a estimativa do cartão ou, sem
-- ela, a duração vezes o dia de 1 FTE. PV distribui o trabalho por igual
-- entre o início e o fim; EV é o trabalho vezes o progresso daquele dia
-- (pj_progresso_hist); AC são as horas lançadas e não recusadas. Interna:
-- devolve custos; pj_indicadores e pj_evm_serie filtram.
create or replace function public.pj_evm_em(p_plano uuid, p_data date)
returns table (bac_h numeric, pv_h numeric, ev_h numeric, ac_h numeric,
               bac numeric, pv numeric, ev numeric, ac numeric, com_linha_base boolean)
language sql stable security definer
set search_path = public as $$
  with pl as (
    select p.id, public.pj_horas_dia(p.id) as hd, public.pj_hoje() as hoje,
           (select lb.id from pj_linhas_base lb where lb.plano_id = p.id and lb.numero = p.linha_base_ativa) as lb
      from pj_planos p where p.id = p_plano
  ),
  folhas as (
    select b.atividade_id, b.inicio, b.fim, coalesce(b.trabalho_h, greatest(coalesce(b.duracao, 1), 1) * pl.hd) as w, b.custo
      from pl join pj_linha_base_itens b on b.linha_base_id = pl.lb
     where b.tipo <> 'marco'
       and not exists (select 1 from pj_linha_base_itens c where c.linha_base_id = b.linha_base_id and c.pai_id = b.atividade_id)
    union all
    select i.atividade_id, i.inicio, a.prazo, coalesce(a.estimativa_h, greatest(coalesce(i.duracao, 1), 1) * pl.hd),
           public.pj_custo_item(i.atividade_id)
      from pl join pj_itens i on i.plano_id = pl.id join atividades a on a.id = i.atividade_id
     where pl.lb is null and i.tipo <> 'marco' and not a.arquivada
       and not exists (select 1 from pj_itens c where c.pai_id = i.atividade_id)
  ),
  f as (
    select f.w, f.custo,
           case when f.inicio is null or f.fim is null then 0
                when p_data < f.inicio then 0
                when p_data >= f.fim then 1
                else (p_data - f.inicio + 1)::numeric / (f.fim - f.inicio + 1) end as frac,
           coalesce(case when p_data >= pl.hoje
                         then (select i.progresso from pj_itens i where i.atividade_id = f.atividade_id)
                         else (select h.progresso from pj_progresso_hist h
                                where h.atividade_id = f.atividade_id and h.data <= p_data
                                order by h.data desc limit 1) end, 0) / 100.0 as prog
      from folhas f cross join pl
  ),
  h as (
    select coalesce(sum(x.horas), 0) as ac_h, sum(x.horas * public.pj_taxa_de(x.registro, x.data)) as ac
      from pj_horas x where x.plano_id = p_plano and x.data <= p_data and x.estado <> 'recusado'
  )
  select round(coalesce(sum(f.w), 0), 1), round(coalesce(sum(f.w * f.frac), 0), 1), round(coalesce(sum(f.w * f.prog), 0), 1),
         (select round(h.ac_h, 1) from h),
         round(sum(f.custo), 2), round(sum(f.custo * f.frac), 2), round(sum(f.custo * f.prog), 2),
         (select round(h.ac, 2) from h),
         (select pl.lb is not null from pl)
    from f;
$$;

-- Os números do plano na data de status: tarefas, atrasos, marcos,
-- progresso, desvio da linha de base, valor agregado, a sprint (o que ela
-- entregou e o que falta, e as entregas das últimas), horas e riscos.
-- Quem vê o quadro da equipe, ou gere o plano. Os valores em dinheiro só
-- para quem vê custos.
create or replace function public.pj_indicadores(p_plano uuid)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_pl  pj_planos%rowtype;
  v_ds  date;
  v_e   record;
  v_r   jsonb;
  v_lb  uuid;
  v_fim date; v_flb date;
  v_cpi numeric;
begin
  select * into v_pl from pj_planos where id = p_plano;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not (public.conta_ativa() and (public.pj_plano_grupo(p_plano) = any(public.quadros_que_vejo()) or public.pj_gestor(p_plano))) then
    return jsonb_build_object('status','sem_permissao'); end if;
  v_ds := coalesce(v_pl.data_status, public.pj_hoje());
  select id into v_lb from pj_linhas_base where plano_id = p_plano and numero = v_pl.linha_base_ativa;
  select * into v_e from public.pj_evm_em(p_plano, v_ds);

  with it as (
    select i.*, a.status, a.prazo, a.codigo, a.titulo,
           not exists (select 1 from pj_itens c where c.pai_id = i.atividade_id) as folha
      from pj_itens i join atividades a on a.id = i.atividade_id
     where i.plano_id = p_plano and not a.arquivada
  )
  select jsonb_build_object(
    'status', 'ok',
    'data_status', v_ds,
    'tarefas',          count(*) filter (where folha and tipo <> 'marco'),
    'concluidas',       count(*) filter (where folha and tipo <> 'marco' and status = 'concluida'),
    'em_andamento',     count(*) filter (where folha and tipo <> 'marco' and status in ('fazendo','revisao')),
    'atrasadas',        count(*) filter (where folha and status <> 'concluida' and prazo < v_ds),
    'sem_datas',        count(*) filter (where folha and (inicio is null or prazo is null)),
    'criticas',         count(*) filter (where critica and status <> 'concluida'),
    'marcos',           count(*) filter (where tipo = 'marco'),
    'marcos_concluidos', count(*) filter (where tipo = 'marco' and status = 'concluida'),
    'marcos_atrasados', count(*) filter (where tipo = 'marco' and status <> 'concluida' and prazo < v_ds),
    'progresso', round(coalesce(sum(greatest(coalesce(duracao, 1), 1) * progresso) filter (where folha and tipo <> 'marco')
                       / nullif(sum(greatest(coalesce(duracao, 1), 1)) filter (where folha and tipo <> 'marco'), 0), 0), 1),
    'inicio', min(inicio),
    'fim', max(prazo),
    'fim_alvo', v_pl.fim_alvo,
    'proximos_marcos', (select coalesce(jsonb_agg(jsonb_build_object('id', m.atividade_id, 'codigo', m.codigo, 'titulo', m.titulo,
                                                                    'data', m.prazo, 'critica', m.critica) order by m.prazo), '[]'::jsonb)
                          from (select * from it where tipo = 'marco' and status <> 'concluida' and prazo is not null
                                 order by prazo limit 5) m)
  ) into v_r from it;

  -- o desvio do fim em relação à linha de base, em dias úteis (positivo é atraso)
  v_fim := (v_r->>'fim')::date;
  select max(b.fim) into v_flb from pj_linha_base_itens b where b.linha_base_id = v_lb;
  v_r := v_r || jsonb_build_object(
    'linha_base', case when v_lb is not null then v_pl.linha_base_ativa end,
    'inicio_linha_base', (select min(b.inicio) from pj_linha_base_itens b where b.linha_base_id = v_lb),
    'fim_linha_base', v_flb,
    'desvio_fim', case when v_fim is null or v_flb is null then null
                       when v_fim > v_flb then public.pj_n_dias_uteis(p_plano, v_flb + 1, v_fim)
                       when v_fim < v_flb then -public.pj_n_dias_uteis(p_plano, v_fim + 1, v_flb)
                       else 0 end);

  -- o valor agregado (EAC = BAC / CPI; TCPI = o que falta / o que resta)
  v_cpi := case when v_e.ac_h > 0 then v_e.ev_h / v_e.ac_h end;
  v_r := v_r || jsonb_build_object('evm', jsonb_build_object(
    'com_linha_base', v_e.com_linha_base,
    'bac_h', v_e.bac_h, 'pv_h', v_e.pv_h, 'ev_h', v_e.ev_h, 'ac_h', v_e.ac_h,
    'sv_h', v_e.ev_h - v_e.pv_h, 'cv_h', v_e.ev_h - v_e.ac_h,
    'spi', round(v_e.ev_h / nullif(v_e.pv_h, 0), 2),
    'cpi', round(v_cpi, 2),
    'eac_h', round(case when v_cpi > 0 then v_e.bac_h / v_cpi else v_e.bac_h end, 1),
    'etc_h', round(greatest(case when v_cpi > 0 then v_e.bac_h / v_cpi else v_e.bac_h end - v_e.ac_h, 0), 1),
    'vac_h', round(v_e.bac_h - case when v_cpi > 0 then v_e.bac_h / v_cpi else v_e.bac_h end, 1),
    'tcpi', round((v_e.bac_h - v_e.ev_h) / nullif(v_e.bac_h - v_e.ac_h, 0), 2)));
  if public.pj_ve_custos() then
    v_r := jsonb_set(v_r, '{evm}', (v_r->'evm') || jsonb_build_object(
      'moeda', (select moeda from pj_config where id),
      'orcamento', v_pl.orcamento,
      'bac', v_e.bac, 'pv', v_e.pv, 'ev', v_e.ev, 'ac', v_e.ac,
      'cpi_custo', round(v_e.ev / nullif(v_e.ac, 0), 2),
      'eac', round(case when v_e.ev > 0 and v_e.ac > 0 then v_e.bac * v_e.ac / v_e.ev else v_e.bac end, 2)));
  end if;

  -- a sprint da data de status: o que ela já entregou e o que falta entregar até o fim dela (as
  -- tarefas que terminam nela e as que ficaram para trás); e as entregas das últimas seis sprints,
  -- desde a primeira do plano. Os marcos e as fases não contam: são entregas as tarefas concluídas.
  v_r := v_r || (
    with k as (
      select s.n, d.inicio, d.fim, (select c.semanas from public.pj_sprint_cadencia(p_plano) c) as semanas
        from (select public.pj_sprint_de(p_plano, v_ds) as n) s cross join lateral public.pj_sprint_datas(p_plano, s.n) d
    ), t as (
      select a.status = 'concluida' as feita, a.prazo, coalesce(i.fim_real, a.prazo) as entrega
        from pj_itens i join atividades a on a.id = i.atividade_id
       where i.plano_id = p_plano and not a.arquivada and i.tipo <> 'marco'
         and not exists (select 1 from pj_itens c where c.pai_id = i.atividade_id)
    ), h as (
      select g.n, (select count(*) from t where t.feita and public.pj_sprint_de(p_plano, t.entrega) = g.n) as entregues
        from k cross join lateral generate_series(
               -- desde a primeira sprint com trabalho (o começo do plano ou a primeira entrega), até seis para trás
               least(k.n, greatest(k.n - 5, coalesce(public.pj_sprint_de(p_plano, least(
                 (select min(x.inicio) from pj_itens x where x.plano_id = p_plano),
                 (select min(t.entrega) from t where t.feita))), k.n))),
               k.n) g(n)
    )
    select jsonb_build_object('sprint', jsonb_build_object(
      'numero', k.n, 'inicio', k.inicio, 'fim', k.fim, 'semanas', k.semanas,
      'entregues', (select count(*) from t where t.feita and t.entrega between k.inicio and k.fim),
      'pendentes', (select count(*) from t where not t.feita and t.prazo <= k.fim),
      'entregas', coalesce((select jsonb_agg(jsonb_build_object('numero', h.n, 'entregues', h.entregues) order by h.n) from h), '[]'::jsonb)))
      from k);

  -- as horas e o registro RAID
  v_r := v_r || (select jsonb_build_object(
      'horas_lancadas', coalesce(sum(h.horas) filter (where h.estado <> 'recusado'), 0),
      'horas_aprovadas', coalesce(sum(h.horas) filter (where h.estado = 'aprovado'), 0),
      'horas_pendentes', coalesce(sum(h.horas) filter (where h.estado = 'enviado'), 0))
    from pj_horas h where h.plano_id = p_plano);
  v_r := v_r || (select jsonb_build_object(
      'riscos_abertos', count(*) filter (where r.tipo = 'risco' and r.status in ('aberto','monitorando')),
      'riscos_altos', count(*) filter (where r.tipo = 'risco' and r.status in ('aberto','monitorando')
                                         and coalesce(r.probabilidade, 0) * coalesce(r.impacto, 0) >= 15),
      'problemas_abertos', count(*) filter (where r.tipo = 'problema' and r.status <> 'fechado'),
      'revisoes_vencidas', count(*) filter (where r.status <> 'fechado' and r.revisar_em < v_ds))
    from pj_riscos r where r.plano_id = p_plano);
  return v_r;
end $$;

-- A curva S do plano: PV, EV e AC semana a semana (no domingo), do
-- começo ao fim (ou a hoje, o que vier por último). EV e AC só até hoje.
create or replace function public.pj_evm_serie(p_plano uuid)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_pl    pj_planos%rowtype;
  v_de    date;
  v_ate   date;
  v_hoje  date := public.pj_hoje();
  v_cus   boolean := public.pj_ve_custos();
begin
  select * into v_pl from pj_planos where id = p_plano;
  if not found then return jsonb_build_object('status','nao_encontrado'); end if;
  if not (public.conta_ativa() and (public.pj_plano_grupo(p_plano) = any(public.quadros_que_vejo()) or public.pj_gestor(p_plano))) then
    return jsonb_build_object('status','sem_permissao'); end if;
  select least(min(b.inicio), (select min(i.inicio) from pj_itens i where i.plano_id = p_plano)),
         greatest(max(b.fim), (select max(a.prazo) from pj_itens i join atividades a on a.id = i.atividade_id
                                where i.plano_id = p_plano and not a.arquivada))
    into v_de, v_ate
    from pj_linhas_base l join pj_linha_base_itens b on b.linha_base_id = l.id
   where l.plano_id = p_plano and l.numero = v_pl.linha_base_ativa;
  v_de  := coalesce(v_de, (select min(i.inicio) from pj_itens i where i.plano_id = p_plano));
  v_ate := coalesce(v_ate, (select max(a.prazo) from pj_itens i join atividades a on a.id = i.atividade_id
                             where i.plano_id = p_plano and not a.arquivada));
  if v_de is null or v_ate is null then return jsonb_build_object('status','ok','serie','[]'::jsonb); end if;
  v_ate := greatest(v_ate, least(v_hoje, v_ate + 365));
  v_de  := date_trunc('week', v_de)::date + 6;
  if v_ate > v_de + 7 * 260 then v_ate := v_de + 7 * 260; end if;
  return jsonb_build_object('status','ok','serie', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'data', d::date, 'pv_h', e.pv_h,
             'ev_h', case when d::date <= v_hoje + 6 then e.ev_h end,
             'ac_h', case when d::date <= v_hoje + 6 then e.ac_h end,
             'pv', case when v_cus then e.pv end,
             'ev', case when v_cus and d::date <= v_hoje + 6 then e.ev end,
             'ac', case when v_cus and d::date <= v_hoje + 6 then e.ac end) order by d), '[]'::jsonb)
      from generate_series(v_de::timestamp, (v_ate + 6)::timestamp, interval '7 days') d
      cross join lateral public.pj_evm_em(p_plano, d::date) e));
end $$;

-- A carga de cada pessoa, dia a dia: a capacidade (a semana dela, de
-- segunda a sexta, fora os feriados da equipe), a ausência (férias e
-- afastamento), o engajado (FTE nos planos) e o alocado (as tarefas, pelo
-- calendário de cada plano). Interna: pj_carga agrega e decide de quem se
-- vê a ausência; o bi lê tudo.
create or replace function public.pj_carga_base(p_de date, p_ate date, p_registros integer[],
                                                p_ausencias_de integer[], p_todas_ausencias boolean)
returns table (registro integer, dia date, plano_id uuid, capacidade_h numeric, ausente_h numeric,
               engajado_h numeric, alocado_h numeric)
language sql stable security definer
set search_path = public as $$
  with cfg as (select horas_fte, capacidade_padrao_h from pj_config where id),
  dias as (
    select d::date as dia from generate_series(p_de::timestamp, p_ate::timestamp, interval '1 day') d
     where extract(isodow from d) < 6
       and not exists (select 1 from calendario_itens ci where ci.tipo = 'feriado' and ci.registro is null
                        and d::date between ci.data_inicio and coalesce(ci.data_fim, ci.data_inicio))
  ),
  pessoas as (
    select m.registro from membros m
     where not public.status_bloqueado(m.status) and (p_registros is null or m.registro = any(p_registros))
  ),
  caps as (
    select c.registro, c.desde,
           coalesce(lead(c.desde) over (partition by c.registro order by c.desde) - 1, 'infinity'::date) as ate,
           c.horas_semana
      from pj_capacidades c
  ),
  cap as (
    select p.registro, d.dia, null::uuid as plano_id,
           coalesce(c.horas_semana, (select capacidade_padrao_h from cfg)) / 5.0 as capacidade_h,
           case when exists (select 1 from agenda_ausencias au
                              where au.registro = p.registro and au.tipo in ('ferias','afastamento')
                                and (p_todas_ausencias or au.registro = any(coalesce(p_ausencias_de, '{}')))
                                and d.dia between (au.inicio at time zone 'America/Sao_Paulo')::date
                                              and ((au.fim - interval '1 second') at time zone 'America/Sao_Paulo')::date)
                then coalesce(c.horas_semana, (select capacidade_padrao_h from cfg)) / 5.0 else 0 end as ausente_h,
           0::numeric as engajado_h, 0::numeric as alocado_h
      from pessoas p cross join dias d
      left join caps c on c.registro = p.registro and d.dia between c.desde and c.ate
  ),
  eng as (
    select e.registro, d.dia, e.plano_id, 0::numeric, 0::numeric,
           e.fte * (select horas_fte from cfg) / cardinality(pl.dias_uteis), 0::numeric
      from pj_engajamentos e
      join pj_planos pl on pl.id = e.plano_id
      join pessoas pe on pe.registro = e.registro
     cross join lateral public.pj_dias_uteis(e.plano_id, greatest(e.inicio, p_de), least(e.fim, p_ate)) d(dia)
     where e.inicio <= p_ate and e.fim >= p_de
  ),
  alo0 as (
    select al.registro, al.unidades, al.trabalho_h, i.plano_id, i.inicio, a.prazo,
           least(a.prazo, p_ate, case when a.status = 'concluida' then coalesce(i.fim_real, a.prazo) else a.prazo end) as ate,
           public.pj_horas_dia(i.plano_id) as hd,
           case when al.trabalho_h is not null then public.pj_n_dias_uteis(i.plano_id, i.inicio, a.prazo) end as n
      from pj_alocacoes al
      join pj_itens i on i.atividade_id = al.atividade_id
      join atividades a on a.id = i.atividade_id
      join pessoas pe on pe.registro = al.registro
     where not a.arquivada and i.inicio is not null and a.prazo is not null
       and i.inicio <= p_ate and a.prazo >= p_de
       and not exists (select 1 from pj_itens c where c.pai_id = i.atividade_id)
  ),
  alo as (
    select x.registro, d.dia, x.plano_id, 0::numeric, 0::numeric, 0::numeric,
           case when x.trabalho_h is not null then x.trabalho_h / nullif(x.n, 0) else x.unidades * x.hd end
      from alo0 x
     cross join lateral public.pj_dias_uteis(x.plano_id, greatest(x.inicio, p_de), x.ate) d(dia)
  )
  select * from cap union all select * from eng union all select * from alo;
$$;

-- A carga por pessoa e período (dia, semana, mês ou sprint da equipe): uma linha de
-- capacidade por pessoa e período (plano_id nulo) e uma por plano com o
-- engajado e o alocado. Qualquer conta ativa (é o mapa de recursos da
-- equipe); a ausência dos outros, só a gestão e o PMO veem, e o próprio a
-- sua. Até 400 dias por vez.
create or replace function public.pj_carga(p_de date, p_ate date, p_passo text default 'semana',
                                           p_registros integer[] default null)
returns table (registro integer, periodo date, plano_id uuid, plano_codigo text, capacidade_h numeric,
               ausente_h numeric, engajado_h numeric, alocado_h numeric)
language sql stable security definer
set search_path = public as $$
  -- o período: o dia, a semana (segunda), o mês, ou a sprint da equipe (o primeiro dia dela)
  with k as (select semanas, inicio from public.pj_sprint_cadencia(null))
  select c.registro,
         case p_passo when 'dia' then c.dia when 'mes' then date_trunc('month', c.dia)::date
                      when 'sprint' then k.inicio + (floor((c.dia - k.inicio)::numeric / (7 * k.semanas)) * 7 * k.semanas)::integer
                      else date_trunc('week', c.dia)::date end,
         c.plano_id, public.pj_plano_codigo(c.plano_id),
         round(sum(c.capacidade_h), 2), round(sum(c.ausente_h), 2), round(sum(c.engajado_h), 2), round(sum(c.alocado_h), 2)
    from k cross join public.pj_carga_base(p_de, least(p_ate, p_de + 400), p_registros,
                              array[public.portal_registro_atual()], public.eh_gestao() or public.doc_gestor()) c
   where public.conta_ativa() and p_de is not null and p_ate is not null
   group by 1, 2, 3;
$$;

-- ============================================================
-- 27. BI: o que o Apache Superset lê
--     Visões estáveis no esquema bi (os nomes e as colunas daqui são o
--     contrato com os painéis: mudar é migração nova, com aviso). Quem
--     lê é o papel bi_leitor, sem login; a conta do Superset é criada à
--     mão, fora do repositório (senha não vai para o git), como em
--     superset/LEIAME.md. O bi não fica exposto na API do Supabase (o
--     PostgREST só publica os esquemas configurados) e anon e
--     authenticated não têm uso nele.
--     As visões rodam com os direitos do dono (que lê tudo): o bi é da
--     gestão. Custo só agregado por plano e mês; taxa de pessoa, nunca.
-- ------------------------------------------------------------
create schema if not exists bi;
comment on schema bi is 'Visões de leitura do Projects para o Apache Superset (papel bi_leitor). Ver superset/LEIAME.md.';
revoke all on schema bi from public;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'bi_leitor') then
    create role bi_leitor nologin;
  end if;
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on schema bi from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on schema bi from authenticated'; end if;
end $$;
comment on role bi_leitor is 'Leitura do esquema bi (Projects) para o Apache Superset. Sem login: a conta de serviço herda dele.';

-- Os planos, com o resumo do cronograma.
create or replace view bi.planos as
select p.id as plano_id,
       coalesce(pj.codigo, t.codigo) as codigo,
       coalesce(pj.nome, t.referencia) as nome,
       case when p.projeto_id is not null then 'projeto' else 'trabalho' end as tipo,
       coalesce(pj.status, t.status) as status_dono,
       g.id as grupo_id, g.nome as equipe,
       p.inicio, p.fim_alvo, p.data_status, p.saude, p.saude_texto, p.orcamento, p.linha_base_ativa,
       s.inicio_previsto, s.fim_previsto, s.progresso, s.tarefas, s.concluidas, s.atrasadas, s.criticas, s.marcos,
       lb.fim as fim_linha_base,
       case when s.fim_previsto is not null and lb.fim is not null then s.fim_previsto - lb.fim end as desvio_fim_dias,
       p.criado_em, p.atualizado_em,
       k.semanas as sprint_semanas, k.inicio as sprint_inicio, p.lanca_horas,
       public.pj_sprint_de(p.id, (now() at time zone 'America/Sao_Paulo')::date) as sprint_atual,
       public.pj_sprint_de(p.id, s.fim_previsto) as sprint_fim_previsto
  from public.pj_planos p
  cross join lateral public.pj_sprint_cadencia(p.id) k
  left join public.projetos  pj on pj.id = p.projeto_id
  left join public.trabalhos t  on t.id  = p.trabalho_id
  left join public.grupos    g  on g.id  = coalesce(pj.grupo_id, t.grupo_id)
  left join lateral (
    select min(x.inicio) as inicio_previsto, max(x.prazo) as fim_previsto,
           round(sum(greatest(coalesce(x.duracao, 1), 1) * x.progresso) filter (where x.folha and x.tipo <> 'marco')
                 / nullif(sum(greatest(coalesce(x.duracao, 1), 1)) filter (where x.folha and x.tipo <> 'marco'), 0), 1) as progresso,
           count(*) filter (where x.folha and x.tipo <> 'marco') as tarefas,
           count(*) filter (where x.folha and x.tipo <> 'marco' and x.status = 'concluida') as concluidas,
           count(*) filter (where x.folha and x.status <> 'concluida'
                              and x.prazo < (now() at time zone 'America/Sao_Paulo')::date) as atrasadas,
           count(*) filter (where x.critica and x.status <> 'concluida') as criticas,
           count(*) filter (where x.tipo = 'marco') as marcos
      from (select i.*, a.status, a.prazo,
                   not exists (select 1 from public.pj_itens c where c.pai_id = i.atividade_id) as folha
              from public.pj_itens i join public.atividades a on a.id = i.atividade_id
             where i.plano_id = p.id and not a.arquivada) x
  ) s on true
  left join lateral (
    select max(b.fim) as fim from public.pj_linhas_base l join public.pj_linha_base_itens b on b.linha_base_id = l.id
     where l.plano_id = p.id and l.numero = p.linha_base_ativa
  ) lb on true;

-- Os itens da EAP, com o número da EAP (1.2.3), a linha de base ativa e o desvio.
create or replace view bi.itens as
with recursive pos as (
  select i.atividade_id, i.plano_id, i.pai_id,
         row_number() over (partition by i.plano_id, i.pai_id order by i.ordem, a.seq) as n
    from public.pj_itens i join public.atividades a on a.id = i.atividade_id
),
arv as (
  select atividade_id, 1 as nivel, n::text as eap, lpad(n::text, 5, '0') as ordem_eap
    from pos where pai_id is null
  union all
  select c.atividade_id, arv.nivel + 1, arv.eap || '.' || c.n, arv.ordem_eap || '.' || lpad(c.n::text, 5, '0')
    from pos c join arv on c.pai_id = arv.atividade_id
)
select i.atividade_id, i.plano_id, coalesce(pj.codigo, t.codigo) as plano_codigo,
       arv.eap, arv.nivel, arv.ordem_eap,
       a.codigo, a.titulo, i.tipo,
       (select ap.codigo from public.atividades ap where ap.id = i.pai_id) as pai_codigo,
       not exists (select 1 from public.pj_itens c where c.pai_id = i.atividade_id) as folha,
       a.status, a.prioridade, a.responsavel, m.nome as responsavel_nome, cardinality(a.pessoas) as n_pessoas, a.etiquetas,
       i.modo, i.inicio, a.prazo as fim, i.duracao, i.progresso, a.estimativa_h, i.restante_h,
       i.restricao, i.restricao_data, i.data_limite, i.inicio_real, i.fim_real, i.folga_total, i.critica,
       (a.status <> 'concluida' and a.prazo < (now() at time zone 'America/Sao_Paulo')::date) as atrasada,
       (i.data_limite is not null and a.prazo > i.data_limite) as passou_data_limite,
       b.inicio as inicio_linha_base, b.fim as fim_linha_base, b.trabalho_h as trabalho_linha_base_h,
       case when a.prazo is not null and b.fim is not null then a.prazo - b.fim end as desvio_fim_dias,
       case when i.inicio is not null and b.inicio is not null then i.inicio - b.inicio end as desvio_inicio_dias,
       a.arquivada, a.criado_em, a.concluida_em,
       public.pj_sprint_de(i.plano_id, i.inicio) as sprint_comeco,
       public.pj_sprint_de(i.plano_id, a.prazo) as sprint,
       public.pj_sprint_de(i.plano_id, (a.concluida_em at time zone 'America/Sao_Paulo')::date) as sprint_concluida
  from public.pj_itens i
  join public.atividades a on a.id = i.atividade_id
  join public.pj_planos p on p.id = i.plano_id
  left join public.projetos  pj on pj.id = p.projeto_id
  left join public.trabalhos t  on t.id  = p.trabalho_id
  left join arv on arv.atividade_id = i.atividade_id
  left join public.membros m on m.registro = a.responsavel
  left join public.pj_linhas_base l on l.plano_id = p.id and l.numero = p.linha_base_ativa
  left join public.pj_linha_base_itens b on b.linha_base_id = l.id and b.atividade_id = i.atividade_id;

create or replace view bi.dependencias as
select r.id, r.tipo, r.defasagem,
       r.de_id, ad.codigo as de_codigo, id_.plano_id as de_plano_id,
       r.para_id, ap.codigo as para_codigo, ip.plano_id as para_plano_id,
       id_.plano_id <> ip.plano_id as entre_planos, r.criado_em
  from public.pj_relacoes r
  join public.atividades ad on ad.id = r.de_id join public.pj_itens id_ on id_.atividade_id = r.de_id
  join public.atividades ap on ap.id = r.para_id join public.pj_itens ip on ip.atividade_id = r.para_id;

create or replace view bi.alocacoes as
select al.atividade_id, a.codigo, i.plano_id, al.registro, m.nome, al.unidades, al.trabalho_h,
       coalesce(al.trabalho_h, al.unidades * coalesce(p.horas_dia, c.horas_dia) * coalesce(i.duracao, 0)) as horas_planejadas,
       i.inicio, a.prazo as fim, a.status
  from public.pj_alocacoes al
  join public.pj_itens i on i.atividade_id = al.atividade_id
  join public.atividades a on a.id = al.atividade_id
  join public.pj_planos p on p.id = i.plano_id
  join public.membros m on m.registro = al.registro
  cross join public.pj_config c
 where c.id and not a.arquivada;

create or replace view bi.engajamentos as
select e.id, e.plano_id, e.registro, m.nome, e.inicio, e.fim, e.fte, e.papel, e.estado,
       round(e.fte * c.horas_fte * ((e.fim - e.inicio + 1) / 7.0), 1) as horas_previstas, e.criado_em
  from public.pj_engajamentos e
  join public.membros m on m.registro = e.registro
  cross join public.pj_config c
 where c.id;

-- As horas lançadas, sem valor (o custo sai só agregado, abaixo).
create or replace view bi.horas as
select h.id, h.plano_id, h.atividade_id, a.codigo as atividade_codigo, h.registro, m.nome, h.data,
       date_trunc('week', h.data)::date as semana, date_trunc('month', h.data)::date as mes,
       h.horas, h.categoria, h.estado, h.decidido_em, h.criado_em
  from public.pj_horas h
  join public.membros m on m.registro = h.registro
  left join public.atividades a on a.id = h.atividade_id;

create or replace view bi.custos_mensais as
select h.plano_id, date_trunc('month', h.data)::date as mes,
       sum(h.horas) as horas,
       round(sum(h.horas * coalesce(tx.valor_hora, c.taxa_padrao)), 2) as custo,
       c.moeda
  from public.pj_horas h
  cross join public.pj_config c
  left join lateral (select t.valor_hora from public.pj_taxas t
                      where t.registro = h.registro and t.desde <= h.data order by t.desde desc limit 1) tx on true
 where c.id and h.estado <> 'recusado'
 group by h.plano_id, date_trunc('month', h.data), c.moeda;

create or replace view bi.riscos as
select r.id, r.codigo, r.tipo, r.plano_id, r.titulo, r.probabilidade, r.impacto,
       r.probabilidade * r.impacto as exposicao, r.estrategia, r.status, r.responsavel, m.nome as responsavel_nome,
       r.revisar_em, cardinality(r.atividades) as n_atividades, r.criado_em, r.atualizado_em
  from public.pj_riscos r left join public.membros m on m.registro = r.responsavel;

create or replace view bi.status_relatorios as
select s.id, s.plano_id, s.data, s.saude, s.autor, m.nome as autor_nome,
       (s.indicadores->>'progresso')::numeric as progresso,
       (s.indicadores->>'atrasadas')::integer as atrasadas,
       (s.indicadores->>'desvio_fim')::integer as desvio_fim_dias_uteis,
       (s.indicadores->'evm'->>'spi')::numeric as spi,
       (s.indicadores->'evm'->>'cpi')::numeric as cpi,
       s.resumo, s.criado_em
  from public.pj_status s left join public.membros m on m.registro = s.autor;

create or replace view bi.progresso_diario as
select h.atividade_id, a.codigo, i.plano_id, h.data, h.progresso, h.restante_h
  from public.pj_progresso_hist h
  join public.atividades a on a.id = h.atividade_id
  join public.pj_itens i on i.atividade_id = h.atividade_id;

-- A carga semanal de cada pessoa: de seis meses atrás a um ano à frente.
-- Uma linha de capacidade (plano nulo) e uma por plano.
create or replace view bi.carga_semanal as
select c.registro, m.nome, date_trunc('week', c.dia)::date as semana,
       c.plano_id, coalesce(pj.codigo, t.codigo) as plano_codigo,
       round(sum(c.capacidade_h), 2) as capacidade_h, round(sum(c.ausente_h), 2) as ausente_h,
       round(sum(c.engajado_h), 2) as engajado_h, round(sum(c.alocado_h), 2) as alocado_h
  from public.pj_carga_base(((now() at time zone 'America/Sao_Paulo')::date - 182),
                            ((now() at time zone 'America/Sao_Paulo')::date + 365), null, null, true) c
  join public.membros m on m.registro = c.registro
  left join public.pj_planos p on p.id = c.plano_id
  left join public.projetos  pj on pj.id = p.projeto_id
  left join public.trabalhos t  on t.id  = p.trabalho_id
 group by c.registro, m.nome, date_trunc('week', c.dia), c.plano_id, coalesce(pj.codigo, t.codigo);

-- A mesma carga, por sprint da equipe (a sprint e o primeiro dia dela).
create or replace view bi.carga_sprint as
select c.registro, m.nome, public.pj_sprint_de(null, c.dia) as sprint, min(c.dia) as inicio_sprint,
       c.plano_id, coalesce(pj.codigo, t.codigo) as plano_codigo,
       round(sum(c.capacidade_h), 2) as capacidade_h, round(sum(c.ausente_h), 2) as ausente_h,
       round(sum(c.engajado_h), 2) as engajado_h, round(sum(c.alocado_h), 2) as alocado_h
  from public.pj_carga_base(((now() at time zone 'America/Sao_Paulo')::date - 182),
                            ((now() at time zone 'America/Sao_Paulo')::date + 365), null, null, true) c
  join public.membros m on m.registro = c.registro
  left join public.pj_planos p on p.id = c.plano_id
  left join public.projetos  pj on pj.id = p.projeto_id
  left join public.trabalhos t  on t.id  = p.trabalho_id
 group by c.registro, m.nome, public.pj_sprint_de(null, c.dia), c.plano_id, coalesce(pj.codigo, t.codigo);

-- As sprints da equipe (a cadência de pj_config), de um ano atrás a dois à frente.
create or replace view bi.sprints as
select n as numero, 'S' || n as rotulo,
       k.inicio + (n - 1) * 7 * k.semanas as inicio,
       k.inicio + n * 7 * k.semanas - 1 as fim,
       (now() at time zone 'America/Sao_Paulo')::date
         between k.inicio + (n - 1) * 7 * k.semanas and k.inicio + n * 7 * k.semanas - 1 as atual
  from public.pj_sprint_cadencia(null) k
  cross join lateral generate_series(public.pj_sprint_de(null, (now() at time zone 'America/Sao_Paulo')::date - 365),
                                     public.pj_sprint_de(null, (now() at time zone 'America/Sao_Paulo')::date + 730)) n;

-- A curva S de cada plano, semana a semana (PV, EV e AC em horas e em dinheiro).
create or replace view bi.evm_semanal as
select p.id as plano_id, coalesce(pj.codigo, t.codigo) as plano_codigo, d::date as semana,
       e.bac_h, e.pv_h,
       case when d::date <= (now() at time zone 'America/Sao_Paulo')::date + 6 then e.ev_h end as ev_h,
       case when d::date <= (now() at time zone 'America/Sao_Paulo')::date + 6 then e.ac_h end as ac_h,
       e.bac, e.pv,
       case when d::date <= (now() at time zone 'America/Sao_Paulo')::date + 6 then e.ev end as ev,
       case when d::date <= (now() at time zone 'America/Sao_Paulo')::date + 6 then e.ac end as ac,
       e.com_linha_base
  from public.pj_planos p
  left join public.projetos  pj on pj.id = p.projeto_id
  left join public.trabalhos t  on t.id  = p.trabalho_id
  cross join lateral (
    select min(i.inicio) as de, max(a.prazo) as ate
      from public.pj_itens i join public.atividades a on a.id = i.atividade_id
     where i.plano_id = p.id and not a.arquivada
  ) r
  cross join lateral generate_series(date_trunc('week', r.de) + interval '6 days',
                                     least(greatest(r.ate, (now() at time zone 'America/Sao_Paulo')::date), r.de + 1820) + interval '6 days',
                                     interval '7 days') d
  cross join lateral public.pj_evm_em(p.id, d::date) e
 where r.de is not null and r.ate is not null;

create or replace view bi.pessoas as
select m.registro, m.nome, m.cargo, m.departamento, m.status,
       coalesce((select c.horas_semana from public.pj_capacidades c
                  where c.registro = m.registro and c.desde <= (now() at time zone 'America/Sao_Paulo')::date
                  order by c.desde desc limit 1),
                (select capacidade_padrao_h from public.pj_config where id)) as capacidade_h_semana
  from public.membros m;

-- O calendário: um dia por linha, de dois anos atrás a três à frente, com os feriados da equipe.
create or replace view bi.calendario as
select d::date as data, extract(isoyear from d)::integer as ano_iso, extract(week from d)::integer as semana_iso,
       extract(year from d)::integer as ano, extract(month from d)::integer as mes, extract(isodow from d)::integer as dia_semana,
       date_trunc('week', d)::date as semana, date_trunc('month', d)::date as inicio_mes,
       f.titulo as feriado,
       extract(isodow from d) < 6 and f.titulo is null as dia_util,
       public.pj_sprint_de(null, d::date) as sprint
  from generate_series(date_trunc('year', now()) - interval '2 years', date_trunc('year', now()) + interval '3 years', interval '1 day') d
  left join lateral (select ci.titulo from public.calendario_itens ci
                      where ci.tipo = 'feriado' and ci.registro is null
                        and d::date between ci.data_inicio and coalesce(ci.data_fim, ci.data_inicio) limit 1) f on true;

grant usage on schema bi to bi_leitor;
grant select on all tables in schema bi to bi_leitor;

-- ============================================================
-- 28. PERMISSÕES DAS FUNÇÕES, A TRAVA DA CONTA E O REGISTRO
-- ------------------------------------------------------------
do $$
declare f text;
begin
  -- o que o app chama, e o que as políticas perguntam
  foreach f in array array[
    'pj_plano_abrir(jsonb)','pj_plano_salvar(jsonb)','pj_config_ler()','pj_config_salvar(jsonb)',
    'pj_item_criar(jsonb)','pj_itens_vincular(jsonb)','pj_itens_salvar(jsonb)','pj_item_remover(jsonb)',
    'pj_relacao_salvar(jsonb)','pj_relacao_excluir(jsonb)','pj_linha_base_salvar(jsonb)','pj_linha_base_excluir(jsonb)',
    'pj_alocacoes_salvar(jsonb)','pj_engajamento_salvar(jsonb)','pj_engajamento_excluir(jsonb)',
    'pj_capacidade_salvar(jsonb)','pj_taxa_salvar(jsonb)',
    'pj_horas_salvar(jsonb)','pj_horas_excluir(jsonb)','pj_horas_decidir(jsonb)',
    'pj_risco_salvar(jsonb)','pj_risco_excluir(jsonb)','pj_status_salvar(jsonb)','pj_status_excluir(jsonb)',
    'pj_quadro_salvar(jsonb)','pj_quadro_excluir(jsonb)','pj_quadro_mover(jsonb)','pj_importar(jsonb)',
    'pj_plano_dados(uuid)','pj_carteira()','pj_indicadores(uuid)','pj_evm_serie(uuid)',
    'pj_carga(date,date,text,integer[])',
    'pj_plano_grupo(uuid)','pj_plano_codigo(uuid)','pj_plano_nome(uuid)','pj_link(text)',
    'pj_gestor(uuid)','pj_editor(uuid)','pj_planos_que_edito()','pj_planos_que_giro()','pj_ve_custos()',
    'pj_horas_dia(uuid)','pj_capacidade_de(integer,date)','pj_hoje()',
    'pj_sprint_cadencia(uuid)','pj_sprint_de(uuid,date)','pj_sprint_datas(uuid,integer)','pj_sprint_do_cartao(uuid,date,date,boolean)',
    'pj_dias_uteis(uuid,date,date)','pj_n_dias_uteis(uuid,date,date)'] loop
    execute format('revoke execute on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke execute on function public.%s from anon', f); end if;
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- internas: a taxa de cada pessoa, os custos, a carga com as ausências
  foreach f in array array['pj_taxa_de(integer,date)','pj_custo_item(uuid)','pj_registros_de(jsonb)','pj_hierarquia_conflita(uuid,uuid)',
                           'pj_evm_em(uuid,date)','pj_carga_base(date,date,integer[],integer[],boolean)'] loop
    execute format('revoke execute on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke execute on function public.%s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke execute on function public.%s from authenticated', f); end if;
  end loop;
end $$;
-- as visões do bi chamam estas
grant execute on function public.pj_evm_em(uuid,date), public.pj_carga_base(date,date,integer[],integer[],boolean),
                          public.pj_sprint_cadencia(uuid), public.pj_sprint_de(uuid,date) to bi_leitor;

do $$ begin
  if to_regprocedure('public.conta_ativa_travar()') is not null then perform public.conta_ativa_travar(); end if;
end $$;

insert into public.migracoes (id, descricao) values
  ('projects_1.0.0', 'Projects: o planejamento dos projetos e trabalhos (pj_planos), com a EAP sobre os cartões de Atividades (pj_itens), dependências fs/ss/ff/sf com defasagem, restrições e data limite, linhas de base 0 a 10, capacidade, engajamento (FTE) e alocação de pessoas, horas com aprovação, taxas, riscos/problemas/premissas/decisões (RSK/PRB/PRM/DEC), relatórios de status, quadros kanban do plano, histórico de progresso, importação em lote, carteira, indicadores e valor agregado; esquema bi e papel bi_leitor para o Apache Superset')
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- O QUE O SQL EDITOR MOSTRA NO FIM
-- ------------------------------------------------------------
select (select count(*) from public.pj_planos) as planos,
       (select count(*) from public.pj_itens) as itens,
       (select count(*) from information_schema.views where table_schema = 'bi') as "visões do bi",
       (select url_base from public.pj_config where id) as "endereço do app";

-- ============================================================
-- FIM, PROJECTS 1.0.0
--
-- Depois de rodar:
--   1) no Supabase, Authentication, URL Configuration, ponha
--      https://projects.neurodynamics.dev/** nas Redirect URLs (o login
--      é o mesmo do portal);
--   2) publique o app (o workflow do repositório projects publica no
--      GitHub Pages a cada push na main);
--   3) para os painéis, crie a conta do Superset como em
--      superset/LEIAME.md (a senha fica fora do git).
-- ============================================================
