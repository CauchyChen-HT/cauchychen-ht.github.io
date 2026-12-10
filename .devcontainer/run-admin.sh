#!/usr/bin/env bash
set -u
while true; do
  node admin/server.mjs
  status=$?
  printf 'Management service exited (%d); restarting in five seconds.\n' "$status" >&2
  sleep 5
done
