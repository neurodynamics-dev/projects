\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste do Projects 1.0.0: o plano, os itens sobre os cartões, o
-- calendário, as dependências, as linhas de base, as pessoas (FTE), as
-- horas, os riscos, os relatórios, os quadros, a importação, a leitura,
-- a RLS e o bi.
-- Roda num banco com o SOMA até a 2.23.0 e as pessoas dos testes do
-- portal (o rodar.sh monta). Aplica a migração duas vezes.
-- ============================================================
create or replace function ok(cond boolean, txt text) returns void language plpgsql as $$
begin
  if cond then raise notice '  ok   %', txt;
  else raise exception 'FALHOU: %', txt; end if;
end $$;
-- quem age: o uid do perfil (o papel vem dos perfis e dos grupos)
create or replace function eu(p_reg integer, p_papel text default null) returns void language plpgsql as $$
begin
  perform set_config('teste.registro', coalesce(p_reg::text, ''), false);
  perform set_config('teste.papel', coalesce(p_papel, ''), false);
  perform set_config('teste.uid', coalesce((select id::text from perfis where registro = p_reg), ''), false);
end $$;
create or replace function avisos(p_reg integer, p_tipo text) returns integer language sql security definer as $$
  select count(*)::integer from notificacoes where registro = p_reg and tipo = p_tipo $$;
create or replace function recusa(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return null;
exception when others then return sqlerrm; end $$;
create or replace function item(p_titulo text) returns uuid language sql security definer as $$
  select id from atividades where titulo = p_titulo order by criado_em desc limit 1 $$;
create or replace function plano(p_cod text) returns uuid language plpgsql security definer as $$
begin
  return (select p.id from pj_planos p left join projetos pj on pj.id = p.projeto_id left join trabalhos t on t.id = p.trabalho_id
           where coalesce(pj.codigo, t.codigo) = p_cod);
end $$;
grant execute on function ok(boolean, text), item(text), plano(text), avisos(integer, text) to public;

-- ------------------------------------------------------------
-- 1. A migração, duas vezes
-- ------------------------------------------------------------
\ir ../projects_1.0.0.sql
\ir ../projects_1.0.0.sql

do $$
begin
  raise notice 'A estrutura';
  perform ok((select count(*) from pg_tables where schemaname = 'public' and tablename like 'pj\_%') = 18, '18 tabelas pj_');
  perform ok((select bool_and(rowsecurity) from pg_tables where schemaname = 'public' and tablename like 'pj\_%'), 'todas com RLS');
  perform ok((select count(*) from pg_policies where schemaname = 'public' and tablename like 'pj\_%' and policyname = 'conta_ativa') = 18,
             'todas com a trava de conta bloqueada');
  perform ok((select count(*) from information_schema.views where table_schema = 'bi') = 16, '16 visões no bi');
  perform ok(not has_function_privilege('anon', 'public.pj_plano_dados(uuid)', 'execute'), 'anon não chama as funções');
  perform ok(has_function_privilege('authenticated', 'public.pj_itens_salvar(jsonb)', 'execute'), 'quem entrou chama');
  perform ok(not has_function_privilege('authenticated', 'public.pj_taxa_de(integer,date)', 'execute')
             and not has_function_privilege('authenticated', 'public.pj_evm_em(uuid,date)', 'execute'), 'as de custo são internas');
  perform ok(not has_table_privilege('authenticated', 'public.pj_itens', 'insert')
             and not has_table_privilege('authenticated', 'public.pj_horas', 'update'), 'nenhuma escrita direta');
  perform ok(not has_schema_privilege('authenticated', 'bi', 'usage') and not has_schema_privilege('anon', 'bi', 'usage'), 'o bi não é da API');
  perform ok(has_table_privilege('bi_leitor', 'bi.itens', 'select') and not has_table_privilege('bi_leitor', 'public.pj_taxas', 'select'),
             'o bi_leitor lê o bi e não as tabelas');
  perform ok((select count(*) from migracoes where id = 'projects_1.0.0') = 1, 'registrada uma vez');
end $$;

-- ------------------------------------------------------------
-- 2. O plano
-- ------------------------------------------------------------
do $$
declare r jsonb; v_pl uuid; v_t5 uuid;
begin
  raise notice 'O plano';
  perform eu(60);
  perform ok(pj_plano_abrir('{"codigo":"EQUIO"}')->>'status' = 'sem_permissao', 'quem não está na equipe não abre o plano');
  perform eu(45);
  perform ok(pj_plano_abrir('{"codigo":"EQUIO"}')->>'status' = 'sem_permissao', 'conta de egresso não abre');
  perform eu(11);
  perform ok(pj_plano_abrir('{"codigo":"NADA"}')->>'status' = 'nao_encontrado', 'código que não existe');
  r := pj_plano_abrir('{"codigo":"equio"}');
  perform ok(r->>'status' = 'ok' and (r->>'criado')::boolean, 'o supervisor abre o plano do EQUIO (em qualquer caixa)');
  v_pl := (r->>'id')::uuid;
  r := pj_plano_abrir('{"codigo":"EQUIO"}');
  perform ok((r->>'id')::uuid = v_pl and not (r->>'criado')::boolean, 'abrir de novo devolve o mesmo plano');
  perform ok((select count(*) from pj_quadros where plano_id = v_pl and tipo = 'status') = 1, 'o plano nasce com o quadro por status');
  perform ok(pj_gestor(v_pl) and pj_editor(v_pl), 'o supervisor gere o plano');

  perform eu(61);   -- a equipe do TRB-5
  r := pj_plano_abrir('{"codigo":"TRB-5"}');
  perform ok(r->>'status' = 'ok', 'a equipe do trabalho abre o plano dele');
  v_t5 := (r->>'id')::uuid;
  perform ok((select inicio from pj_planos where id = v_t5) = pj_hoje(), 'sem início no trabalho, o plano começa hoje');
  perform ok(pj_editor(v_t5) and not pj_gestor(v_t5), 'a equipe edita, não gere');
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_t5, 'saude', 'em_risco'))->>'status' = 'sem_permissao', 'e não configura');
  perform eu(47);   -- responsável do TRB-5
  perform ok(pj_gestor(v_t5), 'o responsável do trabalho gere');
  r := pj_plano_salvar(jsonb_build_object('id', v_t5, 'dias_uteis', '[6,1,2,3,4,5,5]'::jsonb, 'saude', 'no_prazo'));
  perform ok(r->>'status' = 'ok' and (select dias_uteis from pj_planos where id = v_t5) = '{1,2,3,4,5,6}', 'os dias úteis em ordem, sem repetição');
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_t5, 'saude', 'otimo'))->>'campo' = 'saude', 'saúde inválida');
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_t5, 'dias_uteis', '[]'::jsonb))->>'campo' = 'dias_uteis', 'sem dia útil não dá');
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_t5, 'inicio', '2027-05-01', 'fim_alvo', '2027-01-01'))->>'status' = 'invalido',
             'o fim alvo não vem antes do início');
end $$;

-- ------------------------------------------------------------
-- 3. Os itens: cartões do quadro da equipe
-- ------------------------------------------------------------
do $$
declare r jsonb; v_pl uuid := plano('EQUIO'); v_f uuid; v_a uuid;
begin
  raise notice 'Os itens';
  perform eu(11);
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_pl, 'inicio', '2027-01-04', 'fim_alvo', '2027-03-31'))->>'status' = 'ok', 'o início do plano');
  r := pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'Protótipo', 'tipo', 'fase'));
  perform ok(r->>'status' = 'ok' and r->>'codigo' like 'EQU-%', 'a fase é um cartão do quadro da equipe (EQU-n)');
  v_f := (r->>'id')::uuid;
  perform ok((select grupo_id from atividades where id = v_f) = (select grupo_id from projetos where codigo = 'EQUIO'), 'no grupo do projeto');
  r := pj_item_criar(jsonb_build_object('plano_id', v_pl, 'pai_id', v_f, 'titulo', 'Desenho da placa', 'inicio', '2027-01-04',
         'duracao', 5, 'prazo', '2027-01-08', 'responsavel', 47, 'estimativa_h', 30, 'mencionados', jsonb_build_array(60)));
  v_a := (r->>'id')::uuid;
  perform ok(r->>'status' = 'ok' and (select prazo from atividades where id = v_a) = '2027-01-08', 'a tarefa: o fim é o prazo do cartão');
  perform ok((select pai_id = v_f and inicio = '2027-01-04' and duracao = 5 from pj_itens where atividade_id = v_a), 'e o resto no item');
  perform ok(avisos(47, 'atividade_atribuida') >= 1, 'o responsável é avisado como no portal');
  perform ok((select href from notificacoes where registro = 60 and tipo = 'atividade_mencao' order by id desc limit 1)
             like 'https://projects.neurodynamics.dev/#/t/EQU-%', 'a menção leva ao Projects');
  r := pj_item_criar(jsonb_build_object('plano_id', v_pl, 'pai_id', v_f, 'titulo', 'Montagem', 'inicio', '2027-01-11',
         'duracao', 3, 'prazo', '2027-01-13', 'responsavel', 47));
  perform ok(r->>'status' = 'ok', 'outra tarefa');
  r := pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'Protótipo pronto', 'tipo', 'marco', 'prazo', '2027-01-14'));
  perform ok((select inicio = '2027-01-14' and duracao = 0 from pj_itens where atividade_id = (r->>'id')::uuid),
             'o marco: início no prazo, duração zero');
  perform ok((select ordem from pj_itens where atividade_id = item('Montagem')) > (select ordem from pj_itens where atividade_id = v_a),
             'a ordem segue a criação');
  perform ok(pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'X', 'inicio', '2027-01-10', 'prazo', '2027-01-05'))->>'campo' = 'prazo',
             'o prazo não vem antes do início');
  perform ok(pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'X', 'restricao', 'mso'))->>'campo' = 'restricao_data',
             'restrição com data pede a data');
  perform ok(pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'X', 'tipo', 'epico'))->>'campo' = 'tipo', 'tipo inválido');
  perform ok(pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'X', 'grupo_id', (select id from grupos where nome = 'Sinais')))->>'campo' = 'grupo_id',
             'só no quadro da equipe ou num abaixo dele');
  perform ok(pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', ' '))->>'campo' = 'titulo', 'título vazio, não');
  perform eu(23);
  perform ok(pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'X'))->>'status' = 'sem_permissao', 'quem só lê o quadro não cria');

  raise notice 'Vincular cartões que já existem';
  perform eu(11);
  r := atividade_criar(jsonb_build_object('grupo_id', (select grupo_id from projetos where codigo = 'EQUIO'), 'titulo', 'Cartão antigo', 'prazo', '2027-02-10'));
  perform ok(pj_itens_vincular(jsonb_build_object('plano_id', v_pl, 'ids', jsonb_build_array(r->>'id', gen_random_uuid())))->>'n' = '1',
             'o cartão do quadro entra no plano (o id que não existe fica de fora)');
  perform ok((select modo = 'manual' and inicio = '2027-02-10' and duracao = 1 from pj_itens where atividade_id = (r->>'id')::uuid),
             'manual, num dia, no prazo');
  perform ok(pj_itens_vincular(jsonb_build_object('plano_id', v_pl, 'ids', jsonb_build_array(r->>'id')))->>'n' = '0', 'e não entra duas vezes');
  perform ok(pj_item_remover(jsonb_build_object('id', r->>'id'))->>'status' = 'ok', 'tirar do plano');
  perform ok(not exists (select 1 from pj_itens where atividade_id = (r->>'id')::uuid)
             and (select not arquivada from atividades where id = (r->>'id')::uuid), 'não tira do quadro');
end $$;

-- ------------------------------------------------------------
-- 4. Salvar o cronograma; o calendário; o cartão e o item juntos
-- ------------------------------------------------------------
do $$
declare r jsonb; v_pl uuid := plano('EQUIO'); n integer;
  v_f uuid := item('Protótipo'); v_a uuid := item('Desenho da placa'); v_b uuid := item('Montagem'); v_m uuid := item('Protótipo pronto');
begin
  raise notice 'Salvar o cronograma';
  perform eu(11);
  n := avisos(47, 'atividade_prazo');
  r := pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(
         jsonb_build_object('id', v_a, 'inicio', '2027-01-05', 'duracao', 5, 'prazo', '2027-01-11'),
         jsonb_build_object('id', v_b, 'inicio', '2027-01-12', 'duracao', 3, 'prazo', '2027-01-14'),
         jsonb_build_object('id', v_m, 'inicio', '2027-01-15', 'prazo', '2027-01-15', 'folga_total', 0, 'critica', true))));
  perform ok(r->>'status' = 'ok' and (r->>'n')::integer = 3, 'três itens numa chamada');
  perform ok((select prazo from atividades where id = v_b) = '2027-01-14', 'o prazo do cartão acompanha o fim');
  perform ok(avisos(47, 'atividade_prazo') = n + 1, 'o responsável recebe um aviso só pelas duas mudanças');
  perform ok((select corpo from notificacoes where registro = 47 and tipo = 'atividade_prazo' order by id desc limit 1)
             = '2 atividades suas têm novo prazo.', 'com a conta');
  perform ok((select count(*) from atividade_log where atividade_id = v_a and tipo = 'prazo') = 1, 'o histórico do cartão registra o prazo');
  perform ok((select critica and calculado_em is not null from pj_itens where atividade_id = v_m), 'o caminho crítico fica gravado');
  r := pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(
         jsonb_build_object('id', v_a, 'prazo', '2027-02-01'), jsonb_build_object('id', v_b, 'progresso', 120))));
  perform ok(r->>'campo' = 'progresso' and (select prazo from atividades where id = v_a) = '2027-01-11', 'tudo ou nada: um item errado e nada muda');
  perform ok(pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('id', v_f, 'pai_id', v_a))))->>'detalhe' = 'ciclo',
             'a fase não vai para baixo da própria tarefa');
  perform ok(pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('id', v_m, 'duracao', 2))))->>'campo' = 'duracao',
             'marco não tem duração');
  perform ok(pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('id', v_m, 'restricao', 'fnlt'))))->>'campo' = 'restricao_data',
             'restrição de data pede a data');
  perform ok(pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('id', gen_random_uuid()))))->>'status' = 'nao_encontrado',
             'item de fora do plano');
  perform ok(pj_itens_salvar(jsonb_build_object('plano_id', v_pl))->>'campo' = 'itens', 'sem a lista, não');
  perform eu(23);
  perform ok(pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('id', v_a, 'progresso', 10))))->>'status' = 'sem_permissao',
             'quem só lê não salva');

  raise notice 'O calendário';
  perform eu(11);
  -- de segunda 4/1 a terça 12/1 de 2027: sete dias úteis
  perform ok(pj_n_dias_uteis(v_pl, '2027-01-04', '2027-01-12') = 7, 'sete dias úteis');
  insert into calendario_itens (titulo, tipo, data_inicio, registro) values ('Feriado de teste', 'feriado', '2027-01-06', null);
  perform ok(pj_n_dias_uteis(v_pl, '2027-01-04', '2027-01-12') = 6, 'o feriado da equipe sai');
  insert into calendario_itens (titulo, tipo, data_inicio, registro) values ('Folga de alguém', 'feriado', '2027-01-07', 11);
  perform ok(pj_n_dias_uteis(v_pl, '2027-01-04', '2027-01-12') = 6, 'o feriado pessoal não conta');
  perform pj_plano_salvar(jsonb_build_object('id', v_pl, 'excecoes', '[{"data":"2027-01-09","util":true,"nome":"Mutirão"}]'::jsonb));
  perform ok(pj_n_dias_uteis(v_pl, '2027-01-04', '2027-01-12') = 7, 'o sábado de exceção entra');
  perform pj_plano_salvar(jsonb_build_object('id', v_pl, 'usar_feriados', false));
  perform ok(pj_n_dias_uteis(v_pl, '2027-01-04', '2027-01-12') = 8, 'sem os feriados, o dia 6 volta');
  perform pj_plano_salvar(jsonb_build_object('id', v_pl, 'usar_feriados', true));

  raise notice 'O portal muda o cartão, o cronograma acompanha';
  perform ok(atividade_editar(jsonb_build_object('id', v_a, 'prazo', '2027-01-13'))->>'status' = 'ok', 'o prazo muda no portal');
  -- de 5/1 a 13/1: 5, 7, 8, 9 (o sábado), 11, 12, 13; o 6 é feriado
  perform ok((select duracao from pj_itens where atividade_id = v_a) = 7, 'a duração se refaz pelo calendário do plano');
  r := atividade_editar(jsonb_build_object('id', v_m, 'prazo', '2027-01-20'));
  perform ok(r->>'status' = 'ok' and (select inicio = '2027-01-20' and duracao = 0 from pj_itens where atividade_id = v_m), 'o marco anda inteiro');
  r := atividade_editar(jsonb_build_object('id', v_b, 'prazo', '2027-01-08'));
  perform ok(r->>'status' = 'ok' and (select inicio = '2027-01-08' and duracao = 1 from pj_itens where atividade_id = v_b), 'prazo antes do início: um dia, no prazo');
  perform pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(
            jsonb_build_object('id', v_b, 'inicio', '2027-01-14', 'duracao', 3, 'prazo', '2027-01-18'))));

  raise notice 'Status e progresso';
  r := atividade_editar(jsonb_build_object('id', v_a, 'status', 'fazendo'));
  perform ok(r->>'status' = 'ok' and (select inicio_real from pj_itens where atividade_id = v_a) = pj_hoje(), 'começar marca o início real');
  perform pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('id', v_a, 'progresso', 40))));
  perform ok((select progresso from pj_progresso_hist where atividade_id = v_a and data = pj_hoje()) = 40, 'o progresso entra no histórico do dia');
  r := atividade_editar(jsonb_build_object('id', v_a, 'status', 'concluida'));
  perform ok(r->>'status' = 'ok' and (select progresso = 100 and fim_real = pj_hoje() from pj_itens where atividade_id = v_a), 'concluir põe 100 % e o fim real');
  r := atividade_editar(jsonb_build_object('id', v_a, 'status', 'fazendo'));
  perform ok(r->>'status' = 'ok' and (select progresso = 40 and fim_real is null from pj_itens where atividade_id = v_a), 'reabrir devolve os 40 % e tira o fim real');
  perform pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('id', v_b, 'progresso', 10))));
  perform ok((select status from atividades where id = v_b) = 'fazendo', 'progresso numa tarefa a fazer: fazendo');
  perform pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('id', v_b, 'progresso', 100))));
  perform ok((select status from atividades where id = v_b) = 'concluida', '100 %: concluída');
  perform pj_itens_salvar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('id', v_b, 'progresso', 60))));
  perform ok((select a.status = 'fazendo' and i.progresso = 60 from atividades a join pj_itens i on i.atividade_id = a.id where a.id = v_b),
             'menos de 100 numa concluída: reabre');
end $$;

-- ------------------------------------------------------------
-- 5. Dependências
-- ------------------------------------------------------------
do $$
declare r jsonb; v_r uuid;
  v_f uuid := item('Protótipo'); v_a uuid := item('Desenho da placa'); v_b uuid := item('Montagem'); v_m uuid := item('Protótipo pronto');
begin
  raise notice 'Dependências';
  perform eu(11);
  r := pj_relacao_salvar(jsonb_build_object('de_id', v_a, 'para_id', v_b, 'tipo', 'fs', 'defasagem', 2));
  perform ok(r->>'status' = 'ok', 'A termina, B começa, com dois dias de defasagem');
  v_r := (r->>'id')::uuid;
  perform ok(pj_relacao_salvar(jsonb_build_object('de_id', v_b, 'para_id', v_a))->>'status' = 'duplicado', 'o par não se repete, nem invertido');
  perform ok(pj_relacao_salvar(jsonb_build_object('de_id', v_b, 'para_id', v_m))->>'status' = 'ok', 'B antes do marco');
  perform ok(pj_relacao_salvar(jsonb_build_object('de_id', v_m, 'para_id', v_a))->>'status' = 'ciclo', 'sem ciclo');
  perform ok(pj_relacao_salvar(jsonb_build_object('de_id', v_m, 'para_id', v_a, 'tipo', 'relaciona'))->>'status' = 'ok',
             'relacionar não agenda: pode');
  perform ok(pj_relacao_salvar(jsonb_build_object('de_id', v_f, 'para_id', v_a))->>'campo' = 'hierarquia', 'a fase não depende da própria tarefa');
  perform ok(pj_relacao_salvar(jsonb_build_object('de_id', v_a, 'para_id', v_a))->>'campo' = 'ids', 'nem de si mesma');
  perform ok(pj_relacao_salvar(jsonb_build_object('de_id', v_a, 'para_id', v_m, 'tipo', 'xx'))->>'campo' = 'tipo', 'tipo inválido');
  perform ok(pj_relacao_salvar(jsonb_build_object('de_id', v_a, 'para_id', v_m, 'defasagem', 5000))->>'campo' = 'defasagem', 'defasagem até 2000 dias');
  r := pj_relacao_salvar(jsonb_build_object('id', v_r, 'tipo', 'ss', 'defasagem', -1));
  perform ok(r->>'status' = 'ok' and (select tipo = 'ss' and defasagem = -1 from pj_relacoes where id = v_r), 'editar: início-início com antecipação');
  perform ok(pj_itens_salvar(jsonb_build_object('plano_id', plano('EQUIO'), 'itens', jsonb_build_array(jsonb_build_object('id', v_m, 'pai_id', v_b))))->>'detalhe' = 'dependencia',
             'na EAP, um item não vai para baixo de quem ele depende');
  perform eu(23);
  perform ok(pj_relacao_excluir(jsonb_build_object('id', v_r))->>'status' = 'sem_permissao', 'quem só lê não exclui');
end $$;

-- ------------------------------------------------------------
-- 6. Linhas de base
-- ------------------------------------------------------------
do $$
declare r jsonb; v_pl uuid := plano('EQUIO');
begin
  raise notice 'Linhas de base';
  perform eu(11);
  r := pj_linha_base_salvar(jsonb_build_object('plano_id', v_pl, 'numero', 0));
  perform ok(r->>'status' = 'ok' and (r->>'n')::integer = 4, 'a linha de base fotografa os quatro itens');
  perform ok((select fim from pj_linha_base_itens where linha_base_id = (r->>'id')::uuid and codigo = (select codigo from atividades where id = item('Montagem')))
             = '2027-01-18', 'com o fim de cada um');
  perform ok(pj_linha_base_salvar(jsonb_build_object('plano_id', v_pl, 'numero', 11))->>'campo' = 'numero', 'de 0 a 10');
  perform ok((pj_linha_base_salvar(jsonb_build_object('plano_id', v_pl, 'numero', 0, 'nome', 'Aprovada'))->>'id')::uuid = (r->>'id')::uuid,
             'salvar o mesmo número substitui');
  perform ok((select nome from pj_linhas_base where id = (r->>'id')::uuid) = 'Aprovada' and (select count(*) from pj_linhas_base where plano_id = v_pl) = 1,
             'a mesma linha, com o nome novo');
  r := pj_linha_base_salvar(jsonb_build_object('plano_id', v_pl, 'numero', 1));
  perform ok(r->>'status' = 'ok' and pj_linha_base_excluir(jsonb_build_object('id', r->>'id'))->>'status' = 'ok', 'outra, e excluir');
  perform eu(47);
  perform ok(pj_linha_base_salvar(jsonb_build_object('plano_id', v_pl, 'numero', 2))->>'status' = 'sem_permissao', 'quem não gere não salva');
end $$;

-- ------------------------------------------------------------
-- 7. Pessoas: alocação, engajamento (FTE), capacidade e taxa
-- ------------------------------------------------------------
do $$
declare r jsonb; n integer; v_pl uuid := plano('EQUIO'); v_a uuid := item('Desenho da placa');
begin
  raise notice 'Alocação';
  perform eu(11);
  n := avisos(60, 'atividade_atribuida');
  perform ok(pj_alocacoes_salvar(jsonb_build_object('id', v_a, 'alocacoes', '[{"registro":60,"unidades":0.5},{"registro":47}]'::jsonb))->>'status' = 'ok',
             'aloca duas pessoas');
  perform ok((select pessoas from atividades where id = v_a) @> '{60}', 'quem é alocado entra no cartão');
  perform ok(avisos(60, 'atividade_atribuida') = n + 1, 'e é avisado pelo portal');
  perform ok((select unidades from pj_alocacoes where atividade_id = v_a and registro = 47) = 1, 'sem unidades, 1 FTE');
  r := pj_alocacoes_salvar(jsonb_build_object('id', v_a, 'alocacoes', '[{"registro":60,"unidades":0.5}]'::jsonb));
  perform ok(r->>'status' = 'ok' and (select count(*) from pj_alocacoes where atividade_id = v_a) = 1, 'a lista é a lista inteira');
  perform ok(pj_alocacoes_salvar(jsonb_build_object('id', v_a, 'alocacoes', '[{"registro":44}]'::jsonb))->>'campo' = 'alocacoes', 'desligado não é alocado');
  perform ok(pj_alocacoes_salvar(jsonb_build_object('id', v_a, 'alocacoes', '[{"registro":60,"unidades":0}]'::jsonb))->>'campo' = 'alocacoes',
             'unidades acima de zero');

  raise notice 'Engajamento (FTE)';
  r := pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 60, 'inicio', '2027-01-04', 'fim', '2027-03-31', 'fte', 0.5, 'papel', 'Firmware'));
  perform ok(r->>'status' = 'ok' and avisos(60, 'atividade_alocacao') = 0, 'proposto, ainda sem aviso');
  perform ok(pj_engajamento_salvar(jsonb_build_object('id', r->>'id', 'estado', 'confirmado'))->>'status' = 'ok'
             and avisos(60, 'atividade_alocacao') = 1, 'confirmado, a pessoa é avisada');
  perform ok((select corpo from notificacoes where registro = 60 and tipo = 'atividade_alocacao') = 'Você está alocado com 0,50 FTE de 04/01/2027 a 31/03/2027.',
             'com o FTE e as datas');
  perform ok(pj_engajamento_salvar(jsonb_build_object('id', r->>'id', 'papel', 'Firmware e testes'))->>'status' = 'ok'
             and avisos(60, 'atividade_alocacao') = 1, 'editar sem mudar o estado não avisa de novo');
  perform ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 60, 'inicio', '2027-01-04', 'fim', '2027-01-01', 'fte', 1))->>'campo' = 'datas',
             'o fim não vem antes do início');
  perform ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 60, 'inicio', '2027-01-04', 'fim', '2027-02-01', 'fte', 3))->>'campo' = 'fte',
             'até 2 FTE');
  perform ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 45, 'inicio', '2027-01-04', 'fim', '2027-02-01', 'fte', 1))->>'campo' = 'registro',
             'egresso não é engajado');
  perform eu(60);
  perform ok(pj_engajamento_salvar(jsonb_build_object('plano_id', v_pl, 'registro', 60, 'inicio', '2027-01-04', 'fim', '2027-02-01', 'fte', 1))->>'status' = 'sem_permissao',
             'engajar é de quem gere');

  raise notice 'Capacidade e taxa';
  perform ok(pj_capacidade_salvar('{"horas_semana":30,"desde":"2027-01-01"}')->>'status' = 'ok', 'cada um diz a sua capacidade');
  perform ok(pj_capacidade_de(60, '2027-02-01') = 30 and pj_capacidade_de(60, '2026-06-01') = 20, 'a partir da data; antes, a padrão');
  perform ok(pj_capacidade_salvar('{"registro":47,"horas_semana":10}')->>'status' = 'sem_permissao', 'não a dos outros');
  perform ok(pj_capacidade_salvar('{"horas_semana":100}')->>'campo' = 'horas_semana', 'até 80 horas');
  perform ok(pj_taxa_salvar('{"registro":60,"valor_hora":50}')->>'status' = 'sem_permissao', 'taxa é da gestão');
  perform eu(4);
  perform ok(pj_capacidade_salvar('{"registro":47,"horas_semana":10}')->>'status' = 'ok', 'a gestão define a de qualquer um');
  perform ok(pj_taxa_salvar('{"registro":60,"valor_hora":50,"desde":"2026-01-01"}')->>'status' = 'ok', 'a gestão define a taxa');
  perform ok(pj_config_salvar('{"taxa_padrao":40}')->>'status' = 'ok', 'e a taxa padrão');

  raise notice 'Configuração';
  r := pj_config_ler();
  perform ok(r->>'status' = 'ok' and (r->>'taxa_padrao')::numeric = 40 and (r->>'ve_custos')::boolean and (r->>'pode_editar')::boolean
             and (r->>'atualizado_por')::integer = 4, 'admin lê tudo, edita, e fica como quem mudou por último');
  perform ok(pj_config_salvar('{"horas_fte":0}')->>'campo' = 'horas_fte' and pj_config_salvar('{"horas_fte":"81"}')->>'campo' = 'horas_fte',
             'a semana de 1 FTE: acima de zero, até 80 h');
  perform ok(pj_config_salvar('{"horas_dia":null}')->>'campo' = 'horas_dia' and pj_config_salvar('{"horas_dia":"8h"}')->>'campo' = 'horas_dia',
             'o dia de 1 FTE não fica vazio nem leva texto');
  perform ok(pj_config_salvar('{"horas_fte":6}')->>'campo' = 'horas_fte' and pj_config_salvar('{"horas_fte":6,"horas_dia":7}')->>'campo' = 'horas_dia',
             'o dia não passa da semana, e volta o campo que veio');
  perform ok(pj_config_salvar('{"capacidade_padrao_h":true}')->>'campo' = 'capacidade_padrao_h'
             and pj_config_salvar('{"taxa_padrao":-1}')->>'campo' = 'taxa_padrao'
             and pj_config_salvar('{"taxa_padrao":"100000000"}')->>'campo' = 'taxa_padrao', 'números de verdade, nos limites');
  perform ok(pj_config_salvar('{"moeda":"real"}')->>'campo' = 'moeda' and pj_config_salvar('{"moeda":null}')->>'campo' = 'moeda',
             'a moeda é o código de três letras');
  perform ok(pj_config_salvar('{"url_base":"javascript:alert(1)"}')->>'campo' = 'url_base'
             and pj_config_salvar('{"url_base":"https://projects.neurodynamics.dev/?x=1"}')->>'campo' = 'url_base'
             and pj_config_salvar('{"url_base":"https://"}')->>'campo' = 'url_base', 'o endereço é http(s), sem consulta');
  perform ok(pj_config_salvar('[]')->>'status' = 'invalido', 'um objeto');
  r := pj_config_salvar('{"horas_fte":"37,5","capacidade_padrao_h":"","moeda":" usd ","url_base":"http://localhost:5173/","taxa_padrao":""}');
  perform ok(r->>'campo' = 'capacidade_padrao_h', 'a capacidade padrão não fica vazia, e nada é salvo');
  perform ok((select horas_fte = 40 and moeda = 'BRL' and taxa_padrao = 40 from pj_config), 'tudo ou nada');
  r := pj_config_salvar('{"horas_fte":"37,5","moeda":" usd ","url_base":"http://localhost:5173/","taxa_padrao":""}');
  perform ok(r->>'status' = 'ok' and (select horas_fte = 37.5 and moeda = 'USD' and url_base = 'http://localhost:5173' and taxa_padrao is null
                                        and capacidade_padrao_h = 20 and horas_dia = 8 from pj_config),
             'vírgula, maiúsculas, a barra do fim, a taxa tirada; o que não veio fica');
  r := pj_config_salvar('{"horas_fte":40,"moeda":"BRL","url_base":"https://projects.neurodynamics.dev","taxa_padrao":40}');
  perform ok(r->>'status' = 'ok' and (select horas_fte = 40 and moeda = 'BRL' and taxa_padrao = 40 from pj_config), 'de volta');
  perform eu(17);
  r := pj_config_ler();
  perform ok((r->>'taxa_padrao')::numeric = 40 and (r->>'ve_custos')::boolean and not (r->>'pode_editar')::boolean,
             'quem é do pessoal vê a taxa padrão, mas não edita');
  perform ok(pj_config_salvar('{"horas_fte":40}')->>'status' = 'sem_permissao', 'e não salva');
  perform eu(11);
  r := pj_config_ler();
  perform ok(r->>'status' = 'ok' and r->>'taxa_padrao' is null and not (r->>'ve_custos')::boolean and not (r->>'pode_editar')::boolean
             and (r->>'horas_fte')::numeric = 40, 'o membro lê a configuração, sem a taxa padrão');
  perform ok(pj_config_salvar('{"taxa_padrao":1}')->>'status' = 'sem_permissao', 'a configuração é de admin e do PMO');
  perform eu(44);
  perform ok(pj_config_ler()->>'status' = 'sem_permissao', 'conta bloqueada não lê a configuração');
end $$;

do $$
declare r jsonb; v_pl uuid := plano('EQUIO'); v_i date; v_f date;
begin
  raise notice 'Sprints';
  perform eu(11);
  r := pj_config_ler();
  perform ok((r->>'sprint_semanas')::integer = 2 and r->>'sprint_inicio' = '2026-01-05', 'a cadência da equipe: duas semanas, desde 05/01/2026');
  perform ok(pj_sprint_de(null, '2026-01-05') = 1 and pj_sprint_de(null, '2026-01-18') = 1 and pj_sprint_de(null, '2026-01-19') = 2,
             'a sprint 1 começa no dia da equipe e dura duas semanas corridas');
  perform ok(pj_sprint_de(null, '2026-12-04') = 24 and pj_sprint_de(null, '2026-01-04') = 0 and pj_sprint_de(null, null) is null,
             'a sprint de uma data; antes da 1, a 0');
  select inicio, fim into v_i, v_f from pj_sprint_datas(null, 24);
  perform ok(v_i = '2026-11-23' and v_f = '2026-12-06', 'o primeiro e o último dia da sprint 24');
  perform ok(pj_config_salvar('{"sprint_semanas":3}')->>'status' = 'sem_permissao', 'a cadência da equipe é da configuração');

  perform eu(4);
  perform ok(pj_config_salvar('{"sprint_semanas":0}')->>'campo' = 'sprint_semanas' and pj_config_salvar('{"sprint_semanas":"2,5"}')->>'campo' = 'sprint_semanas'
             and pj_config_salvar('{"sprint_semanas":9}')->>'campo' = 'sprint_semanas' and pj_config_salvar('{"sprint_semanas":null}')->>'campo' = 'sprint_semanas',
             'a sprint dura de 1 a 8 semanas inteiras');
  perform ok(pj_config_salvar('{"sprint_inicio":"05/01/2026"}')->>'campo' = 'sprint_inicio' and pj_config_salvar('{"sprint_inicio":null}')->>'campo' = 'sprint_inicio'
             and pj_config_salvar('{"sprint_inicio":"2026-02-30"}')->>'campo' = 'sprint_inicio' and pj_config_salvar('{"sprint_inicio":"1999-12-27"}')->>'campo' = 'sprint_inicio',
             'o começo da sprint 1 é uma data de verdade, AAAA-MM-DD');
  r := pj_config_salvar('{"sprint_semanas":"3","sprint_inicio":"2026-11-30"}');
  perform ok(r->>'status' = 'ok' and pj_sprint_de(null, '2026-12-04') = 1 and pj_sprint_de(null, '2026-12-21') = 2
             and pj_sprint_de(v_pl, '2026-12-21') = 2, 'a equipe muda a cadência, e os planos acompanham');

  perform eu(11);
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_pl, 'sprint_semanas', 9))->>'campo' = 'sprint_semanas'
             and pj_plano_salvar(jsonb_build_object('id', v_pl, 'sprint_inicio', 'ontem'))->>'campo' = 'sprint_inicio'
             and pj_plano_salvar(jsonb_build_object('id', v_pl, 'sprint_inicio', '1990-01-01'))->>'campo' = 'sprint_inicio',
             'o plano confere a cadência própria');
  r := pj_plano_salvar(jsonb_build_object('id', v_pl, 'sprint_semanas', 1, 'sprint_inicio', '2026-12-07'));
  perform ok(r->>'status' = 'ok' and pj_sprint_de(v_pl, '2026-12-14') = 2 and pj_sprint_de(null, '2026-12-14') = 1,
             'um plano pode ter a sua cadência');
  r := pj_plano_dados(v_pl);
  perform ok((r->'plano'->>'sprint_semanas')::integer = 1 and r->'plano'->>'sprint_inicio' = '2026-12-07'
             and (r->'config'->>'sprint_semanas')::integer = 3 and r->'config'->>'sprint_inicio' = '2026-11-30',
             'o plano traz a cadência dele e a da equipe');
  r := pj_plano_salvar(jsonb_build_object('id', v_pl, 'sprint_semanas', '', 'sprint_inicio', null));
  perform ok(r->>'status' = 'ok' and (select sprint_semanas is null and sprint_inicio is null from pj_planos where id = v_pl)
             and pj_sprint_de(v_pl, '2026-12-14') = 1, 'vazia, volta a valer a da equipe');

  perform eu(4);
  r := pj_config_salvar('{"sprint_semanas":2,"sprint_inicio":"2026-01-05"}');
  perform ok(r->>'status' = 'ok' and pj_sprint_de(null, '2026-12-04') = 24, 'de volta às duas semanas');
end $$;

-- ------------------------------------------------------------
-- 8. Horas
-- ------------------------------------------------------------
do $$
declare r jsonb; v_h uuid; v_pl uuid := plano('EQUIO'); v_a uuid := item('Desenho da placa');
begin
  raise notice 'Horas';
  perform eu(60);   -- engajado no EQUIO
  perform ok(not (select lanca_horas from pj_planos where id = v_pl), 'o plano nasce sem horas: o acompanhamento é por sprint');
  r := pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'atividade_id', v_a, 'horas', 4));
  perform ok(r->>'status' = 'sem_horas' and r->>'detalhe' like 'Este plano não lança horas%', 'sem horas no plano, não se lança');
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_pl, 'lanca_horas', true))->>'status' = 'sem_permissao', 'só quem gere liga as horas');
  perform eu(11);
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_pl, 'lanca_horas', 'sim'))->>'campo' = 'lanca_horas', 'ligar é true ou false');
  r := pj_plano_salvar(jsonb_build_object('id', v_pl, 'lanca_horas', true));
  perform ok(r->>'status' = 'ok' and (select lanca_horas from pj_planos where id = v_pl), 'quem gere o plano liga as horas');
  perform eu(60);
  r := pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'atividade_id', v_a, 'horas', 4, 'descricao', 'Esquemático'));
  perform ok(r->>'status' = 'ok' and (select estado = 'enviado' and data = pj_hoje() from pj_horas where id = (r->>'id')::uuid),
             'quem está engajado lança horas (hoje, enviadas)');
  v_h := (r->>'id')::uuid;
  perform ok(pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'horas', 21))->>'detalhe' = 'dia', 'mais de 24 horas no dia, não');
  perform ok(pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'horas', 1, 'data', pj_hoje() + 1))->>'campo' = 'data', 'nem no futuro');
  perform ok(pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'horas', 1, 'categoria', 'lazer'))->>'campo' = 'categoria', 'categoria inválida');
  perform ok(pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'horas', 1, 'registro', 47))->>'status' = 'sem_permissao', 'não lança pelos outros');
  perform ok(pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'horas', 1, 'atividade_id', item('Protótipo pronto')))->>'status' = 'ok',
             'numa tarefa do plano');
  perform ok(pj_horas_decidir(jsonb_build_object('ids', jsonb_build_array(v_h), 'estado', 'aprovado'))->>'status' = 'sem_permissao',
             'ninguém aprova as próprias horas');
  perform ok((pj_plano_dados(v_pl)->>'horas_pendentes')::integer = 2, 'quem lançou vê as próprias esperando');
  perform eu(11);
  r := pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'horas', 1, 'descricao', 'Reunião'));
  perform ok(r->>'status' = 'ok' and (pj_plano_dados(v_pl)->>'horas_pendentes')::integer = 2, 'quem gere conta só as dos outros, que pode aprovar');
  perform pj_horas_excluir(jsonb_build_object('id', r->>'id'));
  perform eu(23);
  perform ok(pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'horas', 2))->>'status' = 'sem_permissao', 'quem não está no plano não lança');
  perform eu(11);
  perform ok(pj_horas_decidir(jsonb_build_object('ids', jsonb_build_array(v_h), 'estado', 'recusado'))->>'campo' = 'motivo', 'recusar pede o motivo');
  perform ok(pj_horas_decidir(jsonb_build_object('ids', jsonb_build_array(v_h), 'estado', 'recusado', 'motivo', 'Faltou a tarefa certa'))->>'status' = 'ok'
             and avisos(60, 'atividade_horas') = 1, 'recusado, quem lançou é avisado');
  perform eu(60);
  r := pj_horas_salvar(jsonb_build_object('id', v_h, 'horas', 3));
  perform ok(r->>'status' = 'ok' and (select estado = 'enviado' and motivo is null from pj_horas where id = v_h), 'corrigido, volta para a aprovação');
  perform eu(11);
  r := pj_horas_decidir(jsonb_build_object('ids', jsonb_build_array(v_h), 'estado', 'aprovado'));
  perform ok(r->>'status' = 'ok' and (select decidido_por from pj_horas where id = v_h) = 11, 'a gestão do plano aprova');
  perform eu(60);
  perform ok(pj_horas_salvar(jsonb_build_object('id', v_h, 'horas', 5))->>'campo' = 'estado', 'aprovado, só a gestão muda');
  perform ok(pj_horas_excluir(jsonb_build_object('id', v_h))->>'status' = 'sem_permissao', 'nem exclui');
  -- desligar as horas: o que foi lançado fica e ainda se corrige; lançamento novo, não
  perform eu(11);
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_pl, 'lanca_horas', false))->>'status' = 'ok', 'quem gere desliga as horas');
  perform ok(pj_horas_salvar(jsonb_build_object('plano_id', v_pl, 'horas', 1))->>'status' = 'sem_horas'
             and pj_horas_salvar(jsonb_build_object('id', v_h, 'descricao', 'Esquemático revisado'))->>'status' = 'ok',
             'desligadas: o lançado se corrige, o novo não entra');
  perform ok(pj_plano_salvar(jsonb_build_object('id', v_pl, 'lanca_horas', true))->>'status' = 'ok', 'e liga de novo');
end $$;

-- ------------------------------------------------------------
-- 9. Riscos e relatório de status
-- ------------------------------------------------------------
do $$
declare r jsonb; n integer; v_num integer; v_pl uuid := plano('EQUIO');
begin
  raise notice 'Riscos';
  perform eu(11);
  r := pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'titulo', 'Atraso do fornecedor da placa', 'probabilidade', 4, 'impacto', 4,
         'estrategia', 'mitigar', 'responsavel', 47, 'atividades', jsonb_build_array(item('Montagem'), gen_random_uuid()),
         'mencionados', jsonb_build_array(60, 47)));
  perform ok(r->>'status' = 'ok' and r->>'codigo' ~ '^RSK-[0-9]+$', 'o risco ganha o código RSK');
  perform ok((select atividades from pj_riscos where id = (r->>'id')::uuid) = array[item('Montagem')], 'só as tarefas do plano ficam ligadas');
  perform ok(avisos(47, 'atividade_risco') = 1, 'o responsável é avisado');
  perform ok((select count(*) from notificacoes where registro = 47 and tipo = 'atividade_mencao' and titulo like 'RSK-%') = 0,
             'e não de novo como mencionado');
  perform ok((select count(*) from notificacoes where registro = 60 and tipo = 'atividade_mencao' and titulo like 'RSK-%') = 1, 'quem foi mencionado é avisado');
  v_num := (select numero from pj_riscos where id = (r->>'id')::uuid);
  perform ok(pj_risco_salvar(jsonb_build_object('id', r->>'id', 'tipo', 'problema', 'status', 'ocorreu'))->>'codigo' = 'PRB-' || v_num,
             'virou problema: o número fica, o prefixo muda');
  perform ok(avisos(47, 'atividade_risco') = 1, 'o mesmo responsável não é avisado de novo');
  perform ok(pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'titulo', 'X', 'probabilidade', 9))->>'status' = 'invalido', 'probabilidade de 1 a 5');
  perform ok(pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'tipo', 'decisao', 'titulo', 'Usar a placa B'))->>'codigo' ~ '^DEC-', 'decisões também');
  perform eu(23);
  perform ok(pj_risco_salvar(jsonb_build_object('plano_id', v_pl, 'titulo', 'X'))->>'status' = 'sem_permissao', 'quem só lê não registra');
  perform ok(pj_risco_excluir(jsonb_build_object('id', r->>'id'))->>'status' = 'sem_permissao', 'nem exclui');

  raise notice 'Relatório de status';
  perform eu(11);
  n := avisos(60, 'atividade_status');
  r := pj_status_salvar(jsonb_build_object('plano_id', v_pl, 'saude', 'em_risco', 'resumo', 'A placa atrasou.', 'avisar_equipe', true));
  perform ok(r->>'status' = 'ok', 'o supervisor publica o relatório');
  perform ok((select saude = 'em_risco' and saude_texto = 'A placa atrasou.' from pj_planos where id = v_pl), 'o mais recente dá a saúde do plano');
  perform ok((select indicadores ? 'tarefas' and indicadores ? 'evm' and not indicadores ? 'status' from pj_status where id = (r->>'id')::uuid),
             'com a fotografia dos indicadores');
  perform ok(avisos(60, 'atividade_status') = n + 1, 'quem está engajado é avisado');
  r := pj_status_salvar(jsonb_build_object('plano_id', v_pl, 'saude', 'no_prazo', 'resumo', 'Antigo', 'data', '2026-01-01'));
  perform ok(r->>'status' = 'ok' and (select saude from pj_planos where id = v_pl) = 'em_risco', 'um relatório de data anterior não muda a saúde');
  perform ok(pj_status_salvar(jsonb_build_object('plano_id', v_pl, 'saude', 'no_prazo'))->>'campo' = 'resumo', 'o resumo é obrigatório');
  perform eu(23);
  perform ok(pj_status_salvar(jsonb_build_object('plano_id', v_pl, 'saude', 'no_prazo', 'resumo', 'X'))->>'status' = 'sem_permissao',
             'relatório é de quem gere');
end $$;

-- ------------------------------------------------------------
-- 10. Quadros
-- ------------------------------------------------------------
do $$
declare r jsonb; v_q uuid; v_c uuid; v_g uuid; v_pl uuid := plano('EQUIO');
  v_f uuid := item('Protótipo'); v_a uuid := item('Desenho da placa'); v_b uuid := item('Montagem'); v_m uuid := item('Protótipo pronto');
  v_s integer; v_qs uuid; v_x uuid; v_y uuid; v_d date;
begin
  raise notice 'Quadros';
  perform eu(11);
  v_q := (select id from pj_quadros where plano_id = v_pl and tipo = 'status');
  perform ok(pj_quadro_salvar(jsonb_build_object('id', v_q, 'config', '{"wip":{"revisao":1},"wip_estrito":true}'::jsonb))->>'status' = 'ok', 'limite na revisão');
  r := pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', v_a, 'para', 'revisao', 'ordem', 5));
  perform ok(r->>'status' = 'ok' and (select status = 'revisao' and ordem = 5 from atividades where id = v_a), 'arrastar para revisão muda o status e a ordem do cartão');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', v_b, 'para', 'revisao'))->>'status' = 'limite',
             'a coluna cheia recusa (limite estrito)');
  perform pj_quadro_salvar(jsonb_build_object('id', v_q, 'config', '{"wip":{"revisao":1}}'::jsonb));
  r := pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', v_b, 'para', 'revisao'));
  perform ok(r->>'status' = 'ok' and (r->>'acima_do_limite')::boolean, 'sem o estrito, passa e avisa');
  perform pj_quadro_salvar(jsonb_build_object('id', v_q, 'config', '{"wip":{"revisao":1},"wip_estrito":true}'::jsonb));
  r := pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', v_b, 'para', 'revisao', 'ordem', 9));
  perform ok(r->>'status' = 'ok' and not (r ? 'acima_do_limite'), 'reordenar na coluna cheia passa: o limite é para quem entra');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', v_b, 'para', 'xx'))->>'campo' = 'para', 'coluna que não existe');
  r := pj_quadro_salvar(jsonb_build_object('plano_id', v_pl, 'nome', 'Por pessoa', 'tipo', 'responsavel'));
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', r->>'id', 'atividade_id', v_m, 'para', '61'))->>'status' = 'ok', 'no quadro por pessoa, arrastar');
  perform ok((select responsavel from atividades where id = v_m) = 61, 'troca o responsável');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', r->>'id', 'atividade_id', v_m, 'para', '44'))->>'campo' = 'para', 'para quem está desligado, não');
  r := pj_quadro_salvar(jsonb_build_object('plano_id', v_pl, 'nome', 'Entregas', 'tipo', 'manual',
         'colunas', '[{"nome":"Ideias"},{"nome":"Entregue","conclui":true,"cor":"verde"}]'::jsonb));
  perform ok(r->>'status' = 'ok' and (select count(*) from pj_quadro_colunas where quadro_id = (r->>'id')::uuid) = 2, 'quadro manual com duas colunas');
  v_c := (select id from pj_quadro_colunas where quadro_id = (r->>'id')::uuid and conclui);
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', r->>'id', 'atividade_id', v_b, 'para', v_c))->>'status' = 'ok', 'soltar na coluna que conclui');
  perform ok((select status from atividades where id = v_b) = 'concluida', 'conclui o cartão');
  perform ok(pj_quadro_salvar(jsonb_build_object('id', r->>'id', 'colunas', jsonb_build_array(jsonb_build_object('id', v_c, 'nome', 'Feito', 'conclui', true))))->>'status' = 'ok',
             'trocar as colunas');
  perform ok((select count(*) from pj_quadro_colunas where quadro_id = (r->>'id')::uuid) = 1
             and (select count(*) from pj_quadro_cartoes where quadro_id = (r->>'id')::uuid) = 1, 'a lista de colunas é a lista inteira; o cartão fica');
  perform ok(pj_quadro_salvar(jsonb_build_object('plano_id', v_pl, 'nome', 'X', 'tipo', 'manual', 'colunas', '[{"nome":"A","cor":"Verde!"}]'::jsonb))->>'status' = 'invalido',
             'cor inválida');
  r := pj_quadro_salvar(jsonb_build_object('plano_id', v_pl, 'nome', 'Fases', 'tipo', 'fase'));
  v_g := (pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'Validação', 'tipo', 'fase'))->>'id')::uuid;
  perform ok(pj_relacao_salvar(jsonb_build_object('de_id', v_g, 'para_id', v_m))->>'status' = 'ok', 'o marco depende da fase de validação');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', r->>'id', 'atividade_id', v_m, 'para', v_g))->>'detalhe' = 'dependencia',
             'no quadro por fase, o marco não entra na fase de que depende');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', r->>'id', 'atividade_id', v_m, 'para', v_f))->>'status' = 'ok', 'na outra fase, entra');
  perform ok((select pai_id from pj_itens where atividade_id = v_m) = v_f, 'põe o item na fase');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', r->>'id', 'atividade_id', v_m, 'para', v_a))->>'campo' = 'para', 'só fase é coluna');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', r->>'id', 'atividade_id', v_m, 'para', ''))->>'status' = 'ok', 'e fora de fase também');
  perform ok((select pai_id from pj_itens where atividade_id = v_m) is null, 'o item sai da fase');

  -- por sprint: a coluna é o número da sprint, da atual em diante
  v_s := pj_sprint_de(v_pl, pj_hoje());
  v_d := (select inicio from pj_sprint_datas(v_pl, v_s + 50));
  perform ok(pj_sprint_do_cartao(v_pl, v_d, v_d + 4, false) = (v_s + 50)::text, 'o cartão fica na sprint em que a tarefa começa');
  perform ok(pj_sprint_do_cartao(v_pl, pj_hoje() - 60, pj_hoje() - 50, false) = v_s::text
             and pj_sprint_do_cartao(v_pl, null, null, false) = v_s::text, 'a atrasada e a sem data ficam na sprint atual');
  perform ok(pj_sprint_do_cartao(v_pl, pj_hoje() - 60, pj_hoje() - 50, true) = 'feitas'
             and pj_sprint_do_cartao(v_pl, pj_hoje() - 60, pj_hoje(), true) = v_s::text,
             'a concluída antes da sprint atual sai das colunas; a concluída nesta fica');
  r := pj_quadro_salvar(jsonb_build_object('plano_id', v_pl, 'nome', 'Sprints', 'tipo', 'sprint', 'config', '{"wip":{"sprint":1},"wip_estrito":true}'::jsonb));
  perform ok(r->>'status' = 'ok' and (select tipo from pj_quadros where id = (r->>'id')::uuid) = 'sprint', 'quadro por sprint');
  v_qs := (r->>'id')::uuid;
  v_x := (pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'Calibração', 'inicio', v_d, 'duracao', 3, 'prazo', v_d + 2))->>'id')::uuid;
  v_y := (pj_item_criar(jsonb_build_object('plano_id', v_pl, 'titulo', 'Ensaio', 'inicio', v_d + 14, 'duracao', 3, 'prazo', v_d + 16,
                                     'responsavel', 47))->>'id')::uuid;
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_y, 'para', (v_s + 50)::text))->>'status' = 'limite',
             'uma sprint por cartão, estrito: a sprint cheia recusa');
  r := pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_y, 'para', (v_s + 52)::text, 'ordem', 7));
  perform ok(r->>'status' = 'ok' and (select ordem = 7 from atividades where id = v_y), 'numa sprint com vaga, passa e guarda a ordem');
  perform ok((select restricao from pj_itens where atividade_id = v_y) = 'asap', 'a data, quem grava é o cronograma do app');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_x, 'para', (v_s + 50)::text, 'ordem', 2))->>'status' = 'ok',
             'o cartão não conta contra a própria sprint');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_y, 'para', (v_s - 1)::text))->>'campo' = 'para'
             and pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_y, 'para', 'feitas'))->>'campo' = 'para'
             and pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_y, 'para', '12345'))->>'campo' = 'para',
             'nem para uma sprint que passou, nem para as feitas');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_b, 'para', (v_s + 1)::text))->>'detalhe' = 'A tarefa já está concluída.',
             'a tarefa concluída não se replaneja');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_f, 'para', (v_s + 1)::text))->>'campo' = 'atividade_id',
             'nem a fase, que segue as tarefas dela');
  perform ok(atividade_editar(jsonb_build_object('id', v_x, 'status', 'fazendo'))->>'status' = 'ok', 'a tarefa começa');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_x, 'para', (v_s + 1)::text))->>'detalhe' = 'A tarefa já começou.'
             and pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_x, 'para', v_s::text))->>'status' = 'ok',
             'a que começou fica na sprint atual (e se reordena nela, mesmo cheia)');
  perform eu(47);   -- responsável da tarefa, sem editar o plano
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_qs, 'atividade_id', v_y, 'para', (v_s + 53)::text))->>'status' = 'sem_permissao',
             'replanejar na sprint é de quem edita o plano');
  perform eu(11);
  perform ok(pj_item_remover(jsonb_build_object('id', v_x))->>'status' = 'ok' and pj_item_remover(jsonb_build_object('id', v_y))->>'status' = 'ok'
             and pj_quadro_excluir(jsonb_build_object('id', v_qs))->>'status' = 'ok', 'limpa o quadro por sprint');
  perform eu(23);
  perform ok(pj_quadro_salvar(jsonb_build_object('plano_id', v_pl, 'nome', 'X'))->>'status' = 'sem_permissao', 'quem só lê não cria quadro');
  perform ok(pj_quadro_mover(jsonb_build_object('quadro_id', v_q, 'atividade_id', v_a, 'para', 'fazendo'))->>'status' = 'sem_permissao', 'nem arrasta');
end $$;

-- ------------------------------------------------------------
-- 11. Importar
-- ------------------------------------------------------------
do $$
declare r jsonb; n integer; m integer; v_pl uuid := plano('EQUIO');
begin
  raise notice 'Importar';
  perform eu(11);
  n := (select count(*) from pj_itens where plano_id = v_pl);
  m := avisos(47, 'atividade_atribuida');
  r := pj_importar(jsonb_build_object('plano_id', v_pl,
    'itens', jsonb_build_array(
      jsonb_build_object('chave', '1', 'titulo', 'Testes', 'tipo', 'fase'),
      jsonb_build_object('chave', '2', 'pai', '1', 'titulo', 'Bancada', 'inicio', '2027-02-01', 'prazo', '2027-02-05', 'duracao', 5,
                         'responsavel', 47, 'progresso', 50, 'estimativa_h', 24),
      jsonb_build_object('chave', '3', 'pai', '1', 'titulo', 'Campo', 'inicio', '2027-02-08', 'prazo', '2027-02-12', 'duracao', 5,
                         'responsavel', 47, 'pessoas', jsonb_build_array(60, 47), 'restricao', 'snet', 'restricao_data', '2027-02-08'),
      jsonb_build_object('chave', '4', 'titulo', 'Liberação', 'tipo', 'marco', 'prazo', '2027-02-15')),
    'relacoes', jsonb_build_array(jsonb_build_object('de', '2', 'para', '3'),
                                  jsonb_build_object('de', '3', 'para', '4', 'tipo', 'fs', 'defasagem', 1)),
    'alocacoes', jsonb_build_array(jsonb_build_object('item', '2', 'registro', 47, 'unidades', 1),
                                   jsonb_build_object('item', '3', 'registro', 61, 'unidades', 0.5))));
  perform ok(r->>'status' = 'ok' and (r->>'itens')::integer = 4 and (r->>'relacoes')::integer = 2 and (r->>'alocacoes')::integer = 2,
             'importa 4 itens, 2 dependências e 2 alocações');
  perform ok((select count(*) from pj_itens where plano_id = v_pl) = n + 4, 'os itens entram no plano');
  perform ok((select pai_id from pj_itens where atividade_id = (r->'ids'->>'2')::uuid) = (r->'ids'->>'1')::uuid, 'com a EAP do arquivo');
  perform ok((select status from atividades where id = (r->'ids'->>'2')::uuid) = 'fazendo'
             and (select progresso from pj_itens where atividade_id = (r->'ids'->>'2')::uuid) = 50, 'quem tem progresso já está fazendo');
  perform ok((select restricao = 'snet' and restricao_data = '2027-02-08' from pj_itens where atividade_id = (r->'ids'->>'3')::uuid), 'com a restrição');
  perform ok(avisos(47, 'atividade_atribuida') = m + 1, 'um aviso só para quem é responsável por duas');
  perform ok((select pessoas from atividades where id = (r->'ids'->>'3')::uuid) @> '{60,61}'
             and not (select pessoas from atividades where id = (r->'ids'->>'3')::uuid) @> '{47}', 'quem é alocado entra no cartão; o responsável não se repete');
  r := pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(
    jsonb_build_object('chave', 'r', 'titulo', 'Revisão do laudo', 'status', 'revisao', 'progresso', 80),
    jsonb_build_object('chave', 's', 'titulo', 'Coleta', 'status', 'backlog', 'progresso', 30))));
  perform ok((select status from atividades where id = (r->'ids'->>'r')::uuid) = 'revisao'
             and (select status from atividades where id = (r->'ids'->>'s')::uuid) = 'fazendo',
             'o status do arquivo vale quando combina com o progresso');
  n := (select count(*) from atividades);
  r := pj_importar(jsonb_build_object('plano_id', v_pl,
    'itens', jsonb_build_array(jsonb_build_object('chave', 'a', 'titulo', 'A'), jsonb_build_object('chave', 'b', 'titulo', 'B')),
    'relacoes', jsonb_build_array(jsonb_build_object('de', 'a', 'para', 'b'), jsonb_build_object('de', 'b', 'para', 'a', 'tipo', 'ss'))));
  perform ok(r->>'status' = 'ciclo' and (select count(*) from atividades) = n, 'um ciclo, e nada é criado');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('chave', 'a', 'titulo', 'A', 'pai', 'zz'))))->>'campo' = 'pai',
             'o pai vem antes do filho');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('chave', 'a', 'titulo', ''))))->>'campo' = 'titulo',
             'título vazio, não');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(
               jsonb_build_object('chave', 'a', 'titulo', 'A'), jsonb_build_object('chave', 'a', 'titulo', 'B'))))->>'campo' = 'chave', 'chave repetida');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('chave', 'a', 'titulo', 'A')),
               'relacoes', jsonb_build_array(jsonb_build_object('de', 'a', 'para', 'nada'))))->>'campo' = 'relacao', 'dependência com chave que não existe');
  perform ok((select count(*) from atividades) = n, 'e nada ficou de nenhuma das tentativas');
  perform eu(23);
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', jsonb_build_array(jsonb_build_object('chave', 'a', 'titulo', 'A'))))->>'status' = 'sem_permissao',
             'quem só lê não importa');
end $$;

-- o resto do plano, no JSON do Projects: o RAID, os quadros, os engajamentos e a linha de base
do $$
declare r jsonb; n integer; m integer; e integer; v_pl uuid := plano('TRB-5'); v_lb uuid; v_q uuid;
  um jsonb := jsonb_build_array(jsonb_build_object('chave', 'u', 'titulo', 'Uma tarefa'));
begin
  raise notice 'Importar o resto do plano';
  perform eu(61);   -- edita o TRB-5, não gere
  n := (select count(*) from atividades);
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um,
               'engajamentos', jsonb_build_array(jsonb_build_object('registro', 61, 'inicio', '2027-03-01', 'fim', '2027-03-31', 'fte', 1))))
             @> '{"status":"sem_permissao","campo":"engajamentos"}', 'engajamentos, só quem gere');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um, 'linha_base', jsonb_build_object('itens', '[]'::jsonb)))
             @> '{"status":"sem_permissao","campo":"linha_base"}', 'a linha de base também');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um, 'riscos', '{}'::jsonb))->>'campo' = 'riscos', 'o RAID é uma lista');
  perform ok((select count(*) from atividades) = n, 'e nada foi criado');

  m := avisos(47, 'atividade_atribuida');
  r := pj_importar(jsonb_build_object('plano_id', v_pl,
    'itens', jsonb_build_array(
      jsonb_build_object('chave', 'f', 'titulo', 'Coleta', 'tipo', 'fase'),
      jsonb_build_object('chave', 'a', 'pai', 'f', 'titulo', 'Entrevistas', 'responsavel', 47),
      jsonb_build_object('chave', 'b', 'pai', 'f', 'titulo', 'Questionário')),
    'riscos', jsonb_build_array(
      jsonb_build_object('tipo', 'risco', 'titulo', 'Baixa adesão às entrevistas', 'probabilidade', 3, 'impacto', 4, 'estrategia', 'mitigar',
                         'responsavel', 47, 'revisar_em', '2027-03-15', 'atividades', jsonb_build_array('b', 'a', 'b', 'zz')),
      jsonb_build_object('tipo', 'decisao', 'titulo', 'Usar formulário online', 'status', 'fechado', 'responsavel', 99999)),
    'quadros', jsonb_build_array(
      jsonb_build_object('nome', 'Quadro', 'tipo', 'status', 'config', '{"wip":{"fazendo":2}}'::jsonb),
      jsonb_build_object('nome', 'Por fase', 'tipo', 'fase', 'config', '{"wip":{"f":3,"":1,"zz":9},"raias":"responsavel"}'::jsonb),
      jsonb_build_object('nome', 'Por pessoa', 'tipo', 'responsavel', 'config', '{"wip":{"47":2,"99999":1}}'::jsonb),
      jsonb_build_object('nome', 'Entregas', 'tipo', 'manual',
        'colunas', '[{"nome":"A fazer"},{"nome":"Feito","conclui":true,"cor":"verde","wip":4}]'::jsonb,
        'cartoes', '[{"item":"a","coluna":1,"ordem":2},{"item":"b","coluna":0},{"item":"zz","coluna":0},{"item":"a","coluna":5}]'::jsonb))));
  perform ok(r @> '{"status":"ok","itens":3,"riscos":2,"quadros":4,"engajamentos":0}' and r->'linha_base' = 'null',
             'importa 3 itens, 2 registros do RAID e 4 quadros');
  perform ok((select atividades from pj_riscos where plano_id = v_pl and titulo = 'Baixa adesão às entrevistas')
             = array[(r->'ids'->>'b')::uuid, (r->'ids'->>'a')::uuid], 'o risco aponta as tarefas novas, na ordem do arquivo');
  perform ok((select responsavel = 47 and criado_por = 61 and probabilidade = 3 and estrategia = 'mitigar' and revisar_em = '2027-03-15'
                from pj_riscos where plano_id = v_pl and titulo = 'Baixa adesão às entrevistas'), 'com o responsável e o resto do registro');
  perform ok((select codigo like 'DEC-%' and status = 'fechado' and responsavel is null
                from pj_riscos where plano_id = v_pl and titulo = 'Usar formulário online'), 'a decisão, sem a pessoa que não existe');
  perform ok((select config from pj_quadros where plano_id = v_pl and nome = 'Quadro') = '{"wip":{"fazendo":2}}',
             'o quadro que nasceu com o plano recebe a configuração do arquivo');
  perform ok((select config from pj_quadros where plano_id = v_pl and nome = 'Por fase')
             = jsonb_build_object('wip', jsonb_build_object(r->'ids'->>'f', 3, '', 1), 'raias', 'responsavel'),
             'por fase, os limites seguem a fase nova');
  perform ok((select config from pj_quadros where plano_id = v_pl and nome = 'Por pessoa') = '{"wip":{"47":2}}', 'por pessoa, só quem existe');
  v_q := (select id from pj_quadros where plano_id = v_pl and nome = 'Entregas');
  perform ok((select array_agg(nome || ':' || ordem || ':' || conclui || ':' || coalesce(cor, '-') || ':' || coalesce(wip::text, '-') order by ordem)
                from pj_quadro_colunas where quadro_id = v_q) = '{A fazer:1:false:-:-,Feito:2:true:verde:4}', 'o quadro manual com as colunas');
  perform ok((select array_agg(c.nome || ':' || a.titulo order by a.titulo) from pj_quadro_cartoes k
                join pj_quadro_colunas c on c.id = k.coluna_id join atividades a on a.id = k.atividade_id where k.quadro_id = v_q)
             = '{Feito:Entrevistas,A fazer:Questionário}', 'e os cartões nas colunas da mesma posição');
  perform ok(avisos(47, 'atividade_atribuida') = m + 1
             and (select corpo from notificacoes where registro = 47 order by id desc limit 1) = 'Com você: uma atividade e um registro do RAID.',
             'um aviso só, com a tarefa e o risco');
  e := (select count(*) from pj_quadros where plano_id = v_pl);
  r := pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um, 'quadros', jsonb_build_array(
         jsonb_build_object('nome', 'quadro', 'tipo', 'status', 'config', '{"wip":{"fazendo":9}}'::jsonb),
         jsonb_build_object('nome', 'Entregas', 'tipo', 'manual', 'colunas', '[{"nome":"X"}]'::jsonb))));
  perform ok(r->>'quadros' = '0' and (select count(*) from pj_quadros where plano_id = v_pl) = e
             and (select config from pj_quadros where plano_id = v_pl and nome = 'Quadro') = '{"wip":{"fazendo":2}}',
             'o quadro que o plano já tem, configurado, fica como está');

  perform eu(47);   -- gere o TRB-5
  m := avisos(61, 'atividade_alocacao');
  e := avisos(17, 'atividade_alocacao');
  r := pj_importar(jsonb_build_object('plano_id', v_pl,
    'itens', jsonb_build_array(
      jsonb_build_object('chave', 'x', 'titulo', 'Análise', 'inicio', '2027-03-01', 'prazo', '2027-03-05', 'duracao', 5),
      jsonb_build_object('chave', 'y', 'titulo', 'Relatório entregue', 'tipo', 'marco', 'prazo', '2027-03-08')),
    'engajamentos', jsonb_build_array(
      jsonb_build_object('registro', 61, 'inicio', '2027-03-01', 'fim', '2027-03-31', 'fte', 0.5, 'papel', 'Analista', 'estado', 'confirmado'),
      jsonb_build_object('registro', 17, 'inicio', '2027-03-01', 'fim', '2027-03-31', 'fte', 0.25)),
    'linha_base', jsonb_build_object('numero', 2, 'nome', 'Aprovada pelo comitê', 'itens', jsonb_build_array(
      jsonb_build_object('item', 'x', 'codigo', 'OLD-1', 'titulo', 'Análise', 'tipo', 'tarefa', 'inicio', '2027-02-22', 'fim', '2027-02-26',
                         'duracao', 5, 'trabalho_h', 40, 'progresso', 0),
      jsonb_build_object('item', 'y', 'codigo', 'OLD-2', 'titulo', 'Relatório entregue', 'tipo', 'marco', 'inicio', '2027-03-01', 'fim', '2027-03-01'),
      jsonb_build_object('item', 'saiu', 'pai', 'x', 'codigo', 'OLD-9', 'titulo', 'Tarefa que saiu', 'tipo', 'tarefa', 'fim', '2027-02-20')))));
  perform ok(r @> '{"status":"ok","itens":2,"engajamentos":2,"linha_base":2}', 'importa os engajamentos e a linha de base no número dela');
  perform ok((select array_agg(registro || ':' || fte || ':' || estado || ':' || coalesce(papel, '-') order by registro)
                from pj_engajamentos where plano_id = v_pl) = '{17:0.25:proposto:-,61:0.50:confirmado:Analista}', 'os engajamentos, com o estado');
  perform ok(avisos(61, 'atividade_alocacao') = m + 1
             and (select corpo from notificacoes where registro = 61 order by id desc limit 1) = 'Com você: um engajamento confirmado.'
             and avisos(17, 'atividade_alocacao') = e, 'avisa o engajamento confirmado; o proposto, não');
  v_lb := (select id from pj_linhas_base where plano_id = v_pl and numero = 2);
  perform ok((select nome from pj_linhas_base where id = v_lb) = 'Aprovada pelo comitê'
             and (select linha_base_ativa from pj_planos where id = v_pl) = 2, 'o plano não tinha linha de base: a importada vira a ativa');
  perform ok((select codigo = (select codigo from atividades where id = (r->'ids'->>'x')::uuid) and fim = '2027-02-26' and trabalho_h = 40
                from pj_linha_base_itens where linha_base_id = v_lb and atividade_id = (r->'ids'->>'x')::uuid),
             'o item da linha de base segue a tarefa nova, com as datas do arquivo');
  perform ok((select codigo = 'OLD-9' and pai_id = (r->'ids'->>'x')::uuid and not exists (select 1 from atividades a where a.id = b.atividade_id)
                from pj_linha_base_itens b where linha_base_id = v_lb and titulo = 'Tarefa que saiu'),
             'a tarefa que já tinha saído fica na linha de base, com um id só dela');
  r := pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um,
         'linha_base', jsonb_build_object('numero', 2, 'nome', 'Linha de base 2', 'itens', jsonb_build_array(jsonb_build_object('item', 'u', 'titulo', 'Uma tarefa')))));
  perform ok(r->>'linha_base' = '0' and (select nome from pj_linhas_base where plano_id = v_pl and numero = 0) = 'Linha de base 0'
             and (select linha_base_ativa from pj_planos where id = v_pl) = 2, 'número ocupado, vai para o primeiro livre; a ativa continua');
  for e in select g from generate_series(1, 10) g where g <> 2 loop
    perform pj_linha_base_salvar(jsonb_build_object('plano_id', v_pl, 'numero', e));
  end loop;

  n := (select count(*) from atividades);
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um, 'linha_base', jsonb_build_object('itens', jsonb_build_array(jsonb_build_object('item', 'u')))))
             @> '{"status":"invalido","campo":"linha_base","chave":"cheio"}', 'as onze linhas de base ocupadas');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um,
               'engajamentos', jsonb_build_array(jsonb_build_object('registro', 61, 'inicio', '2027-03-01', 'fim', '2027-03-31', 'fte', 3))))
             @> '{"status":"invalido","campo":"engajamento","chave":"1"}', 'engajamento com mais de 2 FTE');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um,
               'engajamentos', jsonb_build_array(jsonb_build_object('registro', 44, 'inicio', '2027-03-01', 'fim', '2027-03-31', 'fte', 1))))
             ->>'campo' = 'engajamento', 'engajamento de quem está desligado');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um,
               'riscos', jsonb_build_array(jsonb_build_object('titulo', 'A'), jsonb_build_object('titulo', 'B', 'impacto', 9))))
             @> '{"status":"invalido","campo":"risco","chave":"2"}', 'risco com impacto fora da escala');
  perform ok(pj_importar(jsonb_build_object('plano_id', v_pl, 'itens', um,
               'quadros', jsonb_build_array(jsonb_build_object('nome', 'Novo', 'tipo', 'manual', 'colunas', '[{"nome":"A","cor":"Verde!"}]'::jsonb))))
             @> '{"status":"invalido","campo":"quadro","chave":"1"}', 'quadro com cor inválida');
  perform ok((select count(*) from atividades) = n, 'e nada ficou de nenhuma das tentativas');
end $$;

-- ------------------------------------------------------------
-- 12. Leitura: o plano, a carteira, os indicadores, a curva S e a carga
-- ------------------------------------------------------------
do $$
declare r jsonb; v_pl uuid := plano('EQUIO');
begin
  raise notice 'Leitura';
  perform eu(11);
  r := pj_plano_dados(v_pl);
  perform ok(r->>'status' = 'ok' and jsonb_array_length(r->'itens') =
             (select count(*) from pj_itens i join atividades a on a.id = i.atividade_id where i.plano_id = v_pl and not a.arquivada),
             'o plano inteiro numa ida');
  perform ok(jsonb_array_length(r->'relacoes') >= 4 and jsonb_array_length(r->'quadros') = 4 and jsonb_array_length(r->'linha_base') = 4
             and jsonb_array_length(r->'engajamentos') = 1 and jsonb_array_length(r->'alocacoes') >= 3, 'com dependências, quadros, linha de base e pessoas');
  perform ok((r->'plano'->'eu'->>'gestor')::boolean and not (r->'plano'->'eu'->>'ve_custos')::boolean and r->'plano'->>'codigo' = 'EQUIO',
             'o que a pessoa pode');
  perform ok((select bool_and(x->>'custo' is null) from jsonb_array_elements(r->'itens') x) and r->'config'->>'taxa_padrao' is null,
             'sem custo para quem não vê custos');
  perform ok(jsonb_array_length(r->'feriados') >= 1 and jsonb_array_length(r->'excecoes') = 1, 'os feriados da equipe e as exceções do plano');
  perform eu(4);
  perform ok((select bool_or(x->>'custo' is not null) from jsonb_array_elements(pj_plano_dados(v_pl)->'itens') x), 'a gestão vê o custo');
  perform eu(45);
  perform ok(pj_plano_dados(v_pl)->>'status' = 'sem_permissao', 'conta bloqueada não lê');

  perform eu(23);
  r := pj_carteira();
  perform ok((select count(*) from jsonb_array_elements(r) x where x->>'codigo' = 'EQUIO' and x->>'plano_id' is not null
                                                              and (x->>'tarefas')::integer >= 4) = 1, 'a carteira traz o EQUIO com o plano');
  perform ok((select count(*) from jsonb_array_elements(r) x where x->>'codigo' = 'TRB-6' and x->>'plano_id' is null) = 1, 'e o TRB-6 sem plano');
  perform ok((select (x->>'lanca_horas')::boolean and (x->>'dias_sprint')::integer = 10 from jsonb_array_elements(r) x where x->>'codigo' = 'EQUIO')
             and (select not (x->>'lanca_horas')::boolean and x->>'dias_sprint' is null from jsonb_array_elements(r) x where x->>'codigo' = 'TRB-6'),
             'se o plano lança horas, e a sprint em dias úteis');
  perform ok((select (x->>'sprint_semanas')::integer = 2 and (x->>'sprint_inicio')::date = (select sprint_inicio from pj_config)
                from jsonb_array_elements(r) x where x->>'codigo' = 'EQUIO')
             and (select (x->>'sprint_semanas')::integer = 2 from jsonb_array_elements(r) x where x->>'codigo' = 'TRB-6'),
             'a cadência das sprints, a da equipe também para quem não tem plano');

  perform eu(11);
  r := pj_indicadores(v_pl);
  perform ok(r->>'status' = 'ok' and (r->>'tarefas')::integer >= 4 and r->'evm' ? 'spi' and not (r->'evm' ? 'bac'),
             'os indicadores, sem dinheiro para quem não vê custos');
  perform ok((r->>'linha_base')::integer = 0 and r->>'fim_linha_base' is not null and r ? 'desvio_fim', 'com a linha de base e o desvio');
  perform ok((select x->'desvio_fim' from jsonb_array_elements(pj_carteira()) x where x->>'codigo' = 'EQUIO') = r->'desvio_fim',
             'a carteira mostra o mesmo desvio, em dias úteis');
  perform ok((r->'evm'->>'ac_h')::numeric = 4, 'AC: as horas lançadas e não recusadas');
  perform ok((r->'sprint'->>'numero')::integer = pj_sprint_de(v_pl, pj_hoje()) and (r->'sprint'->>'semanas')::integer = 2
             and (r->'sprint'->>'fim')::date - (r->'sprint'->>'inicio')::date = 13,
             'a sprint da data de status, com as datas');
  perform ok((r->'sprint'->>'pendentes')::integer
             = (select count(*) from pj_itens i join atividades a on a.id = i.atividade_id
                 where i.plano_id = v_pl and not a.arquivada and i.tipo <> 'marco' and a.status <> 'concluida'
                   and a.prazo <= (r->'sprint'->>'fim')::date
                   and not exists (select 1 from pj_itens c where c.pai_id = i.atividade_id)),
             'o que falta entregar até o fim da sprint: as tarefas abertas que terminam nela ou antes');
  perform ok(jsonb_array_length(r->'sprint'->'entregas') between 1 and 6
             and (r->'sprint'->'entregas'->-1->>'numero')::integer = (r->'sprint'->>'numero')::integer
             and (r->'sprint'->'entregas'->-1->>'entregues')::integer = (r->'sprint'->>'entregues')::integer,
             'as entregas por sprint terminam na atual');
  perform eu(4);
  perform ok(pj_indicadores(v_pl)->'evm' ? 'bac', 'a gestão vê o dinheiro');
  perform ok(jsonb_array_length(pj_evm_serie(v_pl)->'serie') > 0, 'a curva S');

  raise notice 'A carga';
  insert into agenda_ausencias (registro, tipo, inicio, fim, dia_inteiro)
  values (47, 'ferias', '2027-01-18 03:00+00', '2027-01-23 03:00+00', true);
  perform eu(60);
  perform ok(exists (select 1 from pj_carga('2027-01-01', '2027-03-31', 'semana', array[60]) c where c.plano_id = v_pl and c.engajado_h > 0),
             'o engajado de quem está no plano');
  perform ok(exists (select 1 from pj_carga('2027-01-04', '2027-01-08', 'dia', array[60]) c where c.plano_id is null and c.capacidade_h = 6),
             'a capacidade do dia (30 h por semana)');
  perform ok((select sum(alocado_h) from pj_carga('2027-01-04', '2027-01-31', 'mes', array[60]) c where c.plano_id = v_pl) > 0, 'o alocado nas tarefas');
  perform ok((select bool_and((periodo - date '2026-01-05') % 14 = 0) and count(distinct periodo) = 6
                from pj_carga('2027-01-04', '2027-03-28', 'sprint', array[60])), 'por sprint: cada período é o primeiro dia de uma sprint');
  perform ok(abs((select sum(engajado_h + alocado_h + capacidade_h) from pj_carga('2027-01-04', '2027-03-28', 'sprint', array[60]))
               - (select sum(engajado_h + alocado_h + capacidade_h) from pj_carga('2027-01-04', '2027-03-28', 'semana', array[60]))) < 0.1,
             'e soma o mesmo que por semana');
  perform ok((select coalesce(sum(ausente_h), 0) from pj_carga('2027-01-18', '2027-01-22', 'dia', array[47])) = 0, 'as férias dos outros não aparecem');
  perform eu(47);
  perform ok((select sum(ausente_h) from pj_carga('2027-01-18', '2027-01-22', 'dia', array[47])) = 10, 'as suas, sim');
  perform eu(4);
  perform ok((select sum(ausente_h) from pj_carga('2027-01-18', '2027-01-22', 'dia', array[47])) = 10, 'e a gestão vê');
end $$;

-- ------------------------------------------------------------
-- 13. A RLS, como a API lê
-- ------------------------------------------------------------
select eu(60);
set role authenticated;
do $$
begin
  raise notice 'RLS (como 60)';
  perform ok((select count(*) from pj_taxas) = 0, 'o membro não lê taxas');
  perform ok(recusa('select taxa_padrao from pj_config') is not null and recusa('select * from pj_config') is not null,
             'nem a taxa padrão');
  perform ok((select horas_fte from pj_config) = 40 and (select atualizado_por from pj_config) = 4, 'o resto da configuração, sim');
  perform ok((select count(*) from pj_horas) = (select count(*) from pj_horas where registro = 60) and (select count(*) from pj_horas) > 0,
             'lê as próprias horas');
  perform ok((select count(*) from pj_itens) > 0 and (select count(*) from pj_planos) = 2, 'lê os planos e os itens que vê');
end $$;
reset role;
select eu(11);
set role authenticated;
do $$
begin
  raise notice 'RLS (como 11)';
  perform ok((select count(*) from pj_horas where registro = 60) > 0, 'quem edita o plano lê as horas da equipe');
  perform ok(recusa('insert into pj_riscos (plano_id, titulo) values (plano(''EQUIO''), ''X'')') is not null, 'e não escreve direto');
end $$;
reset role;
select eu(45);
set role authenticated;
do $$
begin
  raise notice 'RLS (conta bloqueada)';
  perform ok((select count(*) from pj_planos) = 0 and (select count(*) from pj_itens) = 0, 'conta bloqueada não lê nada');
end $$;
reset role;
set role anon;
do $$ begin
  perform ok(recusa('select count(*) from pj_planos') is not null, 'anon não lê');
end $$;
reset role;
select eu(4);
set role authenticated;
do $$ begin
  perform ok((select count(*) from pj_taxas) = 1, 'a gestão lê as taxas');
end $$;
reset role;

-- ------------------------------------------------------------
-- 14. O bi, como o Superset lê
-- ------------------------------------------------------------
set role bi_leitor;
do $$
declare v text; n bigint;
begin
  raise notice 'bi (como bi_leitor)';
  for v in select table_name from information_schema.views where table_schema = 'bi' order by 1 loop
    execute format('select count(*) from bi.%I', v) into n;
    raise notice '  bi.%: % linhas', v, n;
  end loop;
  perform ok((select count(*) from bi.planos where codigo = 'EQUIO' and tarefas >= 4) = 1, 'os planos com o resumo');
  perform ok((select eap from bi.itens where titulo = 'Bancada') ~ '^[0-9]+\.[0-9]+$', 'os itens com o número da EAP');
  perform ok((select fim_linha_base from bi.itens where titulo = 'Montagem') = '2027-01-18', 'e a linha de base');
  perform ok((select count(*) from bi.carga_semanal where registro = 60 and plano_codigo = 'EQUIO') > 0, 'a carga semanal');
  perform ok((select count(*) from bi.evm_semanal where plano_codigo = 'EQUIO') > 0, 'a curva S');
  perform ok((select custo from bi.custos_mensais where horas > 0 limit 1) is not null, 'o custo só agregado');
  perform ok((select count(*) from bi.calendario where feriado = 'Feriado de teste') = 1, 'o calendário com os feriados');
  perform ok((select count(*) from bi.sprints where atual) = 1 and (select rotulo = 'S24' and inicio = '2026-11-23' and fim = '2026-12-06' from bi.sprints where numero = 24),
             'as sprints da equipe, com a atual');
  perform ok((select sprint_semanas = 2 and lanca_horas and sprint_atual > 0 from bi.planos where codigo = 'EQUIO')
             and (select not lanca_horas from bi.planos where codigo = 'TRB-5'), 'os planos com a cadência e se lançam horas');
  perform ok((select count(*) from bi.itens where sprint is not null) > 0 and (select bool_and(sprint is not distinct from pj_sprint_de(plano_id, fim)) from bi.itens), 'os itens com a sprint');
  perform ok((select count(*) from bi.carga_sprint where registro = 60 and plano_codigo = 'EQUIO') > 0, 'a carga por sprint');
  perform ok((select bool_and(sprint = pj_sprint_de(null, data)) from bi.calendario), 'e o calendário com a sprint de cada dia');
  perform ok(recusa('select * from public.pj_taxas') is not null, 'as tabelas, não');
end $$;
reset role;

-- ------------------------------------------------------------
-- 15. Tirar do plano, e aplicar de novo
-- ------------------------------------------------------------
do $$
declare v_t uuid := item('Testes'); v_b uuid := item('Bancada'); v_c uuid := item('Campo');
begin
  raise notice 'Tirar do plano';
  perform eu(11);
  perform ok(pj_item_remover(jsonb_build_object('id', v_t))->>'status' = 'ok', 'tirar a fase do plano');
  perform ok((select pai_id from pj_itens where atividade_id = v_b) is null, 'os filhos sobem');
  perform ok((select not arquivada from atividades where id = v_t), 'o cartão continua no quadro');
  perform ok(pj_item_remover(jsonb_build_object('id', v_c, 'arquivar', true))->>'status' = 'ok', 'tirar e arquivar');
  perform ok((select arquivada from atividades where id = v_c), 'com arquivar, o cartão vai para o arquivo');
  perform ok(not exists (select 1 from pj_relacoes where de_id = v_c or para_id = v_c)
             and not exists (select 1 from pj_alocacoes where atividade_id = v_c), 'as dependências e as alocações saem junto');
  perform ok((select count(*) from notificacoes where tipo like 'atividade\_%' and href like 'https://projects.neurodynamics.dev/#/%') > 0
             and (select count(*) from notificacoes where href like 'https://projects.neurodynamics.dev/#/%' and tipo not like 'atividade\_%') = 0,
             'os avisos do Projects levam ao Projects e caem na categoria Atividades');
end $$;

do $$ begin
  perform set_config('teste.antes', (select count(*) from pj_itens) || '/' || (select count(*) from pj_riscos) || '/' || (select count(*) from pj_quadros), false);
end $$;
\ir ../projects_1.0.0.sql
do $$ begin
  perform ok((select count(*) from pj_itens) > 0
             and current_setting('teste.antes') = (select count(*) from pj_itens) || '/' || (select count(*) from pj_riscos) || '/' || (select count(*) from pj_quadros),
             'aplicar de novo não apaga nada');
end $$;
\echo 'projects 1.0.0: tudo certo'
