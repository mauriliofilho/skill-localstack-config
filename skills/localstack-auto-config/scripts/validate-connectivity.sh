#!/usr/bin/env bash
# Validador fail-fast de conectividade TLS/proxy (host + container), registry e licenciamento.
# NUNCA usa --insecure/-k, NUNCA imprime credenciais de proxy nem LOCALSTACK_AUTH_TOKEN,
# e NUNCA passa credenciais de proxy em argumentos CLI visíveis no ps.
#
# Uso:
#   bash scripts/validate-connectivity.sh --phase host [--ca-file /path/ca.crt] [--target-url https://api.localstack.cloud]
#   bash scripts/validate-connectivity.sh --phase registry --image <repo:tag>
#   bash scripts/validate-connectivity.sh --phase container --image <repo:tag> [--ca-file /path/ca.crt] [--ca-container-path /usr/local/share/ca-certificates/ca_bundle.crt] [--target-url https://api.localstack.cloud]
set -u

PHASE=""
IMAGE=""
CA_FILE=""
CA_CONTAINER_PATH="/usr/local/share/ca-certificates/ca_bundle.crt"
TARGET_URL="https://api.localstack.cloud"

while [ $# -gt 0 ]; do
  case "$1" in
    --phase) PHASE="$2"; shift 2 ;;
    --image) IMAGE="$2"; shift 2 ;;
    --ca-file) CA_FILE="$2"; shift 2 ;;
    --ca-container-path) CA_CONTAINER_PATH="$2"; shift 2 ;;
    --target-url) TARGET_URL="$2"; shift 2 ;;
    *) echo "Argumento desconhecido: $1" >&2; exit 2 ;;
  esac
done

redact_sensitive() {
  # Remove credenciais em URLs de qualquer esquema (http, https, socks5, etc.)
  sed -E 's#([a-zA-Z][a-zA-Z0-9+.-]*://)[^/@[:space:]]+@#\1***:***@#g'
}

validate_target_url() {
  local url="$1"
  if [[ ! "$url" =~ ^https?://[A-Za-z0-9._:/?\&=+%-]+$ ]]; then
    echo "ERRO: --target-url inválido ou contém caracteres não permitidos." >&2
    exit 2
  fi
}

classify_curl_error() {
  local rc="$1"
  local http_code="$2"
  local err_text="$3"

  if [ "$http_code" = "407" ] || printf '%s' "$err_text" | grep -qiE '407|proxy authentication'; then
    echo "PROXY_AUTH_407: Proxy rejeitou autenticação (verifique usuário/senha e percent-encoding de caracteres especiais)."
    return 1
  fi
  if [ "$http_code" = "403" ] && printf '%s' "$err_text" | grep -qiE 'proxy|firewall|blocked|denied'; then
    echo "BLOQUEIO_CORPORATIVO: Tráfego bloqueado pelo proxy/firewall corporativo (HTTP 403)."
    return 1
  fi
  if [ "$rc" -eq 6 ]; then
    echo "DNS: Falha ao resolver hostname do destino ou proxy."
    return 1
  fi
  if [ "$rc" -eq 7 ] || [ "$rc" -eq 28 ] || [ "$rc" -eq 56 ]; then
    echo "CONEXAO: Não foi possível conectar ou timeout na porta TCP (proxy ou destino inacessível)."
    return 1
  fi
  if [ "$rc" -eq 60 ] || [ "$rc" -eq 51 ] || [ "$rc" -eq 77 ] || printf '%s' "$err_text" | grep -qiE 'certificate|SSL|TLS|CAfile'; then
    echo "CERTIFICADO_TLS: Falha na validação da cadeia TLS ou CA bundle inválido/inexistente (NÃO use --insecure)."
    return 1
  fi
  if [ "$http_code" = "401" ] || [ "$http_code" = "403" ]; then
    echo "HTTP_${http_code}: Conectividade TLS/proxy OK até o destino (HTTP $http_code esperado sem credencial de API)."
    return 0
  fi
  if [ "$rc" -eq 0 ]; then
    echo "OK: Conectividade TLS/proxy validada (HTTP ${http_code:-200})."
    return 0
  fi
  echo "ERRO_DESCONHECIDO(rc=$rc, http=$http_code): Falha de rede sem exposição de credenciais."
  return 1
}

run_host_check() {
  validate_target_url "$TARGET_URL"
  echo "=== [Host Check] Alvo: $TARGET_URL ==="
  local curl_args=(-sS -o /dev/null -w "%{http_code}" --max-time 10)
  if [ -n "$CA_FILE" ]; then
    local expanded="${CA_FILE/#\~/$HOME}"
    if [ ! -r "$expanded" ]; then
      echo "CERTIFICADO_TLS: CA informado não existe ou não é legível ($CA_FILE)."
      exit 1
    fi
    curl_args+=(--cacert "$expanded")
  fi

  local tmp_err
  tmp_err=$(mktemp)
  trap 'rm -f "$tmp_err"' RETURN
  local http_code
  http_code=$(curl "${curl_args[@]}" "$TARGET_URL" 2>"$tmp_err")
  local rc=$?
  local err_text
  err_text=$(redact_sensitive < "$tmp_err")

  classify_curl_error "$rc" "$http_code" "$err_text"
}

run_registry_check() {
  if [ -z "$IMAGE" ]; then
    echo "ERRO: --image <repo:tag> é obrigatório para --phase registry" >&2
    exit 2
  fi
  echo "=== [Registry Check] Imagem: $IMAGE ==="
  local host_arch
  host_arch=$(uname -m)
  echo "host_arch: $host_arch"

  local tmp_out tmp_err
  tmp_out=$(mktemp)
  tmp_err=$(mktemp)
  trap 'rm -f "$tmp_out" "$tmp_err"' RETURN

  if docker manifest inspect "$IMAGE" >"$tmp_out" 2>"$tmp_err"; then
    echo "registry_access: OK (manifesto acessível)"
    local archs
    archs=$(grep -oE '"architecture"[[:space:]]*:[[:space:]]*"[^"]+"' "$tmp_out" | sort -u | tr '\n' ' ')
    echo "image_architectures: ${archs:-single-arch}"
    return 0
  fi

  local err_text
  err_text=$(redact_sensitive < "$tmp_err" 2>/dev/null || true)

  if docker image inspect "$IMAGE" >/dev/null 2>&1; then
    local local_arch
    local_arch=$(docker image inspect --format '{{.Architecture}}' "$IMAGE" 2>/dev/null || echo "desconhecida")
    echo "registry_access: IMAGEM_EM_CACHE_LOCAL (arch=$local_arch | aviso: manifest remoto inacessível)"
    return 0
  fi

  if printf '%s' "$err_text" | grep -qiE 'x509|certificate'; then
    echo "CERTIFICADO_TLS: Docker daemon falhou na validação TLS do registry."
  elif printf '%s' "$err_text" | grep -qiE 'no such host|lookup'; then
    echo "DNS: Falha de DNS ao consultar o registry."
  elif printf '%s' "$err_text" | grep -qiE '407|proxy authentication'; then
    echo "PROXY_AUTH_407: Proxy rejeitou autenticação do Docker daemon."
  elif printf '%s' "$err_text" | grep -qiE 'unauthorized|denied|403|401'; then
    echo "BLOQUEIO_CORPORATIVO: Acesso negado ao registry/imagem (verifique docker login ou permissões no Artifactory)."
  else
    echo "CONEXAO: Não foi possível consultar o manifesto da imagem $IMAGE."
  fi
  return 1
}

run_container_check() {
  if [ -z "$IMAGE" ]; then
    echo "ERRO: --image <repo:tag> é obrigatório para --phase container" >&2
    exit 2
  fi
  validate_target_url "$TARGET_URL"
  echo "=== [Container Check] Imagem: $IMAGE | Alvo: $TARGET_URL ==="

  local docker_args=(run --rm --entrypoint /bin/sh)
  local active_https_proxy="${HTTPS_PROXY:-${https_proxy:-}}"
  local active_http_proxy="${HTTP_PROXY:-${http_proxy:-}}"
  local active_no_proxy="${NO_PROXY:-${no_proxy:-localhost,127.0.0.1}}"

  # Passa apenas o NOME das variáveis no argv do docker (valores herdados do ambiente do subshell,
  # evitando exposição de credenciais de proxy no ps / /proc/<pid>/cmdline).
  if [ -n "$active_https_proxy" ]; then
    docker_args+=(-e HTTPS_PROXY -e https_proxy)
  fi
  if [ -n "$active_http_proxy" ]; then
    docker_args+=(-e HTTP_PROXY -e http_proxy)
  fi
  docker_args+=(-e NO_PROXY -e no_proxy)

  if [ -n "$CA_FILE" ]; then
    local expanded="${CA_FILE/#\~/$HOME}"
    if [ ! -r "$expanded" ]; then
      echo "CERTIFICADO_TLS: CA informado não existe/ilegível no host ($CA_FILE)."
      exit 1
    fi
    docker_args+=(
      -v "${expanded}:${CA_CONTAINER_PATH}:ro"
      -e "REQUESTS_CA_BUNDLE=${CA_CONTAINER_PATH}"
      -e "CURL_CA_BUNDLE=${CA_CONTAINER_PATH}"
      -e "SSL_CERT_FILE=${CA_CONTAINER_PATH}"
    )
  fi

  # Script estático sem interpolação de variáveis externas: TARGET_URL chega via $1
  local probe_cmd='
    if [ -n "${CURL_CA_BUNDLE:-}" ] && [ ! -r "${CURL_CA_BUNDLE}" ]; then
      echo "CA_MISMATCH: CURL_CA_BUNDLE nao legivel dentro do container" >&2
      exit 77
    fi
    curl -sS -o /dev/null -w "%{http_code}" --max-time 12 -- "$1"
  '

  local tmp_err
  tmp_err=$(mktemp)
  trap 'rm -f "$tmp_err"' RETURN
  local http_code
  http_code=$(
    HTTPS_PROXY="$active_https_proxy" \
    https_proxy="$active_https_proxy" \
    HTTP_PROXY="$active_http_proxy" \
    http_proxy="$active_http_proxy" \
    NO_PROXY="$active_no_proxy" \
    no_proxy="$active_no_proxy" \
    docker "${docker_args[@]}" "$IMAGE" -c "$probe_cmd" -- "$TARGET_URL" 2>"$tmp_err"
  )
  local rc=$?
  local err_text
  err_text=$(redact_sensitive < "$tmp_err")

  classify_curl_error "$rc" "$http_code" "$err_text"
}

case "$PHASE" in
  host) run_host_check ;;
  registry) run_registry_check ;;
  container) run_container_check ;;
  *)
    echo "Uso: $0 --phase <host|registry|container> [opções]" >&2
    exit 2
    ;;
esac
