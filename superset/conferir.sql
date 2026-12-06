-- A conferência da conta do Superset. Rode conectado COMO a conta do
-- Superset (no SQL Lab ou no psql): toda linha deve dar "ok".
-- Ver superset/LEIAME.md.
select teste, case when passou then 'ok' else 'FALHOU' end as resultado
  from (values
    ('herda o bi_leitor',          pg_has_role(current_user, 'bi_leitor', 'member')),
    ('não é superusuário',         not (select rolsuper from pg_roles where rolname = current_user)),
    ('não cria papéis nem bancos', not (select rolcreaterole or rolcreatedb from pg_roles where rolname = current_user)),
    ('não contorna a RLS',         not (select rolbypassrls from pg_roles where rolname = current_user)),
    ('sessão só de leitura',       current_setting('default_transaction_read_only') = 'on'),
    ('com limite de tempo',        current_setting('statement_timeout') not in ('0', '')),
    ('vê o esquema bi',            has_schema_privilege('bi', 'usage')),
    ('lê as visões do bi',         has_table_privilege('bi.planos', 'select') and has_table_privilege('bi.carga_semanal', 'select')),
    ('não lê as taxas',            not has_table_privilege('public.pj_taxas', 'select')),
    ('não lê os planos crus',      not has_table_privilege('public.pj_planos', 'select')),
    ('não lê os perfis',           not has_table_privilege('public.perfis', 'select')),
    ('não escreve no bi',          not has_table_privilege('bi.planos', 'insert')),
    ('não cria no bi',             not has_schema_privilege('bi', 'create'))
  ) t(teste, passou);
