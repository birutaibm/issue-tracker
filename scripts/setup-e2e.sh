#!/usr/bin/env bash
set -euo pipefail

DB_PATH="$HOME/issue-tracker/.data/database.sqlite"

# Garante o diretório do banco (clones/ambientes novos não o têm)
mkdir -p "$(dirname "$DB_PATH")"

# Recria o banco do zero para evitar conflitos de migrations já aplicadas
rm -f "$DB_PATH"

# Roda as migrations no banco limpo
npx knex migrate:latest --knexfile knexfile.e2e.cjs
