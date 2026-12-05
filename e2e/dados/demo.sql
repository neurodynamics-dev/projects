-- ============================================================
-- O PLANO DE DEMONSTRAÇÃO do teste ponta a ponta (e2e/dados/gerar.mjs).
--
-- Roda num banco com o SOMA dos testes do portal (pj_soma) e a migração
-- do Projects. Monta dois planos pelas próprias funções do Projects, em
-- ordem cronológica, como se a equipe tivesse trabalhado de outubro até
-- sexta, 4/12/2026: o Équio (projeto, supervisor Bruno Tavares) e o
-- TRB-5 (trabalho, responsável Mateus Cruz), com fases, marcos,
-- dependências (uma entre os dois planos), linha de base, alocações,
-- engajamentos, horas (só o Équio lança; o TRB-5 vai por sprint, sem
-- horas), riscos, relatórios de status, comentários e um quadro manual.
--
-- Nas linhas "-- @calcular CÓDIGO REGISTRO" o gerar.mjs para, calcula o
-- cronograma do plano com o motor do app (src/lib/plano.ts) e grava o
-- resultado com pj_itens_salvar, como o app faria.
--
-- Só pessoas fictícias: as dos testes do portal.
-- ============================================================

-- ------------------------------------------------------------
-- Ajudantes (só no banco de demonstração)
-- ------------------------------------------------------------
-- "hoje" é sempre sexta, 4/12/2026: a fixture não muda com o dia em que
-- se gera, e o teste roda com o relógio do navegador parado nesse dia
create or replace function public.pj_hoje() returns date language sql stable as $$ select date '2026-12-04' $$;

-- o que já havia no banco (os avisos e o histórico novos são os da demonstração)
create table demo_inicio as
  select (select coalesce(max(id), 0) from notificacoes) as aviso, (select coalesce(max(id), 0) from atividade_log) as log;

create or replace function eu(p_reg integer) returns void language plpgsql as $$
begin
  perform set_config('teste.registro', coalesce(p_reg::text, ''), false);
  perform set_config('teste.papel', '', false);
  perform set_config('teste.uid', coalesce((select id::text from perfis where registro = p_reg), ''), false);
end $$;

create or replace function demo_ok(r jsonb, txt text) returns jsonb language plpgsql as $$
begin
  if r is null or r->>'status' <> 'ok' then raise exception 'demo: % falhou: %', txt, r; end if;
  return r;
end $$;

create or replace function plano(p_cod text) returns uuid language sql as $$
  select p.id from pj_planos p left join projetos pj on pj.id = p.projeto_id left join trabalhos t on t.id = p.trabalho_id
   where coalesce(pj.codigo, t.codigo) = p_cod $$;

create or replace function item(p_titulo text) returns uuid language plpgsql as $$
declare v uuid;
begin
  select i.atividade_id into v from pj_itens i join atividades a on a.id = i.atividade_id where a.titulo = p_titulo;
  if v is null then raise exception 'demo: não achei o item %', p_titulo; end if;
  return v;
end $$;

create or replace function cod(p_titulo text) returns text language sql as $$
  select codigo from atividades where id = item(p_titulo) $$;

create or replace function demo_item(p_cod text, p jsonb) returns uuid language plpgsql as $$
declare r jsonb;
begin
  if p ? 'pai' then p := (p - 'pai') || jsonb_build_object('pai_id', item(p->>'pai')); end if;
  r := demo_ok(pj_item_criar(p || jsonb_build_object('plano_id', plano(p_cod))), p->>'titulo');
  return (r->>'id')::uuid;
end $$;

create or replace function demo_liga(p_de text, p_para text, p_tipo text default 'fs', p_def integer default 0) returns void language plpgsql as $$
begin
  perform demo_ok(pj_relacao_salvar(jsonb_build_object('de_id', item(p_de), 'para_id', item(p_para), 'tipo', p_tipo, 'defasagem', p_def)),
                  p_de || ' → ' || p_para);
end $$;

create or replace function demo_aloca(p_titulo text, p_alocacoes jsonb) returns void language plpgsql as $$
begin
  perform demo_ok(pj_alocacoes_salvar(jsonb_build_object('id', item(p_titulo), 'alocacoes', p_alocacoes)), 'alocar ' || p_titulo);
end $$;

-- o estado de um item (progresso e datas reais), pela função do app
create or replace function demo_estado(p_cod text, p_titulo text, p jsonb) returns void language plpgsql as $$
begin
  perform demo_ok(pj_itens_salvar(jsonb_build_object('plano_id', plano(p_cod),
                    'itens', jsonb_build_array(p || jsonb_build_object('id', item(p_titulo))))), 'estado de ' || p_titulo);
end $$;

-- o histórico de progresso de semanas passadas (o valor agregado ao longo do tempo)
create or replace function demo_hist(p_titulo text, p_pontos jsonb, p_reg integer) returns void language sql as $$
  insert into pj_progresso_hist (atividade_id, data, progresso, registro)
  select item(p_titulo), k::date, v::numeric, p_reg from jsonb_each_text(p_pontos) t(k, v)
  on conflict (atividade_id, data) do update set progresso = excluded.progresso, registro = excluded.registro;
$$;

-- para o gerar.mjs: ler o plano e gravar o cálculo como alguém da equipe
create or replace function demo_dados(p_reg integer, p_cod text) returns jsonb language plpgsql as $$
begin perform eu(p_reg); return pj_plano_dados(plano(p_cod)); end $$;
create or replace function demo_salvar(p_reg integer, p jsonb) returns jsonb language plpgsql as $$
begin perform eu(p_reg); return pj_itens_salvar(p); end $$;
create or replace function demo_rpc(p_reg integer, p_sql text) returns jsonb language plpgsql as $$
declare r jsonb;
begin perform eu(p_reg); execute p_sql into r; return r; end $$;

-- ------------------------------------------------------------
-- 1. A equipe e o calendário
-- ------------------------------------------------------------
update membros set grupos = grupos || '{NRO_PROJECT_EQUIO}'::text[]
 where registro in (4, 17, 42, 47) and not ('NRO_PROJECT_EQUIO' = any(grupos));
update membros set cargo = case registro
  when 4  then 'Coordenadora de pesquisa' when 11 then 'Engenheiro de sinais' when 17 then 'Fisioterapeuta'
  when 23 then 'Comunicação' when 31 then 'Departamento de Pessoal' when 42 then 'Engenheiro eletrônico'
  when 47 then 'Engenheiro mecânico' else cargo end;

insert into calendario_itens (titulo, tipo, data_inicio, data_fim) values
  ('Nossa Senhora Aparecida', 'feriado', '2026-10-12', null),
  ('Finados', 'feriado', '2026-11-02', null),
  ('Dia da Consciência Negra', 'feriado', '2026-11-20', null),
  ('Natal', 'feriado', '2026-12-25', null),
  ('Confraternização Universal', 'feriado', '2027-01-01', null),
  ('Carnaval', 'feriado', '2027-02-08', '2027-02-09'),
  ('Sexta-feira Santa', 'feriado', '2027-03-26', null),
  ('Tiradentes', 'feriado', '2027-04-21', null);

-- férias e afastamentos (a carga desconta; os dos outros só a gestão vê)
insert into agenda_ausencias (registro, tipo, inicio, fim, dia_inteiro, observacao) values
  (11, 'ferias', '2026-12-21 00:00-03', '2026-12-25 00:00-03', true, 'Viagem de fim de ano'),
  (42, 'ferias', '2027-01-11 00:00-03', '2027-01-23 00:00-03', true, null),
  (47, 'afastamento', '2027-02-01 00:00-03', '2027-02-06 00:00-03', true, null);

-- ------------------------------------------------------------
-- 2. O Équio: o plano (o supervisor abre e configura)
-- ------------------------------------------------------------
do $$
declare v_pl uuid;
begin
  perform eu(11);
  v_pl := (demo_ok(pj_plano_abrir('{"codigo":"EQUIO"}'), 'abrir o EQUIO')->>'id')::uuid;
  perform demo_ok(pj_plano_salvar(jsonb_build_object('id', v_pl,
    'inicio', '2026-10-05', 'fim_alvo', '2027-03-31', 'orcamento', 48000, 'lanca_horas', true,
    'excecoes', '[{"data":"2026-12-28","util":false,"nome":"Recesso"},{"data":"2026-12-29","util":false,"nome":"Recesso"},
                  {"data":"2026-12-30","util":false,"nome":"Recesso"},{"data":"2026-12-31","util":false,"nome":"Recesso"}]'::jsonb)),
    'configurar o EQUIO');

  -- a EAP: três fases, dez tarefas e três marcos
  perform demo_item('EQUIO', '{"titulo":"Descoberta","tipo":"fase","etiquetas":["descoberta"]}');
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Descoberta', 'titulo', 'Entrevistas com fisioterapeutas',
    'duracao', 8, 'responsavel', 11, 'prioridade', 'alta', 'estimativa_h', 40, 'etiquetas', '["pesquisa"]'::jsonb,
    'descricao', E'Entender a rotina da reabilitação da mão depois do AVC: o que se mede, quanto tempo dura uma sessão e o que incomoda nas órteses de hoje.\n\n- [x] Roteiro da entrevista\n- [x] Seis entrevistas\n- [x] Síntese com os pontos em comum'));
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Descoberta', 'titulo', 'Requisitos do produto',
    'duracao', 6, 'responsavel', 4, 'estimativa_h', 24, 'etiquetas', '["documentação"]'::jsonb,
    'descricao', E'Os requisitos da órtese, a partir das entrevistas.\n\n| Requisito | Meta |\n| --- | --- |\n| Peso no antebraço | até 450 g |\n| Autonomia da bateria | uma sessão de 50 min |\n| Canais de EMG | 4 |'));
  perform demo_item('EQUIO', '{"pai":"Descoberta","titulo":"Requisitos aprovados","tipo":"marco","responsavel":4}');

  perform demo_item('EQUIO', '{"titulo":"Protótipo","tipo":"fase","etiquetas":["hardware"]}');
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Protótipo', 'titulo', 'Desenho mecânico',
    'duracao', 15, 'responsavel', 47, 'estimativa_h', 60, 'etiquetas', '["mecânica"]'::jsonb,
    'descricao', E'A estrutura da órtese em PETG, com as articulações dos dedos e o suporte do motor.\n\n- [x] Modelo 3D\n- [x] Impressão da primeira versão\n- [x] Ajuste das articulações'));
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Protótipo', 'titulo', 'Eletrônica e sensores',
    'duracao', 18, 'responsavel', 42, 'prioridade', 'alta', 'estimativa_h', 72, 'etiquetas', '["hardware","eletrônica"]'::jsonb,
    'descricao', E'A placa de aquisição: quatro canais de EMG e uma IMU, com o microcontrolador e a bateria.\n\n- [x] Escolher o amplificador\n- [x] Esquemático revisado por @Bruno Tavares\n- [ ] Montar os quatro canais\n- [ ] Medir o ruído na bancada',
    'mencionados', '[11]'::jsonb));
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Protótipo', 'titulo', 'Firmware de controle',
    'duracao', 15, 'responsavel', 11, 'prioridade', 'alta', 'estimativa_h', 60, 'etiquetas', '["firmware"]'::jsonb,
    'descricao', E'Leitura dos sensores, filtro do sinal e o controle do motor.\n\n- [x] Leitura da IMU\n- [ ] Filtro passa-faixa do EMG\n- [ ] Detecção da intenção de movimento\n- [ ] Controle do motor'));
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Protótipo', 'titulo', 'Montagem do protótipo',
    'duracao', 6, 'responsavel', 47, 'estimativa_h', 30, 'etiquetas', '["hardware"]'::jsonb));
  perform demo_item('EQUIO', '{"pai":"Protótipo","titulo":"Protótipo funcional","tipo":"marco","responsavel":11}');

  perform demo_item('EQUIO', '{"titulo":"Validação","tipo":"fase","etiquetas":["validação"]}');
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Validação', 'titulo', 'Plano de testes',
    'duracao', 5, 'responsavel', 17, 'estimativa_h', 20, 'etiquetas', '["documentação"]'::jsonb));
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Validação', 'titulo', 'Testes de bancada',
    'duracao', 15, 'responsavel', 17, 'estimativa_h', 90, 'etiquetas', '["testes"]'::jsonb));
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Validação', 'titulo', 'Ensaio com usuários',
    'duracao', 35, 'responsavel', 4, 'prioridade', 'alta', 'estimativa_h', 140, 'etiquetas', '["testes"]'::jsonb,
    'restricao', 'snet', 'restricao_data', '2027-01-11', 'status', 'backlog',
    'descricao', E'Dez voluntários, três sessões cada, no laboratório de biomecânica. Só começa com o parecer do comitê de ética.'));
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Validação', 'titulo', 'Relatório de validação',
    'duracao', 10, 'responsavel', 17, 'estimativa_h', 40, 'etiquetas', '["documentação"]'::jsonb, 'status', 'backlog'));
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Validação', 'titulo', 'Resumo para o congresso',
    'modo', 'manual', 'inicio', '2027-02-01', 'prazo', '2027-02-12', 'duracao', 10, 'responsavel', 11,
    'prioridade', 'baixa', 'estimativa_h', 16, 'etiquetas', '["publicação"]'::jsonb, 'status', 'backlog'));
  perform demo_item('EQUIO', jsonb_build_object('pai', 'Validação', 'titulo', 'Entrega ao comitê', 'tipo', 'marco',
    'responsavel', 11, 'data_limite', '2027-03-31'));

  -- as dependências
  perform demo_liga('Entrevistas com fisioterapeutas', 'Requisitos do produto');
  perform demo_liga('Requisitos do produto', 'Requisitos aprovados');
  perform demo_liga('Requisitos aprovados', 'Desenho mecânico');
  perform demo_liga('Requisitos aprovados', 'Eletrônica e sensores');
  perform demo_liga('Eletrônica e sensores', 'Firmware de controle', 'ss', 8);
  perform demo_liga('Desenho mecânico', 'Plano de testes', 'ss', 5);
  perform demo_liga('Desenho mecânico', 'Montagem do protótipo');
  perform demo_liga('Eletrônica e sensores', 'Montagem do protótipo');
  perform demo_liga('Firmware de controle', 'Montagem do protótipo');
  perform demo_liga('Montagem do protótipo', 'Protótipo funcional');
  perform demo_liga('Protótipo funcional', 'Testes de bancada');
  perform demo_liga('Testes de bancada', 'Ensaio com usuários');
  perform demo_liga('Plano de testes', 'Ensaio com usuários');
  perform demo_liga('Ensaio com usuários', 'Relatório de validação');
  perform demo_liga('Relatório de validação', 'Entrega ao comitê');
  perform demo_liga('Ensaio com usuários', 'Resumo para o congresso', 'relaciona');

  -- quem faz o quê (unidades em FTE: 0,5 é meio dia de trabalho por dia útil)
  perform demo_aloca('Entrevistas com fisioterapeutas', '[{"registro":11,"unidades":0.5},{"registro":4,"unidades":0.25}]');
  perform demo_aloca('Requisitos do produto', '[{"registro":4,"unidades":0.5}]');
  perform demo_aloca('Desenho mecânico', '[{"registro":47,"unidades":0.5}]');
  perform demo_aloca('Eletrônica e sensores', '[{"registro":42,"unidades":0.5},{"registro":47,"unidades":0.25}]');
  perform demo_aloca('Firmware de controle', '[{"registro":11,"unidades":0.5}]');
  perform demo_aloca('Montagem do protótipo', '[{"registro":47,"unidades":0.5},{"registro":42,"unidades":0.25}]');
  perform demo_aloca('Plano de testes', '[{"registro":17,"unidades":0.5}]');
  perform demo_aloca('Testes de bancada', '[{"registro":17,"unidades":0.75}]');
  perform demo_aloca('Ensaio com usuários', '[{"registro":4,"unidades":0.25},{"registro":17,"unidades":0.5}]');
  perform demo_aloca('Relatório de validação', '[{"registro":17,"unidades":0.5}]');
  perform demo_aloca('Resumo para o congresso', '[{"registro":11,"unidades":0.25}]');
end $$;

-- ------------------------------------------------------------
-- 3. O TRB-5: o responsável abre o plano do trabalho
-- ------------------------------------------------------------
do $$
declare v_pl uuid;
begin
  perform eu(47);
  v_pl := (demo_ok(pj_plano_abrir('{"codigo":"TRB-5"}'), 'abrir o TRB-5')->>'id')::uuid;
  perform demo_ok(pj_plano_salvar(jsonb_build_object('id', v_pl, 'inicio', '2026-11-16', 'fim_alvo', '2027-01-29',
    'saude', 'no_prazo', 'saude_texto', 'Driver da IMU quase pronto; a calibração começa na semana que vem.')), 'configurar o TRB-5');
  perform demo_item('TRB-5', jsonb_build_object('titulo', 'Driver da IMU', 'duracao', 10, 'responsavel', 11, 'estimativa_h', 20,
    'etiquetas', '["firmware"]'::jsonb, 'descricao', E'Leitura da IMU por SPI a 200 Hz, com a fila de amostras para o filtro.'));
  perform demo_item('TRB-5', jsonb_build_object('titulo', 'Rotina de calibração', 'duracao', 8, 'responsavel', 61, 'estimativa_h', 32,
    'etiquetas', '["firmware"]'::jsonb));
  perform demo_item('TRB-5', jsonb_build_object('titulo', 'Testes de integração', 'duracao', 6, 'responsavel', 61, 'estimativa_h', 24,
    'etiquetas', '["testes"]'::jsonb));
  perform demo_item('TRB-5', '{"titulo":"Firmware v0.1","tipo":"marco","responsavel":47}');
  perform demo_liga('Driver da IMU', 'Rotina de calibração');
  perform demo_liga('Rotina de calibração', 'Testes de integração');
  perform demo_liga('Testes de integração', 'Firmware v0.1');
  perform demo_aloca('Driver da IMU', '[{"registro":11,"unidades":0.25}]');
  perform demo_aloca('Rotina de calibração', '[{"registro":61,"unidades":0.5}]');
  perform demo_aloca('Testes de integração', '[{"registro":61,"unidades":0.5},{"registro":11,"unidades":0.25}]');
end $$;

-- o firmware do Équio usa o driver do TRB-5: uma dependência entre planos
do $$ begin perform eu(11); perform demo_liga('Driver da IMU', 'Montagem do protótipo'); end $$;

-- @calcular TRB-5 47
-- @calcular EQUIO 11

-- ------------------------------------------------------------
-- 4. A linha de base, aprovada no começo
-- ------------------------------------------------------------
do $$
begin
  perform eu(11);
  perform demo_ok(pj_linha_base_salvar(jsonb_build_object('plano_id', plano('EQUIO'), 'numero', 0, 'nome', 'Plano aprovado')), 'linha de base do EQUIO');
  perform eu(47);
  perform demo_ok(pj_linha_base_salvar(jsonb_build_object('plano_id', plano('TRB-5'), 'numero', 0, 'nome', 'Plano inicial')), 'linha de base do TRB-5');
end $$;
update pj_linhas_base set criado_em = '2026-10-02 16:20-03' where plano_id = plano('EQUIO');
update pj_linhas_base set criado_em = '2026-11-13 11:05-03' where plano_id = plano('TRB-5');

-- ------------------------------------------------------------
-- 5. Até 6/11: a descoberta pronta, o protótipo começando
-- ------------------------------------------------------------
do $$
begin
  perform eu(11);
  perform demo_estado('EQUIO', 'Entrevistas com fisioterapeutas', '{"inicio_real":"2026-10-05","fim_real":"2026-10-15","progresso":100}');
  perform demo_estado('EQUIO', 'Requisitos do produto', '{"inicio_real":"2026-10-16","fim_real":"2026-10-23","progresso":100}');
  perform demo_estado('EQUIO', 'Requisitos aprovados', '{"inicio_real":"2026-10-23","fim_real":"2026-10-23","progresso":100}');
  perform demo_estado('EQUIO', 'Desenho mecânico', '{"inicio_real":"2026-10-26","progresso":60}');
  perform demo_estado('EQUIO', 'Eletrônica e sensores', '{"inicio_real":"2026-10-26","progresso":30}');
  perform demo_estado('EQUIO', 'Plano de testes', '{"inicio_real":"2026-11-03","progresso":60}');
  perform demo_hist('Entrevistas com fisioterapeutas', '{"2026-10-09":55,"2026-10-15":100}', 11);
  perform demo_hist('Requisitos do produto', '{"2026-10-16":15,"2026-10-20":50,"2026-10-23":100}', 4);
  perform demo_hist('Requisitos aprovados', '{"2026-10-23":100}', 4);
  perform demo_hist('Desenho mecânico', '{"2026-10-30":25,"2026-11-06":60}', 47);
  perform demo_hist('Eletrônica e sensores', '{"2026-10-30":15,"2026-11-06":30}', 42);
  perform demo_hist('Plano de testes', '{"2026-11-06":60}', 17);
  perform demo_ok(pj_plano_salvar(jsonb_build_object('id', plano('EQUIO'), 'data_status', '2026-11-06')), 'data de status 6/11');
end $$;

-- ------------------------------------------------------------
-- 6. As horas de outubro a 4/12 (o que cada um lançou), antes dos
--    relatórios, que fotografam o valor agregado
-- ------------------------------------------------------------
insert into pj_horas (plano_id, atividade_id, registro, data, horas, categoria, criado_em, atualizado_em)
select i.plano_id, i.atividade_id, al.registro, d::date,
       greatest(1, round(al.unidades * 8 * (0.55 + ((extract(doy from d)::integer * 7 + al.registro * 3) % 5) / 10.0) * 2) / 2),
       case a.titulo when 'Entrevistas com fisioterapeutas' then 'pesquisa' when 'Requisitos do produto' then 'documentacao'
                     when 'Plano de testes' then 'documentacao' when 'Testes de integração' then 'teste' else 'desenvolvimento' end,
       (d::date + time '18:30') at time zone 'America/Sao_Paulo', (d::date + time '18:30') at time zone 'America/Sao_Paulo'
  from pj_itens i
  join atividades a on a.id = i.atividade_id
  join pj_alocacoes al on al.atividade_id = i.atividade_id
 cross join lateral generate_series(i.inicio_real::timestamp,
              least(coalesce(i.fim_real, date '2026-12-04'),
                    case a.titulo when 'Desenho mecânico' then date '2026-11-18' when 'Plano de testes' then date '2026-11-10'
                                  else date '2026-12-04' end)::timestamp,
              interval '1 day') d
 where i.inicio_real is not null and i.tipo = 'tarefa'
   and extract(isodow from d) < 6
   and not exists (select 1 from calendario_itens ci where ci.tipo = 'feriado' and ci.registro is null
                    and d::date between ci.data_inicio and coalesce(ci.data_fim, ci.data_inicio))
   and (extract(isodow from d)::integer + al.registro) % 4 <> 0
   and not (al.registro = 11 and d::date = '2026-12-04');

-- os itens que começaram depois de 6/11 entram nas horas mais abaixo, com o estado deles

-- ------------------------------------------------------------
-- 7. O relatório de 6/11 (no prazo)
-- ------------------------------------------------------------
do $$
begin
  perform eu(11);
  perform demo_ok(pj_status_salvar(jsonb_build_object('plano_id', plano('EQUIO'), 'data', '2026-11-06', 'saude', 'no_prazo',
    'resumo', 'Descoberta concluída na data. O desenho mecânico e a eletrônica andam conforme o plano.',
    'realizacoes', format(E'- Seis entrevistas com fisioterapeutas (%s)\n- Requisitos aprovados em 23/10 (%s)\n- Primeira impressão da estrutura em PETG',
                          cod('Entrevistas com fisioterapeutas'), cod('Requisitos aprovados')),
    'proximos', format(E'- [x] Fechar o desenho mecânico (%s)\n- [x] Receber os sensores de EMG\n- [x] Começar o firmware (%s)',
                       cod('Desenho mecânico'), cod('Firmware de controle')))), 'relatório de 6/11');
end $$;

-- ------------------------------------------------------------
-- 8. Até 27/11: os sensores atrasaram
-- ------------------------------------------------------------
do $$
begin
  perform eu(11);
  perform demo_estado('EQUIO', 'Desenho mecânico', '{"fim_real":"2026-11-18","progresso":100}');
  perform demo_estado('EQUIO', 'Plano de testes', '{"fim_real":"2026-11-10","progresso":100}');
  perform demo_estado('EQUIO', 'Eletrônica e sensores', '{"progresso":55,"duracao":30}');
  perform demo_estado('EQUIO', 'Firmware de controle', '{"inicio_real":"2026-11-12","progresso":20}');
  perform demo_hist('Desenho mecânico', '{"2026-11-13":85,"2026-11-18":100}', 47);
  perform demo_hist('Plano de testes', '{"2026-11-10":100}', 17);
  perform demo_hist('Eletrônica e sensores', '{"2026-11-13":40,"2026-11-20":50,"2026-11-27":55}', 42);
  perform demo_hist('Firmware de controle', '{"2026-11-13":5,"2026-11-20":12,"2026-11-27":20}', 11);
  perform demo_ok(pj_plano_salvar(jsonb_build_object('id', plano('EQUIO'), 'data_status', '2026-11-27')), 'data de status 27/11');
  perform eu(47);
  perform demo_estado('TRB-5', 'Driver da IMU', '{"inicio_real":"2026-11-16","progresso":45}');
  perform demo_hist('Driver da IMU', '{"2026-11-20":25,"2026-11-27":45}', 11);
end $$;

-- as horas de quem começou depois (o TRB-5 não lança horas: vai por sprint)
insert into pj_horas (plano_id, atividade_id, registro, data, horas, categoria, criado_em, atualizado_em)
select i.plano_id, i.atividade_id, al.registro, d::date,
       greatest(1, round(al.unidades * 8 * (0.55 + ((extract(doy from d)::integer * 7 + al.registro * 3) % 5) / 10.0) * 2) / 2),
       'desenvolvimento',
       (d::date + time '18:30') at time zone 'America/Sao_Paulo', (d::date + time '18:30') at time zone 'America/Sao_Paulo'
  from pj_itens i
  join atividades a on a.id = i.atividade_id
  join pj_alocacoes al on al.atividade_id = i.atividade_id
 cross join lateral generate_series(i.inicio_real::timestamp, '2026-12-04'::timestamp, interval '1 day') d
 where a.titulo = 'Firmware de controle'
   and extract(isodow from d) < 6
   and not exists (select 1 from calendario_itens ci where ci.tipo = 'feriado' and ci.registro is null
                    and d::date between ci.data_inicio and coalesce(ci.data_fim, ci.data_inicio))
   and (extract(isodow from d)::integer + al.registro + 1) % 4 <> 0
   and not (al.registro = 11 and d::date = '2026-12-04');

-- a reunião semanal, sem tarefa, toda segunda
insert into pj_horas (plano_id, atividade_id, registro, data, horas, categoria, descricao, criado_em, atualizado_em)
select plano('EQUIO'), null, r, d::date, 1, 'reuniao', 'Reunião semanal da equipe',
       (d::date + time '11:00') at time zone 'America/Sao_Paulo', (d::date + time '11:00') at time zone 'America/Sao_Paulo'
  from unnest(array[4, 11, 17, 42, 47]) r
 cross join generate_series('2026-10-05'::timestamp, '2026-11-30'::timestamp, interval '7 days') d
 where not exists (select 1 from calendario_itens ci where ci.tipo = 'feriado' and ci.registro is null and ci.data_inicio = d::date);

update pj_horas set descricao = 'Soldagem dos canais 1 e 2 da placa nova'
 where registro = 42 and atividade_id = item('Eletrônica e sensores') and data = (
   select max(data) from pj_horas where registro = 42 and atividade_id = item('Eletrônica e sensores'));
update pj_horas set descricao = 'Filtro passa-faixa do EMG: primeira versão'
 where registro = 11 and atividade_id = item('Firmware de controle') and data = (
   select max(data) from pj_horas where registro = 11 and atividade_id = item('Firmware de controle'));

-- aprovar o que é de antes desta semana: no Équio, o supervisor (e a coordenação, as dele);
-- no TRB-5, o responsável
do $$
declare v_ids jsonb; v_um uuid;
begin
  perform eu(11);
  select jsonb_agg(id) into v_ids from pj_horas where plano_id = plano('EQUIO') and registro <> 11 and data < '2026-11-30';
  perform demo_ok(pj_horas_decidir(jsonb_build_object('ids', v_ids, 'estado', 'aprovado')), 'aprovar as horas do EQUIO');
  perform eu(4);
  -- um lançamento do supervisor foi para o plano errado
  select id into v_um from pj_horas where plano_id = plano('EQUIO') and registro = 11 and atividade_id = item('Firmware de controle')
     and data between '2026-11-23' and '2026-11-27' order by data limit 1;
  select jsonb_agg(id) into v_ids from pj_horas where plano_id = plano('EQUIO') and registro = 11 and data < '2026-11-30' and id <> v_um;
  perform demo_ok(pj_horas_decidir(jsonb_build_object('ids', v_ids, 'estado', 'aprovado')), 'aprovar as horas do supervisor');
  perform demo_ok(pj_horas_decidir(jsonb_build_object('ids', jsonb_build_array(v_um), 'estado', 'recusado',
                    'motivo', 'Neste dia o trabalho foi na eletrônica: lance em Eletrônica e sensores.')), 'recusar uma');
end $$;

-- ------------------------------------------------------------
-- 9. O registro RAID
-- ------------------------------------------------------------
do $$
declare v_pl uuid := plano('EQUIO');
begin
  perform eu(11);
  perform demo_ok(pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'tipo', 'risco',
    'titulo', 'Atraso na importação dos sensores de EMG',
    'descricao', 'Os sensores vêm de um fornecedor só, de fora do país. Se a entrega atrasar, a eletrônica e o firmware param.',
    'probabilidade', 4, 'impacto', 4, 'estrategia', 'mitigar',
    'resposta', E'- [x] Pedir dois sensores a mais no mesmo pedido\n- [x] Seguir com o sensor antigo na bancada enquanto isso\n- [ ] Cotar um fornecedor nacional',
    'gatilho', 'Rastreio parado por mais de cinco dias úteis', 'responsavel', 42, 'status', 'ocorreu', 'revisar_em', '2026-12-07',
    'atividades', jsonb_build_array(item('Eletrônica e sensores'), item('Firmware de controle')), 'mencionados', '[42]'::jsonb)), 'RSK sensores');
  perform demo_ok(pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'tipo', 'risco',
    'titulo', 'Parecer do comitê de ética depois de janeiro',
    'descricao', 'O ensaio com usuários só começa com o parecer. O protocolo foi enviado em 01/12; a resposta costuma levar de três a cinco semanas.',
    'probabilidade', 3, 'impacto', 5, 'estrategia', 'mitigar',
    'resposta', 'Responder às pendências do comitê em até dois dias. Plano B: começar o ensaio com voluntários da equipe, que não pede parecer novo.',
    'gatilho', 'Sem parecer até 08/01', 'responsavel', 4, 'status', 'monitorando', 'revisar_em', '2026-12-11',
    'atividades', jsonb_build_array(item('Ensaio com usuários')))), 'RSK comitê');
  perform demo_ok(pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'tipo', 'risco',
    'titulo', 'Saída de membros no fim do semestre',
    'probabilidade', 2, 'impacto', 3, 'estrategia', 'aceitar',
    'resposta', 'Documentar o que cada um faz no cartão da tarefa; a passagem fica no próprio quadro.',
    'responsavel', 4, 'status', 'aberto', 'revisar_em', '2026-11-30')), 'RSK saída');
  perform demo_ok(pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'tipo', 'problema',
    'titulo', 'A placa de aquisição v1 queimou na bancada',
    'descricao', 'Curto no regulador de 3,3 V durante o teste de ruído. A placa v2 já tem o fusível.',
    'impacto', 3, 'responsavel', 42, 'status', 'aberto',
    'atividades', jsonb_build_array(item('Eletrônica e sensores')))), 'PRB placa');
  perform demo_ok(pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'tipo', 'premissa',
    'titulo', 'O laboratório de biomecânica fica livre a partir de janeiro',
    'descricao', 'Combinado com a coordenação do laboratório: três tardes por semana, de janeiro a março.',
    'responsavel', 17, 'status', 'aberto', 'atividades', jsonb_build_array(item('Ensaio com usuários')))), 'PRM laboratório');
  perform demo_ok(pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'tipo', 'decisao',
    'titulo', 'ESP32 no lugar do STM32 no protótipo',
    'descricao', E'O ESP32 já tem Bluetooth e a equipe conhece a placa. O STM32 fica para a versão de produção.\n\nDecidido com @Hugo Reis e @Mateus Cruz em 12/11.',
    'responsavel', 11, 'status', 'fechado',
    'atividades', jsonb_build_array(item('Eletrônica e sensores'), item('Firmware de controle')), 'mencionados', '[42,47]'::jsonb)), 'DEC ESP32');
end $$;
update pj_riscos set criado_em = '2026-10-08 10:00-03', atualizado_em = '2026-11-20 09:40-03' where titulo like 'Atraso na importação%';
update pj_riscos set criado_em = '2026-11-03 15:10-03', atualizado_em = '2026-12-01 17:05-03' where titulo like 'Parecer do comitê%';
update pj_riscos set criado_em = '2026-10-08 10:20-03', atualizado_em = '2026-10-08 10:20-03' where titulo like 'Saída de membros%';
update pj_riscos set criado_em = '2026-11-24 16:30-03', atualizado_em = '2026-11-24 16:30-03' where titulo like 'A placa de aquisição%';
update pj_riscos set criado_em = '2026-10-30 11:00-03', atualizado_em = '2026-10-30 11:00-03' where titulo like 'O laboratório%';
update pj_riscos set criado_em = '2026-11-12 18:00-03', atualizado_em = '2026-11-12 18:00-03' where titulo like 'ESP32%';

-- a descrição da eletrônica cita o risco e a decisão pelo código
do $$
begin
  perform eu(11);
  perform demo_ok(atividade_editar(jsonb_build_object('id', item('Eletrônica e sensores'), 'descricao',
    format(E'A placa de aquisição: quatro canais de EMG e uma IMU, com o microcontrolador e a bateria (%s).\n\n- [x] Escolher o amplificador\n- [x] Esquemático revisado por @Bruno Tavares\n- [ ] Montar os quatro canais\n- [ ] Medir o ruído na bancada\n\nO atraso dos sensores está no %s.',
           (select codigo from pj_riscos where titulo like 'ESP32%'), (select codigo from pj_riscos where titulo like 'Atraso na importação%')))),
    'descrição da eletrônica');
end $$;

-- @calcular TRB-5 47
-- @calcular EQUIO 11

-- ------------------------------------------------------------
-- 10. O relatório de 27/11 (em risco)
-- ------------------------------------------------------------
do $$
begin
  perform eu(11);
  perform demo_ok(pj_status_salvar(jsonb_build_object('plano_id', plano('EQUIO'), 'data', '2026-11-27', 'saude', 'em_risco',
    'resumo', 'Os sensores de EMG chegaram com três semanas de atraso: a eletrônica e o firmware estão atrás da linha de base e a entrega ao comitê perdeu folga.',
    'realizacoes', format(E'- Desenho mecânico concluído (%s), com dois dias de atraso\n- Plano de testes aprovado (%s)\n- Decisão pelo ESP32 (%s)',
                          cod('Desenho mecânico'), cod('Plano de testes'), (select codigo from pj_riscos where titulo like 'ESP32%')),
    'proximos', format(E'- [ ] @Hugo Reis: montar os quatro canais da placa v2 (%s)\n- [ ] @Bruno Tavares: filtro do EMG e controle do motor\n- [ ] Acompanhar o %s até 07/12',
                       cod('Eletrônica e sensores'), (select codigo from pj_riscos where titulo like 'Atraso na importação%')),
    'mencionados', '[42]'::jsonb, 'avisar_equipe', true)), 'relatório de 27/11');
end $$;
update pj_status set criado_em = (data + time '17:40') at time zone 'America/Sao_Paulo' where plano_id = plano('EQUIO');

-- ------------------------------------------------------------
-- 11. Esta semana (até sexta, 4/12)
-- ------------------------------------------------------------
do $$
begin
  perform eu(11);
  perform demo_estado('EQUIO', 'Eletrônica e sensores', '{"progresso":70}');
  perform demo_estado('EQUIO', 'Firmware de controle', '{"progresso":35}');
  perform demo_ok(pj_plano_salvar(jsonb_build_object('id', plano('EQUIO'), 'data_status', '2026-12-04')), 'data de status 4/12');
  perform eu(47);
  perform demo_estado('TRB-5', 'Driver da IMU', '{"progresso":60}');
end $$;
-- a última semana é a de hoje (o pj_itens_salvar já gravou o 4/12)

-- engajamentos (a distribuição de FTE de cima para baixo)
do $$
declare v_pl uuid := plano('EQUIO'); v_t5 uuid := plano('TRB-5'); r jsonb;
begin
  perform eu(11);
  perform demo_ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 11, 'inicio', '2026-10-05', 'fim', '2027-03-31',
    'fte', 0.5, 'papel', 'Supervisão e firmware', 'estado', 'confirmado')), 'engajar 11');
  perform demo_ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 4, 'inicio', '2026-10-05', 'fim', '2027-03-31',
    'fte', 0.25, 'papel', 'Coordenação clínica', 'estado', 'confirmado')), 'engajar 4');
  perform demo_ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 47, 'inicio', '2026-10-26', 'fim', '2026-12-18',
    'fte', 0.5, 'papel', 'Mecânica', 'estado', 'confirmado')), 'engajar 47');
  perform demo_ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 42, 'inicio', '2026-10-26', 'fim', '2026-12-18',
    'fte', 0.5, 'papel', 'Eletrônica', 'estado', 'confirmado')), 'engajar 42');
  perform demo_ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 17, 'inicio', '2026-11-02', 'fim', '2026-12-24',
    'fte', 0.25, 'papel', 'Testes', 'estado', 'confirmado')), 'engajar 17');
  perform demo_ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 17, 'inicio', '2027-01-04', 'fim', '2027-03-31',
    'fte', 0.75, 'papel', 'Testes e ensaio', 'estado', 'proposto', 'observacao', 'Depende da bolsa de 30 horas ser renovada.')), 'engajar 17 (proposto)');
  perform eu(47);
  perform demo_ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_t5, 'registro', 11, 'inicio', '2026-11-16', 'fim', '2027-01-29',
    'fte', 0.15, 'papel', 'Firmware', 'estado', 'confirmado')), 'engajar 11 no TRB-5');
  perform demo_ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_t5, 'registro', 61, 'inicio', '2026-11-16', 'fim', '2027-01-29',
    'fte', 0.5, 'papel', 'Calibração e testes', 'estado', 'confirmado')), 'engajar 61 no TRB-5');
  perform demo_ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_t5, 'registro', 47, 'inicio', '2026-11-16', 'fim', '2027-01-29',
    'fte', 0.1, 'papel', 'Responsável', 'estado', 'confirmado')), 'engajar 47 no TRB-5');
end $$;

-- capacidades (horas por semana para os projetos)
do $$
begin
  perform eu(11);
  perform demo_ok(pj_capacidade_salvar('{"desde":"2026-03-01","horas_semana":20,"observacao":"Bolsa de 20 horas"}'), 'capacidade 11');
  perform demo_ok(pj_capacidade_salvar('{"desde":"2027-01-04","horas_semana":28,"observacao":"Férias da faculdade: mais horas em janeiro e fevereiro"}'), 'capacidade 11 jan');
  perform demo_ok(pj_capacidade_salvar('{"desde":"2027-03-01","horas_semana":20,"observacao":"Volta às aulas"}'), 'capacidade 11 mar');
  perform eu(4);
  perform demo_ok(pj_capacidade_salvar('{"desde":"2026-03-01","horas_semana":16,"observacao":"Coordenação de dois projetos"}'), 'capacidade 4');
  perform demo_ok(pj_capacidade_salvar('{"registro":17,"desde":"2026-08-01","horas_semana":30,"observacao":"Bolsa de 30 horas"}'), 'capacidade 17');
end $$;

-- as taxas (só a gestão vê; o valor agregado em dinheiro sai delas)
do $$
begin
  perform eu(4);
  perform demo_ok(pj_config_salvar('{"taxa_padrao":25}'), 'taxa padrão');
  perform demo_ok(pj_taxa_salvar('{"registro":4,"desde":"2026-01-01","valor_hora":60}'), 'taxa 4');
  perform demo_ok(pj_taxa_salvar('{"registro":42,"desde":"2026-01-01","valor_hora":35}'), 'taxa 42');
  perform demo_ok(pj_taxa_salvar('{"registro":47,"desde":"2026-01-01","valor_hora":35}'), 'taxa 47');
end $$;

-- os quadros: o de status com limite em "fazendo", o por sprint (a atual e
-- as três seguintes, até quatro cartões em cada) e um com colunas próprias
do $$
declare v_pl uuid := plano('EQUIO'); v_q uuid; v_col jsonb;
begin
  perform eu(11);
  perform demo_ok(pj_quadro_salvar(jsonb_build_object('id', (select id from pj_quadros where plano_id = v_pl and tipo = 'status'),
    'config', '{"wip":{"fazendo":3}}'::jsonb)), 'limite do quadro');
  perform demo_ok(pj_quadro_salvar(jsonb_build_object('plano_id', v_pl, 'nome', 'Sprints', 'tipo', 'sprint',
    'config', '{"wip":{"sprint":4},"sprints":3}'::jsonb)), 'quadro por sprint');
  v_q := (demo_ok(pj_quadro_salvar(jsonb_build_object('plano_id', v_pl, 'nome', 'Fluxo de entrega', 'tipo', 'manual',
    'colunas', '[{"nome":"A fazer"},{"nome":"Em curso","wip":3},{"nome":"Em revisão"},{"nome":"Pronto","conclui":true}]'::jsonb)), 'quadro manual')->>'id')::uuid;
  select jsonb_object_agg(nome, id) into v_col from pj_quadro_colunas where quadro_id = v_q;
  perform demo_ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', item('Eletrônica e sensores'), 'para', v_col->>'Em curso', 'ordem', 1)), 'mover 1');
  perform demo_ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', item('Firmware de controle'), 'para', v_col->>'Em curso', 'ordem', 2)), 'mover 2');
  perform demo_ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', item('Montagem do protótipo'), 'para', v_col->>'A fazer', 'ordem', 1)), 'mover 3');
  perform demo_ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', item('Testes de bancada'), 'para', v_col->>'A fazer', 'ordem', 2)), 'mover 4');
  perform demo_ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', item('Plano de testes'), 'para', v_col->>'Pronto', 'ordem', 1)), 'mover 5');
  perform demo_ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', item('Desenho mecânico'), 'para', v_col->>'Pronto', 'ordem', 2)), 'mover 6');
end $$;

-- os comentários (o mesmo cartão do portal)
do $$
begin
  perform eu(42);
  perform demo_ok(atividade_comentar(jsonb_build_object('atividade_id', item('Eletrônica e sensores'),
    'corpo', 'Os sensores ficaram parados na alfândega. A previsão de entrega agora é 25/11. Enquanto isso sigo com o sensor antigo na bancada.')), 'c1');
  perform eu(11);
  perform demo_ok(atividade_comentar(jsonb_build_object('atividade_id', item('Eletrônica e sensores'),
    'corpo', format('@Hugo Reis registrei o %s como ocorrido e aumentei a duração para 30 dias. Se a placa nova atrasar mais, montamos o protótipo com a v1.',
                    (select codigo from pj_riscos where titulo like 'Atraso na importação%')),
    'mencionados', '[42]'::jsonb)), 'c2');
  perform eu(42);
  perform demo_ok(atividade_comentar(jsonb_build_object('atividade_id', item('Eletrônica e sensores'),
    'corpo', E'Chegaram. Já soldei dois canais:\n\n- [x] Canal 1\n- [x] Canal 2\n- [ ] Canal 3\n- [ ] Canal 4\n\n@Bruno Tavares a leitura já pode ser testada no firmware.',
    'mencionados', '[11]'::jsonb)), 'c3');
  perform eu(47);
  perform demo_ok(atividade_comentar(jsonb_build_object('atividade_id', item('Firmware de controle'),
    'corpo', format('@Bruno Tavares o driver da IMU do %s já entrega as amostras a 200 Hz; dá para reaproveitar aqui.', cod('Driver da IMU')),
    'mencionados', '[11]'::jsonb)), 'c4');
  perform eu(4);
  perform demo_ok(atividade_comentar(jsonb_build_object('atividade_id', item('Ensaio com usuários'),
    'corpo', format('Protocolo enviado ao comitê em 01/12. Acompanho no %s.', (select codigo from pj_riscos where titulo like 'Parecer do comitê%')))), 'c5');
end $$;
update atividade_comentarios c set criado_em = x.t::timestamptz
  from (values ('Os sensores ficaram%', '2026-11-20 10:12-03'), ('@Hugo Reis registrei%', '2026-11-20 11:03-03'),
               ('Chegaram.%', '2026-12-02 16:40-03'), ('@Bruno Tavares o driver%', '2026-12-03 09:25-03'),
               ('Protocolo enviado%', '2026-12-01 17:05-03')) x(corpo, t)
 where c.corpo like x.corpo;

-- cartões do quadro do Sinais, fora de qualquer plano (aparecem em Minhas tarefas)
do $$
begin
  perform eu(11);
  perform demo_ok(atividade_criar(jsonb_build_object('grupo_id', (select id from grupos where nome = 'Sinais'),
    'titulo', 'Revisar o artigo de filtragem adaptativa', 'prazo', '2026-12-10', 'responsavel', 11, 'prioridade', 'media')), 'cartão do Sinais 1');
  perform demo_ok(atividade_criar(jsonb_build_object('grupo_id', (select id from grupos where nome = 'Sinais'),
    'titulo', 'Apresentação no seminário interno', 'prazo', '2026-12-17', 'responsavel', 11, 'prioridade', 'baixa')), 'cartão do Sinais 2');
end $$;
update atividades set criado_em = '2026-11-25 14:00-03', atualizado_em = '2026-11-25 14:00-03'
 where titulo in ('Revisar o artigo de filtragem adaptativa', 'Apresentação no seminário interno');

-- o gravado igual ao calculado: o app abre sem diferença a gravar
-- @calcular TRB-5 47
-- @calcular EQUIO 11

-- ------------------------------------------------------------
-- 12. Os carimbos de tempo: o que as funções gravaram agora vai para o
--     dia em que teria acontecido (a fixture não muda a cada geração)
-- ------------------------------------------------------------
update pj_planos set criado_em = '2026-10-02 10:00-03', atualizado_em = '2026-12-04 10:30-03' where id = plano('EQUIO');
update pj_planos set criado_em = '2026-11-13 10:40-03', atualizado_em = '2026-12-04 10:45-03' where id = plano('TRB-5');
update pj_quadros set criado_em = (select criado_em from pj_planos where id = plano_id), atualizado_em = '2026-12-01 09:00-03';
update atividades a set criado_em = x.p_criado + (x.n * interval '1 minute'),
       atualizado_em = '2026-12-04 10:30-03',
       concluida_em = case when a.status = 'concluida' then (x.fim_real + time '18:00') at time zone 'America/Sao_Paulo' end
  from (select i.atividade_id, i.fim_real, p.criado_em as p_criado,
               row_number() over (partition by i.plano_id order by a2.criado_em, a2.seq) as n
          from pj_itens i join pj_planos p on p.id = i.plano_id join atividades a2 on a2.id = i.atividade_id) x
 where x.atividade_id = a.id;
-- a ordem no quadro do portal: atividade_criar grava o instante da criação
update atividades set ordem = extract(epoch from criado_em)
 where id in (select atividade_id from pj_itens)
    or titulo in ('Revisar o artigo de filtragem adaptativa', 'Apresentação no seminário interno');
update pj_itens i set criado_em = a.criado_em, atualizado_em = '2026-12-04 10:30-03',
       calculado_em = case when calculado_em is not null then '2026-12-04 10:30-03'::timestamptz end
  from atividades a where a.id = i.atividade_id;
update pj_alocacoes al set criado_em = a.criado_em from atividades a where a.id = al.atividade_id;
update pj_relacoes r set criado_em = a.criado_em from atividades a where a.id = r.para_id;
update pj_engajamentos e set criado_em = (e.inicio - 3 + time '10:00') at time zone 'America/Sao_Paulo', atualizado_em = (e.inicio - 3 + time '10:00') at time zone 'America/Sao_Paulo';
update pj_capacidades set definido_em = (desde - 1 + time '09:00') at time zone 'America/Sao_Paulo';
update pj_horas set decidido_em = (data + 4 + time '10:00') at time zone 'America/Sao_Paulo' where decidido_em is not null;

-- o histórico dos cartões: cada evento na data do que ele registra
update atividade_log l set criado_em = case
    when l.tipo = 'comentou' then l.criado_em   -- logo abaixo, um a um
    when l.tipo = 'moveu' and l.para = 'concluida' then coalesce((i.fim_real + time '18:00') at time zone 'America/Sao_Paulo', a.criado_em)
    when l.tipo = 'moveu' then coalesce((i.inicio_real + time '09:00') at time zone 'America/Sao_Paulo', a.criado_em)
    when l.tipo = 'editou' then '2026-11-20 09:45-03'::timestamptz
    when l.tipo = 'prazo' and i.fim_real is not null and l.para = i.fim_real::text
      then (i.fim_real + time '18:05') at time zone 'America/Sao_Paulo'
    when l.tipo = 'prazo' and a.titulo in ('Eletrônica e sensores', 'Firmware de controle', 'Montagem do protótipo', 'Protótipo funcional',
                                           'Testes de bancada', 'Ensaio com usuários', 'Relatório de validação', 'Entrega ao comitê')
      and l.de is not null then '2026-11-20 11:00-03'::timestamptz
    else a.criado_em + interval '30 seconds' end
  from atividades a left join pj_itens i on i.atividade_id = a.id
 where a.id = l.atividade_id and l.id > (select log from demo_inicio);

-- o k-ésimo "comentou" de alguém num cartão é o k-ésimo comentário dele ali
update atividade_log l set criado_em = c.criado_em
  from (select id, atividade_id, registro, row_number() over (partition by atividade_id, registro order by id) as k
          from atividade_log where tipo = 'comentou' and id > (select log from demo_inicio)) x
  join (select atividade_id, registro, criado_em, row_number() over (partition by atividade_id, registro order by criado_em) as k
          from atividade_comentarios) c on c.atividade_id = x.atividade_id and c.registro = x.registro and c.k = x.k
 where l.id = x.id;

-- os avisos: na data do que avisam; os mais antigos, lidos
update notificacoes n set criado_em = coalesce(
    case
      when n.tipo = 'atividade_mencao' and n.titulo like '%Eletrônica%' and n.registro = 11 then '2026-12-02 16:40-03'::timestamptz
      when n.tipo = 'atividade_mencao' and n.titulo like '%Firmware de controle%' then '2026-12-03 09:25-03'::timestamptz
      when n.tipo = 'atividade_mencao' and n.titulo like '%Eletrônica%' then '2026-11-20 11:03-03'::timestamptz
      when n.tipo = 'atividade_comentario' and n.titulo like '%Ensaio%' then '2026-12-01 17:05-03'::timestamptz
      when n.tipo = 'atividade_comentario' then '2026-12-02 16:41-03'::timestamptz
      when n.tipo = 'atividade_horas' then '2026-12-01 10:00-03'::timestamptz
      when n.tipo = 'atividade_status' then '2026-11-27 17:40-03'::timestamptz
      when n.tipo = 'atividade_prazo' then '2026-11-20 11:00-03'::timestamptz
      when n.tipo = 'atividade_moveu' then '2026-11-16 09:05-03'::timestamptz
      when n.tipo = 'atividade_alocacao' and n.href like '%TRB-5%' then '2026-11-13 11:10-03'::timestamptz
      when n.tipo = 'atividade_alocacao' then '2026-10-23 10:00-03'::timestamptz
      when n.tipo = 'atividade_risco' then '2026-11-20 09:40-03'::timestamptz
      when n.tipo = 'atividade_atribuida' and n.href like '%T5-%' then '2026-11-13 10:42-03'::timestamptz
      when n.tipo = 'atividade_atribuida' then '2026-10-02 10:05-03'::timestamptz
    end, '2026-11-30 09:00-03'::timestamptz),
    lida = n.tipo in ('atividade_atribuida', 'atividade_alocacao', 'atividade_prazo')
 where n.id > (select aviso from demo_inicio);
