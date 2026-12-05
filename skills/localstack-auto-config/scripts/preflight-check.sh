#!/usr/bin/env bash
# Preflight seguro (sem exposição de credenciais ou tokens) para localstack-auto-config.
# Inspeciona: arquitetura, Docker/Compose, lstk (versão + config sanitizada),
# perfil AWS default + conflitos de env, proxy (maiúsculas/minúsculas + Docker + lstk),
# certificados TLS (existência, PEM, validade, variáveis quebradas) e instâncias LocalStack.
set -u

redact_url() {
  # Remove user:pass@ de URLs de qualquer esquema (http, https, socks5, etc.) antes de imprimir
  printf '%s' "$1" | sed -E 's#([a-zA-Z][a-zA-Z0-9+.-]*://)[^/@[:space:]]+@#\1***:***@#g'
}

validate_ca_file() {
  local label="$1"
  local path="$2"
  local expanded="${path/#\~/$HOME}"

  if [ -z "$expanded" ]; then
    return 0
  fi

  if [ ! -e "$expanded" ]; then
    echo "  - $label: ARQUIVO_INEXISTENTE ($path)"
    return 0
  fi
  if [ ! -r "$expanded" ]; then
    echo "  - $label: SEM_PERMISSAO_LEITURA ($path)"
    return 0
  fi
  if ! grep -q "BEGIN CERTIFICATE" "$expanded" 2>/dev/null; then
    echo "  - $label: PEM_INVALIDO ($path)"
    return 0
  fi

  if command -v openssl >/dev/null 2>&1; then
    local cert_count
    cert_count=$(grep -c "BEGIN CERTIFICATE" "$expanded" 2>/dev/null || echo "0")
    if openssl x509 -in "$expanded" -noout -checkend 0 >/dev/null 2>&1; then
      local end_date
      end_date=$(openssl x509 -in "$expanded" -noout -enddate 2>/dev/null | cut -d= -f2)
      echo "  - $label: PEM_VALIDO ($path | certs=$cert_count | primeiro_vence=$end_date)"
    else
      echo "  - $label: CERTIFICADO_EXPIRADO_OU_INVALIDO ($path | certs=$cert_count)"
    fi
  else
    echo "  - $label: PEM_DETECTADO_SEM_OPENSSL ($path)"
  fi
}

echo "=== [1] Ambiente, Arquitetura & Ferramentas ==="
echo "os_arch: $(uname -s)/$(uname -m)"

if command -v docker >/dev/null 2>&1; then
  DOCKER_VER=$(docker --version 2>/dev/null || echo "instalado")
  if docker info >/dev/null 2>&1; then
    DOCKER_ARCH=$(docker info --format '{{.Architecture}}' 2>/dev/null || echo "desconhecida")
    echo "docker: OK ($DOCKER_VER | daemon=ativo | daemon_arch=$DOCKER_ARCH)"
  else
    echo "docker: DAEMON_INATIVO ($DOCKER_VER)"
  fi
  if docker compose version >/dev/null 2>&1; then
    echo "docker_compose: OK ($(docker compose version --short 2>/dev/null || echo 'v2'))"
  elif command -v docker-compose >/dev/null 2>&1; then
    echo "docker_compose: OK (legacy)"
  else
    echo "docker_compose: AUSENTE"
  fi
else
  echo "docker: AUSENTE"
  echo "docker_compose: AUSENTE"
fi

if command -v awslocal >/dev/null 2>&1; then
  echo "awslocal: OK"
else
  echo "awslocal: AUSENTE"
fi

if command -v aws >/dev/null 2>&1; then
  echo "aws_cli: OK ($(aws --version 2>&1 | head -n1))"
else
  echo "aws_cli: AUSENTE"
fi

echo ""
echo "=== [2] lstk CLI & Configuração Existente (Sanitizada) ==="
LSTK_CFG_PATH=""
LSTK_PORT="4566"
if command -v lstk >/dev/null 2>&1; then
  LSTK_VER=$(lstk --version 2>/dev/null || echo "versao_desconhecida")
  LSTK_CFG_PATH=$(lstk config path 2>/dev/null | tail -n1 || echo "")
  echo "lstk: OK ($LSTK_VER)"
  echo "lstk_config_path: ${LSTK_CFG_PATH:-nao_informado}"
  if [ -n "$LSTK_CFG_PATH" ] && [ -f "$LSTK_CFG_PATH" ]; then
    echo "lstk_config_status: EXISTE"
    echo "lstk_config_summary:"
    grep -E '^[[:space:]]*(type|tag|port|container_name|image|volume|env|snapshot|SERVICES|PERSISTENCE|LOCALSTACK_APP_INSPECTOR|AWS_DEFAULT_REGION|REQUESTS_CA_BUNDLE|CURL_CA_BUNDLE|SSL_CERT_FILE|https_proxy|HTTPS_PROXY|http_proxy|HTTP_PROXY|no_proxy|NO_PROXY)[[:space:]]*=' "$LSTK_CFG_PATH" 2>/dev/null | while IFS= read -r line; do
      echo "  $(redact_url "$line")"
    done
    # Captura porta customizada se definida
    FOUND_PORT=$(grep -E '^[[:space:]]*port[[:space:]]*=' "$LSTK_CFG_PATH" 2>/dev/null | head -n1 | sed -E 's/.*=[[:space:]]*"?([0-9]+)"?.*/\1/')
    if [ -n "$FOUND_PORT" ]; then
      LSTK_PORT="$FOUND_PORT"
    fi
    # Captura apenas montagens de volumes (excluindo explicitamente qualquer linha com token/secret/key/pass)
    grep -E 'ca_bundle|ca-certificates|ready\.d|/var/lib/localstack' "$LSTK_CFG_PATH" 2>/dev/null \
      | grep -vE '^[[:space:]]*#' \
      | grep -viE '(token|secret|password|passwd|api_key|auth_token)' \
      | while IFS= read -r vline; do
          echo "  volume_ref: $(redact_url "$vline")"
        done
  else
    echo "lstk_config_status: AUSENTE"
  fi
else
  echo "lstk: AUSENTE"
fi

echo ""
echo "=== [3] Perfil AWS default & Conflitos de Variáveis ==="
if command -v aws >/dev/null 2>&1; then
  DEF_REGION=$(aws configure get region --profile default 2>/dev/null || echo "")
  DEF_SSO=$(aws configure get sso_start_url --profile default 2>/dev/null || echo "")
  DEF_CA=$(aws configure get ca_bundle --profile default 2>/dev/null || echo "")
  echo "aws_default_region: ${DEF_REGION:-nao_definida}"
  echo "aws_default_sso: ${DEF_SSO:+CONFIGURADO}${DEF_SSO:-NAO}"
  echo "aws_default_ca_bundle: ${DEF_CA:-nao_definido}"
  if aws configure list --profile default >/dev/null 2>&1; then
    echo "aws_default_profile: LEGIVEL"
  else
    echo "aws_default_profile: ERRO_LEITURA"
  fi
else
  DEF_CA=""
  echo "aws_default_profile: NAO_VERIFICAVEL_SEM_AWS_CLI"
fi

CONFLICTS=""
for var in AWS_PROFILE AWS_DEFAULT_PROFILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_REGION AWS_DEFAULT_REGION AWS_ENDPOINT_URL; do
  if [ -n "${!var:-}" ]; then
    CONFLICTS="${CONFLICTS}${var} "
  fi
done
echo "aws_env_overrides: ${CONFLICTS:-NENHUM}"

echo ""
echo "=== [4] Licença LocalStack (Sem Expor Token) ==="
if [ -n "${LOCALSTACK_AUTH_TOKEN:-}" ]; then
  echo "LOCALSTACK_AUTH_TOKEN: DEFINIDO_NO_AMBIENTE (len=${#LOCALSTACK_AUTH_TOKEN})"
else
  echo "LOCALSTACK_AUTH_TOKEN: NAO_DEFINIDO_NO_AMBIENTE"
fi

echo ""
echo "=== [5] Proxy (Env Maiúsculas/Minúsculas + Docker + lstk) ==="
PROXY_FOUND=0
for pvar in HTTP_PROXY http_proxy HTTPS_PROXY https_proxy ALL_PROXY all_proxy NO_PROXY no_proxy; do
  if [ -n "${!pvar:-}" ]; then
    echo "  env.$pvar=$(redact_url "${!pvar}")"
    PROXY_FOUND=1
  fi
done
if [ "$PROXY_FOUND" -eq 0 ]; then
  echo "  env_proxy: NENHUM_DEFINIDO"
fi
if [ -f "${HOME}/.docker/config.json" ] && grep -qi '"proxies"' "${HOME}/.docker/config.json" 2>/dev/null; then
  echo "  docker_client_proxy: CONFIGURADO_EM_~/.docker/config.json"
else
  echo "  docker_client_proxy: NAO_DETECTADO"
fi

echo ""
echo "=== [6] Certificados TLS (Validação Real de Arquivos PEM) ==="
validate_ca_file "env.AWS_CA_BUNDLE" "${AWS_CA_BUNDLE:-}"
validate_ca_file "env.REQUESTS_CA_BUNDLE" "${REQUESTS_CA_BUNDLE:-}"
validate_ca_file "env.CURL_CA_BUNDLE" "${CURL_CA_BUNDLE:-}"
validate_ca_file "env.SSL_CERT_FILE" "${SSL_CERT_FILE:-}"
validate_ca_file "aws_profile.default.ca_bundle" "${DEF_CA:-}"
validate_ca_file "home_default(~/.aws/ca_bundle.crt)" "${HOME}/.aws/ca_bundle.crt"

echo ""
echo "=== [7] Instâncias LocalStack Existentes (Multi-Evidência | Porta $LSTK_PORT) ==="
if curl -sf --noproxy '*' --max-time 2 "http://127.0.0.1:${LSTK_PORT}/_localstack/health" >/dev/null 2>&1; then
  echo "localstack_health(${LSTK_PORT}): SAUDAVEL"
else
  PORT_BUSY=0
  if command -v lsof >/dev/null 2>&1 && lsof -iTCP:"$LSTK_PORT" -sTCP:LISTEN -n -P >/dev/null 2>&1; then
    PORT_BUSY=1
  elif command -v ss >/dev/null 2>&1 && ss -ltn "( sport = :$LSTK_PORT )" 2>/dev/null | grep -q ":${LSTK_PORT}"; then
    PORT_BUSY=1
  fi
  if [ "$PORT_BUSY" -eq 1 ]; then
    echo "localstack_health(${LSTK_PORT}): PORTA_OCUPADA_NAO_LOCALSTACK"
  else
    echo "localstack_health(${LSTK_PORT}): LIVRE"
  fi
fi

if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  LS_CONTAINERS=$(docker ps --format '{{.ID}} | {{.Names}} | {{.Image}} | {{.Ports}} | {{.Status}}' 2>/dev/null | grep -iE 'localstack|4566' || true)
  if [ -n "$LS_CONTAINERS" ]; then
    echo "docker_localstack_containers:"
    printf '%s\n' "$LS_CONTAINERS" | sed 's/^/  - /'
  else
    echo "docker_localstack_containers: NENHUM"
  fi
fi

if command -v lstk >/dev/null 2>&1; then
  LSTK_STAT=$(lstk status 2>/dev/null | head -n 5 || true)
  if [ -n "$LSTK_STAT" ]; then
    echo "lstk_status:"
    printf '%s\n' "$LSTK_STAT" | sed 's/^/  /'
  fi
fi
