---
name: "localstack-auto-config"
description: >
  Configura projetos .NET, Java, Go e Python (ou monorepos mistos) para rodar
  localmente com LocalStack reutilizando o perfil AWS default e o lstk já instalado,
  com validação antecipada (fail-fast) de proxy, certificados TLS, registry e licença.
  Acione quando o usuário pedir para configurar LocalStack, emular serviços AWS
  localmente (S3, SQS, SNS, DynamoDB, SSM, Secrets Manager, Lambda, EventBridge, KMS,
  SES), criar perfil Local ou provisionar recursos/seeds locais.
---

# LocalStack Multi-Stack Orchestrator

Configure qualquer aplicação **.NET**, **Java**, **Go** ou **Python** para rodar localmente com **LocalStack** priorizando o que já existe na máquina, validando bloqueios cedo (*fail-fast*) e sem alterar `dev`, `hom`, `staging` ou `prod`.

Carregue os arquivos abaixo **somente quando a etapa ou stack exigir**:

| Necessidade | Arquivo de Apoio |
| :--- | :--- |
| Preflight (ferramentas, `lstk`, perfil `default`, proxy, CAs, arquitetura, instâncias) | `scripts/preflight-check.sh` |
| Validação de TLS/proxy (host + container), registry e licenciamento | `scripts/validate-connectivity.sh` |
| Perfil AWS `default`, guarda anti-AWS real (*fail-closed*) e SSO/credenciais | `references/aws-profile-and-safety.md` |
| `lstk` first, licença `LOCALSTACK_AUTH_TOKEN`, proxy, certificados e Compose de deps | `references/runtime-localstack.md` |
| Varredura profunda de recursos/chaves, preservação de contrato e validação E2E | `references/discovery-and-values.md` |
| Overrides por stack (carregar só a stack presente) | `references/dotnet.md`, `references/java.md`, `references/go.md`, `references/python.md` |
| Templates (usar somente os escolhidos) | `assets/docker-compose.local.yml.tmpl`, `assets/docker-compose.deps.local.yml.tmpl`, `assets/lstk.config.toml.tmpl`, `assets/init-aws.local.sh.tmpl` |

---

## Regras Inegociáveis

1. **Perfil AWS `default` + Guarda Anti-AWS Real (*Fail-Closed*)**:
   - Assuma que o perfil AWS `default` existe na máquina e reutilize-o pela cadeia nativa do SDK/CLI. Não copie credenciais, não crie arquivos paralelos de perfil, não escreva parser próprio e não substitua automaticamente por `test`/`test`.
   - Toda chamada local (app ou script) **deve** ter endpoint LocalStack explícito e **falhar** se ele não estiver configurado ou acessível — **nunca** permitir fallback silencioso para endpoints da AWS real.
2. **`lstk` Existente Tem Prioridade Absoluta**:
   - Se `lstk` estiver instalado, inspecione `lstk config path` (sem expor segredos) e reutilize a configuração existente. **Nunca** gere outra configuração `lstk` nem um LocalStack duplicado no Compose por padrão.
   - Peça autorização antes de qualquer alteração na configuração pessoal do `lstk` ou instalação de ferramentas.
   - Docker Compose pode ser usado apenas para dependências externas (PostgreSQL, Redis) sem declarar um segundo LocalStack.
3. **Licença, Proxy e Segredos (Zero Exposição)**:
   - Trate **perfil AWS `default`**, **`LOCALSTACK_AUTH_TOKEN`** e **credenciais de proxy** como mecanismos independentes.
   - Solicite `LOCALSTACK_AUTH_TOKEN` ou usuário/senha de proxy **apenas** se não existirem/funcionarem na máquina, sempre via **entrada oculta no terminal** (nunca em texto aberto no chat, logs, histórico ou arquivos versionados).
4. **Certificados Reais (Sem `--insecure`)**:
   - Valide integridade PEM, validade e cadeia TLS separadamente no **host** e no **container**.
   - Nunca deixe uma variável apontando para CA inexistente prevalecer sobre um CA válido encontrado na máquina.
   - Nunca contorne erro TLS com `--insecure`, `-k` ou `verify=false`.
5. **Padrão `Local` & Contrato Original da Aplicação**:
   - Use sempre referência `Local` (`appsettings.Local.json`, `IsEnvironment("Local")`, `application-local.yml`, `.env.local`, `APP_ENV=local`, `init-aws.local.sh`). Nunca altere `dev`, `hom` ou `prod`.
   - Preserve exatamente o formato e as propriedades de Secrets/SSM consumidos pela aplicação. Se alguma adaptação for indispensável, justifique e restrinja ao ambiente `Local`.
6. **Perguntas Mínimas, Uma Decisão por Vez**:
   - Pergunte somente o que não puder ser descoberto com segurança. Nunca repita escolhas já resolvidas pelo `lstk`/perfil `default` nem gere arquivos auxiliares não utilizados ou caminhos absolutos pessoais.
   - Apresente um resumo objetivo das descobertas e mudanças propostas antes de aplicá-las.
7. **Instâncias, Volumes e Conclusão Verificada**:
   - Identifique instâncias existentes por múltiplas evidências (porta + `/_localstack/health` + `lstk status` + `docker ps`), nunca apenas pelo nome do container.
   - Nunca pare, substitua ou limpe volumes (`down -v`) de instâncias existentes sem autorização.
   - Só conclua como sucesso após validar o comportamento real no banco/serviço de destino (não apenas fila vazia).

---

## Fluxo Fail-Fast (7 Etapas Obrigatórias)

> **Regra de parada antecipada**: Não provisione bancos, recursos AWS, seeds nem edite o código da aplicação antes de concluir a **Etapa 6**. Se qualquer etapa `1–6` falhar, interrompa com diagnóstico claro e ação corretiva.

### Etapa 1 — Descoberta de Ferramentas, `lstk` e Arquitetura
Execute `scripts/preflight-check.sh`:
- Verifique `docker`, `docker compose`, arquitetura do host (`amd64`/`arm64`), `awslocal`/`aws`, `lstk` (versão + comportamento) e instâncias LocalStack já ativas.
- **Se `lstk` estiver instalado**: inspecione `lstk config path` (mascarando segredos) e reutilize imagem, tag, porta, CA, proxy e volumes já definidos.
- **Se `lstk` NÃO estiver instalado**: faça 1 pergunta curta oferecendo **instalar `lstk`** ou **usar Docker Compose** (confirme antes de instalar qualquer ferramenta).

### Etapa 2 — Validação do Perfil AWS `default`
Consulte `references/aws-profile-and-safety.md`:
- Confirme que `default` está resolvível pela CLI/SDK (região e presença de credenciais, sem imprimir valores).
- Detecte variáveis de ambiente (`AWS_PROFILE`, `AWS_ACCESS_KEY_ID`, `AWS_REGION`, etc.) sobrescrevendo o perfil e reporte conflitos.
- Se houver SSO/credenciais temporárias que impeçam execução local, explique o motivo e limite eventual credencial fictícia apenas ao processo local, sem tocar em `~/.aws/*`.

### Etapa 3 — Validação de Proxy e Certificados no Host
Consulte `references/runtime-localstack.md` e execute `scripts/validate-connectivity.sh --phase host`:
- Descubra proxy (`HTTP_PROXY`/`http_proxy`, `HTTPS_PROXY`/`https_proxy`, `ALL_PROXY`/`all_proxy`, `NO_PROXY`/`no_proxy`, `lstk`, Docker, sistema) e CAs (`AWS_CA_BUNDLE`, `REQUESTS_CA_BUNDLE`, `CURL_CA_BUNDLE`, `SSL_CERT_FILE`, perfil `default`, `lstk`).
- Valide se o arquivo de CA existe, é legível, tem PEM válido e não está expirado; sinalize variáveis apontando para caminhos quebrados.
- Caso não exista proxy funcional na máquina e o ambiente seja corporativo, use o endereço de referência do exemplo `lstk` (`proxynew.itau:8080`) para confirmação; colete credenciais ausentes via entrada oculta com percent-encoding de caracteres especiais.

### Etapa 4 — Validação de Acesso ao Registry, Imagem, Tag e Arquitetura
Execute `scripts/validate-connectivity.sh --phase registry --image <imagem:tag>`:
- Confirme acesso ao registry configurado no `lstk` (ou escolhido pelo usuário), existência da imagem/tag e compatibilidade com a arquitetura do host.

### Etapa 5 — Validação no Container (Proxy, Certificados e Licença)
Execute `scripts/validate-connectivity.sh --phase container --image <imagem:tag>`:
- Valide dentro de container efêmero: correspondência entre mount do CA e `REQUESTS_CA_BUNDLE`/`CURL_CA_BUNDLE`, funcionamento do proxy no container (não presuma paridade com o host) e acesso ao serviço de licenciamento.
- Diferencie explicitamente a causa em caso de erro: `DNS`, `CONEXAO`, `CERTIFICADO_TLS`, `BLOQUEIO_CORPORATIVO`, `PROXY_AUTH_407` ou `LICENCA_REJEITADA`.
- Verifique licença: se `LOCALSTACK_AUTH_TOKEN` ou auth do `lstk` já funciona, não pergunte novamente. Caso falte, solicite o token completo via entrada oculta no terminal, exporte como `LOCALSTACK_AUTH_TOKEN` (explicando escopo de sessão) e ofereça persistência protegida (keychain/nativo) somente com autorização.

### Etapa 6 — Inicialização e Saúde do LocalStack
- Se já houver LocalStack saudável compatível na porta configurada, reutilize-o sem reiniciar.
- Caso contrário, inicie via `lstk start` (preferencial) ou `docker compose -f docker-compose.local.yml up -d` e confirme `GET /_localstack/health` com os serviços necessários ativos.

### Etapa 7 — Varredura da Aplicação, Provisionamento, Config `Local` e Verificação E2E
Somente após a Etapa 6 verde:
1. Leia `references/discovery-and-values.md` para mapear serviços, recursos, chaves internas (SSM, Secrets com contrato original exato, DynamoDB, S3, SQS/SNS, Lambdas) e dependências externas (PostgreSQL/Redis).
2. Pergunte (apenas para o que não foi descoberto, uma decisão curta por vez): valores das chaves (manual / randômico contextual / híbrido) e como prover dependências externas (usar banco existente ou subir via `docker-compose.deps.local.yml`, sem duplicar LocalStack).
3. Apresente resumo das alterações propostas; após confirmação, gere `localstack/init-aws.local.sh` (idempotente e *fail-closed*), aplique as configs `Local` da(s) stack(s) (`references/{dotnet,java,go,python}.md`) preservando contratos e distinguindo endereço host vs. rede Docker.
4. Execute `localstack/init-aws.local.sh`, rode build/testes e valide o fluxo real confirmando o resultado no **banco ou serviço de destino** (documentando claramente debug direto do handler vs. Event Source Mapping quando for Lambda).

---

## Formato Obrigatório do Relatório Final

Sempre separe o relatório final exatamente nestas 4 seções (nunca informe segredos ou tokens):

1. **Gerado**: arquivos criados ou editados (apenas os efetivamente necessários).
2. **Validado Estaticamente**: sintaxe JSON/YAML/TOML, `bash -n`, build e testes unitários.
3. **Executado com Sucesso**: validações reais no host/container, saúde do LocalStack, seed executado e verificação end-to-end confirmada no banco/serviço destino.
4. **Bloqueado**: etapas impedidas (ou `"Nenhum bloqueio"`), com causa classificada (`DNS`, `CONEXAO`, `CERTIFICADO_TLS`, `BLOQUEIO_CORPORATIVO`, `PROXY_AUTH_407`, `LICENCA_REJEITADA`, etc.) e próxima ação exata.
