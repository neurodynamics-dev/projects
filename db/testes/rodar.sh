#!/usr/bin/env bash
# Roda o teste do banco do Projects num PostgreSQL 16 local.
#
# O Projects vive no banco do SOMA: o teste precisa do SOMA até a 2.23.0,
# com as pessoas e os papéis dos testes do portal. Quem monta essa base é
# o próprio portal (repositório membro), com o preparar-base.sh dele.
#
#   PGHOST/PGPORT/PGUSER apontam para o servidor
#     (ex.: PGHOST=/tmp/pg PGPORT=5544 PGUSER=postgres)
#   MEMBRO aponta para o clone do portal (padrão: ../membro, ao lado deste repositório)
#
# Uso, da raiz do repositório:
#   bash db/testes/rodar.sh          monta a base do SOMA (se faltar) e roda o teste
#   bash db/testes/rodar.sh --base   refaz a base do SOMA antes
set -euo pipefail
raiz="$(cd "$(dirname "$0")/../.." && pwd)"
membro="${MEMBRO:-$raiz/../membro}"
[ -f "$membro/db/testes/preparar-base.sh" ] || { echo "Não achei o portal em $membro (defina MEMBRO)."; exit 1; }

existe() { psql -X -Atc "select 1 from pg_database where datname = '$1'" postgres | grep -q 1; }

if [ "${1:-}" = --base ] || ! existe pj_soma; then
  echo "Montando a base do SOMA (tbase e pj_soma)…"
  (cd "$membro/db" && bash testes/preparar-base.sh >/dev/null \
     && bash testes/preparar-base.sh teste pj_soma 2.18.0_soma.sql 2.23.0_trabalhos.sql >/dev/null 2>&1)
fi

dropdb --if-exists pj_teste
createdb -T pj_soma pj_teste
cd "$raiz/db/testes"
psql -X -q -v ON_ERROR_STOP=1 -d pj_teste -f projects_1.0.0.sql 2>&1 \
  | grep -v -E 'NOTICE:  (policy|relation|function|schema|trigger|role|view|extension|sequence) .* (does not exist|already exists), skipping' \
  | sed -E 's/^psql:[^ ]+ NOTICE:  //'
