#!/usr/bin/env bash
# Start the installation of compose.yaml with its own data, use it, save it, and restore it in a second one. Everything is removed at the end.
# Usage: scripts/check-hosting.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1 # Git Bash would change the paths of the containers

host_path() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
settings=$(host_path "$(mktemp)")
archive=$(mktemp)
printf 'SITE_ADDRESS=localhost\nTOKEN_SECRET=only-for-this-check\nSECRETS_KEY=another-one-for-this-check\nHTTP_PORT=18080\nMCP=true\n' > "$settings"
# Only these projects are created, and removed
first() { docker compose -p syncoop-check --env-file "$settings" "$@"; }
second() { docker compose -p syncoop-check-restored --env-file "$settings" "$@"; }
clean() { status=$?; [ $status -eq 0 ] || first logs --tail 60 || true; first down -v >/dev/null 2>&1 || true; second down -v >/dev/null 2>&1 || true; rm -f "$settings" "$archive"; exit $status; }
trap clean EXIT
token=''
api() { curl -sS --fail-with-body -X "$1" "http://127.0.0.1:18080/api$2" -H 'Content-Type: application/json' ${token:+-H "Authorization: Bearer $token"} ${3:+-d "$3"}; }
field() { node -e 'let t = ""; process.stdin.on("data", (d) => { t += d }).on("end", () => console.log(JSON.parse(t)[process.argv[1]] ?? ""))' "$1"; }
version() { sed -n "s/.*$1: '\([0-9-]*\)'.*/\1/p" server/config.js; }
login() { token=''; token=$(api POST /auth/login '{"username":"check","password":"check-password"}' | field accessToken); }

first up -d --build --wait --quiet-pull
# Check PID 1, including the entrypoint, in each running container.
for service in database server web; do
  first exec -T "$service" sh -ec '
    grep -Eq "^Uid:[[:space:]]+[1-9][0-9]*[[:space:]]+[1-9][0-9]*" /proc/1/status
    grep -Eq "^CapBnd:[[:space:]]+0+$" /proc/1/status
    grep -Eq "^NoNewPrivs:[[:space:]]+1$" /proc/1/status
  '
done
first exec -T web sh -ec 'test -w /data && test -w /config'
# Validate the alternative HTTPS configuration without binding public ports.
first exec -T -e SITE_ADDRESS=localhost -e ACME_EMAIL=admin@example.com web \
  caddy validate --config /etc/caddy/Caddyfile.https --adapter caddyfile
curl -sS --retry 20 --retry-delay 1 --retry-all-errors -o /dev/null http://127.0.0.1:18080/
curl -sS http://127.0.0.1:18080/condominium/abc | grep -q '<div id="app">'
echo "health: $(curl -sS http://127.0.0.1:18080/api/health)"

api POST /auth/register "{\"username\":\"check\",\"password\":\"check-password\",\"contact\":{\"firstname\":\"Check\",\"lastname\":\"Hosting\",\"email\":\"check@example.com\"},\"language\":\"fr\",\"terms\":\"$(version terms)\"}" > /dev/null
first exec -T server node scripts/admin.js check
login
api POST /accounting/number/defaults > /dev/null
sleep 3
address='{"street":"1 rue du Test","city":"Strasbourg","postalcode":"67000","country":"FR"}'
hoa=$(api POST /hoa "{\"name\":\"Check\",\"address\":$address,\"processing\":\"$(version processing)\"}" | field _id)
condo=$(api POST "/hoa/$hoa/condominium" "{\"condo\":{\"name\":\"Residence du Test\",\"region\":\"fr\",\"unit_surface\":\"meter\",\"unit_money\":\"euro\"},\"estatesets\":[{\"type\":\"building\",\"address\":$address}],\"nbestates\":2,\"exercise\":{\"fromdate\":\"$(date +%Y)-01-01\"}}" | field _id)
exercise=$(api GET "/condominium/$condo/accounting/exercise/current" | field _id)
document=$(api POST "/condominium/$condo/accounting/exercise/$exercise/cashbook" '{}' | field document)
size=$(curl -sS "http://127.0.0.1:18080/api/condominium/$condo/document/$document/download" -H "Authorization: Bearer $token" | wc -c)
echo "generated document: $size bytes"
[ "$size" -gt 5000 ]

# The recognition of the characters works in the container, whose files cannot be changed
first exec -T server node --input-type=module -e "
const { createCanvas } = await import('@napi-rs/canvas'); const { recognize } = await import('/app/services/invoice/ocr.js');
const canvas = createCanvas(900, 200), context = canvas.getContext('2d');
context.fillStyle = '#fff'; context.fillRect(0, 0, 900, 200); context.fillStyle = '#000'; context.font = '48px \"Liberation Sans\"'; context.fillText('Facture 2026', 60, 110);
const text = await recognize([canvas.toBuffer('image/png')]); if (!text.includes('Facture 2026')) throw new Error('Read: ' + text); process.exit(0);"
echo 'invoices: read'

# The assistants use the address of the website
curl -sS http://127.0.0.1:18080/.well-known/oauth-protected-resource/mcp | grep -q '"resource":"https://localhost/mcp"'
curl -sS http://127.0.0.1:18080/.well-known/oauth-authorization-server | grep -q '"issuer":"https://localhost"'
[ "$(curl -sS -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:18080/mcp)" = 401 ]
[ "$(curl -sS -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:18080/oauth/token)" = 400 ]
echo 'assistants: ready'
[ "$(curl -sS -o /dev/null -w '%{http_code}' -X PROPFIND http://127.0.0.1:18080/caldav/)" = 401 ]
curl -sSI -X OPTIONS http://127.0.0.1:18080/caldav/ | grep -qi 'dav: 1, calendar-access'
echo 'calendars: ready'

first exec -T server node scripts/backup.js /data/backups
backup=$(first exec -T server ls /data/backups | tr -d '\r' | sort | tail -1)
# The runner owns the private temporary file. Only the shell opens it, so the
# container's node user need not share the runner's UID or access its folders.
first exec -T server tar -C /data/backups -cf - "$backup" > "$archive"
first down > /dev/null 2>&1

# An empty installation: the backup is restored before its server starts
# Build before streaming the archive so restore uses the same revision even on a reused runner.
second build server web
second up -d --wait database > /dev/null 2>&1
second run --rm -T --no-deps server tar -C /data/backups --no-same-owner -xf - < "$archive"
second run --rm -T --no-deps server node scripts/restore.js "/data/backups/$backup"
second up -d --wait || { second logs --tail 40; exit 1; }
curl -sS --retry 20 --retry-delay 1 --retry-all-errors -o /dev/null http://127.0.0.1:18080/
login
name=$(api GET "/condominium/$condo/properties" | field name)
echo "restored condominium: $name"
[ "$(api GET "/condominium/$condo/properties" | field name)" = 'Residence du Test' ]
restored=$(curl -sS "http://127.0.0.1:18080/api/condominium/$condo/document/$document/download" -H "Authorization: Bearer $token" | wc -c)
[ "$restored" = "$size" ]
echo 'The installation, its backup and its restoration work.'
