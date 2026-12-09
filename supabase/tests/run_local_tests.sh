#!/usr/bin/env bash
# Runs the migrations + security tests on a throw-away local PostgreSQL cluster.
# Requires PostgreSQL 14+ server binaries (initdb, pg_ctl, psql). No Docker or Supabase CLI needed.
# Usage:  supabase/tests/run_local_tests.sh
set -euo pipefail

if [ "$(id -u)" = "0" ]; then   # PostgreSQL refuses to run as root
  exec su postgres -s /bin/bash -c "PGBIN='${PGBIN:-}' TMPDIR='${TMPDIR:-/tmp}' '$0'"
fi

HERE="$(cd "$(dirname "$0")" && pwd)"
MIG="${MIG_DIR:-$HERE/../migrations}"
PGBIN="${PGBIN:-$(dirname "$(ls /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1)")}"
[ -x "$PGBIN/initdb" ] || { echo "PostgreSQL binaries not found. Set PGBIN."; exit 2; }

DIR="$(mktemp -d "${TMPDIR:-/tmp}/ec-pgtest.XXXXXX")"
PORT=54999
cleanup() {
  [ -f "$DIR/failed" ] && [ -f "$DIR/log" ] && { echo "--- server log ---"; tail -20 "$DIR/log"; }
  "$PGBIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"
}
trap cleanup EXIT

"$PGBIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k '' -c listen_addresses=127.0.0.1" -l "$DIR/log" -w start >/dev/null || { touch "$DIR/failed"; exit 1; }
PSQL=("$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -X -q)
"${PSQL[@]}" -d postgres -c "create database ec_test" >/dev/null

echo "== applying test stub =="
"${PSQL[@]}" -d ec_test -f "$HERE/00_stub_supabase_auth.sql" >/dev/null
for f in $(ls "$MIG"/*.sql | sort); do echo "== migration: $(basename "$f")"; "${PSQL[@]}" -d ec_test -f "$f" >/dev/null; done
echo "== running tests =="
"${PSQL[@]}" -d ec_test -P pager=off -t -A -f "$HERE/01_auth_roles_rls.sql"
