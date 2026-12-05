# Runtime LocalStack: `lstk` First, Licença, Certificados, Proxy e Dependências

Use este guia nas **Etapas 1, 3, 4, 5 e 6** do fluxo fail-fast.

---

## 1. Priorização do `lstk` Existente

1. **Quando `lstk` está instalado**:
   - Verifique a versão (`lstk --version`) e comportamento suportado (`lstk --help`) antes de propor qualquer ajuste.
   - Localize o arquivo pessoal com `lstk config path` e inspecione **sem expor segredos**: imagem, tag, porta, container_name, volumes, certificados, proxy e env profiles.
   - **Reutilize essa configuração como primeira opção.**
   - **NÃO** gere outra configuração `lstk` nem um `docker-compose.local.yml` com LocalStack automaticamente.
   - **Peça autorização explícita** antes de modificar qualquer linha da configuração pessoal existente.
   - **Não duplique mounts nativos do `lstk`**: o `lstk` já gerencia internamente o socket Docker (`/var/run/docker.sock`) — não o adicione manualmente em `volumes`.
2. **Quando `lstk` NÃO está instalado**:
   - Faça uma única pergunta curta oferecendo: **(a) instalar `lstk`** ou **(b) usar Docker Compose (`docker-compose.local.yml`)**.
   - Peça confirmação antes de executar qualquer comando de instalação na máquina.
   - Gere artefatos **somente** para a alternativa escolhida.
3. **Dependências externas (PostgreSQL, Redis, etc.) com `lstk`**:
   - Mesmo quando o LocalStack é gerenciado pelo `lstk`, o Docker Compose pode ser usado apenas para bancos/caches auxiliares via `docker-compose.deps.local.yml` (template `assets/docker-compose.deps.local.yml.tmpl`), **sem declarar uma segunda instância LocalStack**.

---

## 2. Tratamento Padronizado da Licença (`LOCALSTACK_AUTH_TOKEN`)

1. **Verificação prévia**:
   - Confirme primeiro se `LOCALSTACK_AUTH_TOKEN` já está exportado no ambiente ou se a autenticação existente do `lstk` / instância ativa já funciona.
   - Se já estiver funcionando, **não solicite novamente**.
2. **Coleta segura (quando necessário, ex.: nova instalação ou licença rejeitada)**:
   - Solicite o **token de autenticação completo do LocalStack** (não apenas um ID de licença).
   - **Nunca** peça para o usuário colar o token em texto aberto no chat. Instrua captura por entrada oculta no terminal:
     ```bash
     read -rsp "LOCALSTACK_AUTH_TOKEN: " LOCALSTACK_AUTH_TOKEN && export LOCALSTACK_AUTH_TOKEN && echo
     ```
   - Encaminhe via referência de ambiente (`${LOCALSTACK_AUTH_TOKEN}`), sem gravá-lo em arquivos versionados, logs, histórico ou relatórios.
   - Explique explicitamente que `export` vale **apenas para a sessão/processo atual**.
   - Se o usuário quiser persistir, peça autorização e utilize armazenamento pessoal protegido (**keychain do SO** — macOS Keychain, Linux `secret-tool`, Windows Credential Manager — ou mecanismo nativo de auth do `lstk`).

---

## 3. Validação Efetiva de Certificados TLS (Host + Container)

A simples existência de um arquivo não valida TLS. Execute sempre:

1. **Fontes inspecionadas**: `AWS_CA_BUNDLE`, `REQUESTS_CA_BUNDLE`, `CURL_CA_BUNDLE`, `SSL_CERT_FILE`, `ca_bundle` do perfil AWS `default`, config do `lstk` e `~/.aws/ca_bundle.crt`.
2. **Validação real do arquivo**: existência, permissão de leitura, bloco PEM válido (`BEGIN CERTIFICATE`) e data de expiração (`openssl x509 -noout -checkend 0`).
3. **Variável quebrada não pode mascarar CA válido**:
   - Se uma env var (ex.: `REQUESTS_CA_BUNDLE=/caminho/antigo.crt`) apontar para arquivo inexistente enquanto houver um CA válido na máquina, **reporte a divergência claramente** e não deixe a variável obsoleta prevalecer silenciosamente nos comandos locais.
4. **Teste em dois contextos separados (`scripts/validate-connectivity.sh`)**:
   - **Host**: `--phase host --ca-file <ca_valido>`
   - **Container**: `--phase container --image <imagem:tag> --ca-file <ca_valido> --ca-container-path /usr/local/share/ca-certificates/ca_bundle.crt`
   - Garanta correspondência **exata** entre o caminho montado no container e as variáveis `REQUESTS_CA_BUNDLE`, `CURL_CA_BUNDLE` e `SSL_CERT_FILE` dentro dele.
5. **Proibição absoluta**: nunca use `--insecure`, `-k`, `verify=false` ou desabilitação de TLS como contorno.

---

## 4. Descoberta, Reutilização, Referência e Diagnóstico de Proxy

1. **Descoberta automática antes de perguntar**:
   - Inspecione variáveis maiúsculas e minúsculas (`HTTP_PROXY`/`http_proxy`, `HTTPS_PROXY`/`https_proxy`, `ALL_PROXY`/`all_proxy`, `NO_PROXY`/`no_proxy`), config pessoal do `lstk`, `~/.docker/config.json` e configurações do sistema quando acessíveis.
   - Alerte conflitos entre fontes (ex.: `HTTPS_PROXY` divergindo de `https_proxy` ou do `lstk`).
   - Garanta `localhost,127.0.0.1` em `NO_PROXY`/`no_proxy` para que chamadas ao LocalStack não passem pelo proxy corporativo.
   - **Nunca** presuma que proxy autenticado no host funcionará automaticamente no container — teste no container na Etapa 5.
2. **Referência do exemplo `lstk` (quando não houver proxy funcional descoberto)**:
   - Em ambiente corporativo sem proxy funcional detectado, use o endereço de referência `proxynew.itau:8080` apenas como sugestão a **confirmar** com o usuário (nunca copie credenciais de exemplos).
   - Se precisar coletar credenciais: confirme host e porta, capture usuário e senha por **entrada oculta no terminal**, e aplique **percent-encoding (RFC 3986)** em caracteres especiais (`@`, `:`, `/`, `#`, `%`, `?`, `&`, `!`) antes de compor a URL apenas em memória/ambiente pessoal:
     ```bash
     read -rp "Proxy user: " _PUSER
     read -rsp "Proxy password: " _PPASS && echo
     # Percent-encoding seguro via stdin (não expõe credenciais no argv do processo)
     _ENC_USER=$(printf '%s' "$_PUSER" | python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.stdin.read(), safe=""))')
     _ENC_PASS=$(printf '%s' "$_PPASS" | python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.stdin.read(), safe=""))')
     export HTTPS_PROXY="http://${_ENC_USER}:${_ENC_PASS}@proxynew.itau:8080"
     export HTTP_PROXY="$HTTPS_PROXY"
     unset _PUSER _PPASS _ENC_USER _ENC_PASS
     ```
   - Nunca registre usuário/senha em comandos exibidos, logs ou mensagens de erro.
3. **Diagnóstico diferencial obrigatório** (nunca trate tudo como "erro de rede"):
   - `DNS`: falha de resolução do hostname.
   - `CONEXAO`: timeout ou `Connection refused` na porta TCP.
   - `CERTIFICADO_TLS`: erro de cadeia, CA ausente, expirado ou caminho divergente no container.
   - `BLOQUEIO_CORPORATIVO`: HTTP `403` / bloqueio de domínio por firewall/proxy ou falta de permissão no registry.
   - `PROXY_AUTH_407`: HTTP `407` (credenciais inválidas/ausentes ou caractere especial sem percent-encoding).
   - `LICENCA_REJEITADA`: erro explícito do serviço de licenciamento do LocalStack (token ausente/inválido/expirado).

---

## 5. Instâncias Existentes, Imagem/Arquitetura e Preservação de Volumes

- **Detecção multi-evidência**: combine `GET /_localstack/health` (com `--noproxy '*'`), `docker ps` (imagem/portas/labels) e `lstk status` — nunca confie apenas no nome do container.
- **Nunca pare ou substitua** uma instância LocalStack existente sem autorização explícita.
- **Preservação de volumes**: em paradas normais use `docker compose -f <arquivo> stop` ou `down` (jamais `down -v` sem pedido explícito).
- **Imagem, tag e arquitetura**:
  - Se o `lstk` já define `image` e `tag`, respeite-os (lembrando que no `lstk`, se `image` já contém `:tag`, o campo `tag` separado é ignorado).
  - Valide acesso ao registry e arquitetura (`amd64`/`arm64`) na Etapa 4 antes de tentar subir o ambiente.
