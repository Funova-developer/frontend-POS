#!/usr/bin/env bash
# Builds and starts the website of one environment:  ./deploy.sh uat
# The running website is only replaced once the new one has built.
set -euo pipefail
cd "$(dirname "$0")"
env=${1:-}
[[ $env = uat || $env = prod ]] || { echo "usage: ./deploy.sh <uat|prod>"; exit 1; }
file=env/$env.env
[ -f "$file" ] || { echo "Make $file first:  mkdir -p env && cp env.example $file && nano $file"; exit 1; }
for k in API_URL PORT; do grep -q "^$k=." "$file" || { echo "$k is missing in $file"; exit 1; }; done
ENV_NAME=$env docker compose -f compose.yml --env-file "$file" up -d --build --wait
echo "== website $env is running"
ENV_NAME=$env docker compose -f compose.yml --env-file "$file" ps --format '{{.Name}}  {{.Status}}  {{.Ports}}'
