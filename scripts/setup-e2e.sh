#!/usr/bin/env bash
set -euo pipefail

DB_PATH="$HOME/issue-tracker/.data/database.sqlite"

# Recria o banco do zero para evitar conflitos de migrations já aplicadas
rm -f "$DB_PATH"

# Roda as migrations no banco limpo
npx knex migrate:latest --knexfile knexfile.e2e.cjs
