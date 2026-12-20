#!/usr/bin/env bash
set -euo pipefail

# Caminho do banco de dados usado pelo servidor
DB_PATH="$HOME/issue-tracker/.data/database.sqlite"
MIGRATIONS_DIR="dist/db/migrations"

# 1. Recria o banco do zero para evitar conflitos de migrations já aplicadas
rm -f "$DB_PATH"

# 2. Remove arquivos de tipo-fonte (.d.ts / .d.ts.map) das migrations compiladas,
#    que o knex tenta carregar como migrations válidas e falha.
rm -f "$MIGRATIONS_DIR"/*.d.ts "$MIGRATIONS_DIR"/*.d.ts.map

# 3. Remove migrações duplicadas (mesmo nome base, timestamps diferentes),
#    mantendo apenas a mais recente de cada grupo. Isso evita erros de
#    "table already exists" quando várias migrations criam a mesma tabela.
for base in $(ls "$MIGRATIONS_DIR"/*.js 2>/dev/null | xargs -n1 basename | sed 's/^[0-9]*_//' | sort -u); do
  files=$(ls "$MIGRATIONS_DIR"/*_"$base" 2>/dev/null | sort)
  count=$(echo "$files" | grep -c . || true)
  if [ "$count" -gt 1 ]; then
    echo "$files" | head -n -1 | xargs -r rm -f
  fi
done

# 4. Roda as migrations no banco limpo
npx knex migrate:latest --knexfile knexfile.e2e.cjs
