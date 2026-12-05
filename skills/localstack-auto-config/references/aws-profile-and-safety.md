# Perfil AWS `default` & Guarda Anti-AWS Real (*Fail-Closed*)

Use este guia na **Etapa 2** (validação do perfil AWS) e ao configurar os SDKs na **Etapa 7**.

---

## 1. Reutilização do Perfil AWS `default`

**Premissa**: o perfil AWS `default` já existe em 100% das máquinas alvo.

1. **Usar a cadeia nativa**:
   - Deixe o SDK (`.NET`, `Java`, `Go`, `Python`) e a AWS CLI resolverem região e credenciais diretamente do perfil `default`.
   - **NÃO** crie arquivos paralelos copiando credenciais ou região do `~/.aws/*`.
   - **NÃO** implemente parsers próprios de `~/.aws/config` ou `~/.aws/credentials`.
   - **NÃO** solicite ao usuário região ou dados já presentes no perfil `default`.
   - **NÃO** substitua automaticamente o perfil existente por `test`/`test`.
2. **Detecção de variáveis sobrescrevendo o `default`**:
   - Verifique (exibindo apenas os **nomes** das variáveis, nunca valores) se há sobrescrita em:
     `AWS_PROFILE`, `AWS_DEFAULT_PROFILE`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`, `AWS_REGION`, `AWS_DEFAULT_REGION`, `AWS_ENDPOINT_URL`.
   - Se `AWS_PROFILE` apontar para outro perfil ou `AWS_ENDPOINT_URL` apontar para um endereço inesperado, reporte o conflito explicitamente antes de prosseguir.

---

## 2. Proteção Indispensável: Guarda *Fail-Closed* Anti-AWS Real

Reutilizar o perfil `default` **jamais** pode resultar em chamadas acidentais contra a conta AWS real.

### Regras Obrigatórias para Scripts (`init-aws.local.sh`) e Comandos CLI
1. **Endpoint LocalStack explícito**: todo comando deve passar `--endpoint-url="$ENDPOINT"` explicitamente (ou `awslocal` validando a porta configurada).
2. **Validação de alvo local antes de qualquer chamada AWS**:
   - O endpoint precisa apontar para `http://localhost:<porta>`, `http://127.0.0.1:<porta>` ou `http://localstack:<porta>` (ou endereço LocalStack confirmado pelo usuário).
   - Se o endpoint estiver vazio, contiver `amazonaws.com` ou não responder em `GET <ENDPOINT>/_localstack/health`, **aborte imediatamente com exit code != 0**.
   - **Proibido** ter fallback para `aws ...` sem `--endpoint-url`.

### Regras Obrigatórias para Aplicações no Perfil `Local`
- Quando o ambiente for `Local` (`IsEnvironment("Local")`, `@Profile("local")`, `APP_ENV=local`):
  - Exija que o endpoint LocalStack esteja definido e não vazio.
  - Se estiver ausente ou inválido, **lance uma exceção explícita na inicialização** (`InvalidOperationException` / `IllegalStateException` / `error` / `RuntimeError`) — nunca deixe o SDK prosseguir para o endpoint real da AWS.

---

## 3. Compatibilidade de Credenciais (Reais, Temporárias e SSO)

Credenciais reais, temporárias (STS) ou **AWS IAM Identity Center (SSO)** podem se comportar de formas distintas ao falar com o LocalStack:

- **NUNCA** envie credenciais reais para o LocalStack apenas para testar se existem.
- **Comportamento esperado**:
  - Chaves estáticas/temporárias válidas no perfil `default` costumam assinar requisições SigV4 normalmente contra o endpoint LocalStack explícito (sem sair da máquina).
  - Perfis baseados em **AWS SSO** com sessão expirada podem falhar **dentro do próprio SDK antes de atingir o LocalStack** (ex.: `SSO Token has expired`, `UnauthorizedSSOTokenError`, `Unable to refresh SSO credentials`).
- **Protocolo quando ocorrer incompatibilidade**:
  1. Diagnostique e explique ao usuário o motivo exato (ex.: *"O perfil `default` usa SSO expirado e o SDK bloqueia a assinatura antes de chamar `http://localhost:4566`"*).
  2. Somente nesse caso — e com ciência do usuário — aplique credenciais fictícias **estritamente no escopo do processo local** (ex.: variáveis de execução da sessão `Local` ou fallback condicional apenas quando o ambiente for `Local`), **sem nunca alterar `~/.aws/credentials` ou `~/.aws/config`**.
- **Independência de credenciais**: nunca misture o perfil AWS `default` com `LOCALSTACK_AUTH_TOKEN` ou com credenciais do proxy corporativo.
