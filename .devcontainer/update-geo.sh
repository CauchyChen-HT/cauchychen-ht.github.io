#!/usr/bin/env bash
set -eu
dir=$1
mkdir -p "$dir"
exec 9>"$dir/update.lock"
flock -n 9 || exit 0
if [ ! -r "$dir/node_modules/mmdb-lib/package.json" ]; then
  npm install --prefix "$dir" --no-save --ignore-scripts --no-audit --no-fund mmdb-lib@3.0.3
fi
month=$(date -u +%Y-%m)
if [ -s "$dir/city.mmdb" ] && [ "$(cat "$dir/month" 2>/dev/null || true)" = "$month" ]; then exit 0; fi
stage=$(mktemp -d "$dir/update.XXXXXXXX")
trap 'rm -f "$stage/city.gz" "$stage/city.mmdb"; rmdir "$stage"' EXIT
for edition in "$month" "$(date -u -d "$(date -u +%Y-%m-01) -1 month" +%Y-%m)"; do
  if ! curl -fsSL --connect-timeout 10 --max-time 120 "https://download.db-ip.com/free/dbip-city-lite-$edition.mmdb.gz" -o "$stage/city.gz"; then continue; fi
  gzip -dc "$stage/city.gz" > "$stage/city.mmdb"
  node -e 'const fs=require("node:fs");const {Reader}=require(process.argv[1]+"/node_modules/mmdb-lib");const r=new Reader(fs.readFileSync(process.argv[2]));if(!r.get("8.8.8.8")?.country?.iso_code)process.exit(1)' "$dir" "$stage/city.mmdb"
  mv "$stage/city.mmdb" "$dir/city.mmdb"
  printf '%s\n' "$edition" > "$dir/month"
  exit 0
done
exit 1
