#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${project_root}"

node --test tests/supabase-bootstrap.test.mjs

command -v supabase >/dev/null || {
  echo "Supabase CLI is required for local migration and pgTAP validation." >&2
  exit 69
}
command -v docker >/dev/null || {
  echo "Docker is required to run the isolated local Supabase stack." >&2
  exit 69
}

supabase start
trap 'supabase stop >/dev/null 2>&1 || true' EXIT
supabase db reset
if ! supabase test db; then
  echo "Supabase pgTAP test failure diagnostics:" >&2
  supabase status >&2 || true
  docker ps --format '{{.Names}} {{.Status}}' >&2 || true
  docker logs supabase_db_fudad-pr23-qa-local 2>&1 | tail -n 200 >&2 || true
  docker logs supabase_db_fuad-pr23-qa-local 2>&1 | tail -n 200 >&2 || true
  exit 1
fi
