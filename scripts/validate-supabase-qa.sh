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

supabase start -x studio,edge-runtime,logflare,vector,imgproxy
trap 'supabase stop >/dev/null 2>&1 || true' EXIT
supabase db reset
supabase test db
