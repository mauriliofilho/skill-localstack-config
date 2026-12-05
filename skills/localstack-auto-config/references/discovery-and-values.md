# Varredura de Recursos, Preservação de Contrato e Validação End-to-End

Execute esta varredura na **Etapa 7** (somente após o LocalStack estar validado e saudável na Etapa 6).

---

## 1. Detecção de Linguagens e Serviços AWS

### .NET (C# / F#)
```bash
grep -rnE 'PackageReference.*Include="(AWSSDK\.|Amazon\.Extensions\.Configuration\.SystemsManager|Amazon\.Lambda\.|Kralizek\.Extensions\.Configuration\.AWSSecretsManager)' --include="*.csproj" --include="*.props" .
grep -rnE '(Amazon[A-Za-z0-9]+Client|IAmazon[A-Za-z0-9]+|AddAWSService|AddDefaultAWSOptions|AddSystemsManager|AddSecretsManager)' --include="*.cs" .
```

### Java / Kotlin (Maven / Gradle)
```bash
grep -rnE '(software\.amazon\.awssdk|com\.amazonaws|io\.awspring\.cloud|io\.quarkiverse\.amazonservices|aws-lambda-java)' pom.xml build.gradle*
grep -rnE '(S3Client|SqsClient|SnsClient|DynamoDbClient|SsmClient|SecretsManagerClient|@SqsListener|aws-parameterstore:|aws-secretsmanager:)' --include="*.java" --include="*.kt" --include="*.yml" --include="*.properties" .
```

### Go
```bash
grep -rnE 'github\.com/aws/(aws-sdk-go|aws-lambda-go)' go.mod
grep -rnE 'github\.com/aws/aws-sdk-go-v2/service/(s3|sqs|sns|dynamodb|secretsmanager|ssm|ses|kms|eventbridge|kinesis)' --include="*.go" .
```

### Python
```bash
grep -rnE '(boto3|botocore|aioboto3|aws-lambda-powertools|mangum)' requirements*.txt pyproject.toml Pipfile setup.py 2>/dev/null
grep -rnE '(boto3|aioboto3)\.(client|resource)\(["\x27]([a-z0-9-]+)["\x27]' --include="*.py" .
```

---

## 2. Varredura Profunda de Recursos, Chaves Internas e Contrato Original

> **Regra de Preservação do Contrato Original**:
> - **SEMPRE** reutilize exatamente os nomes de Secrets, caminhos SSM e nomes/tipos de propriedades JSON já consumidos pela aplicação.
> - **NUNCA** invente um formato alternativo de Secret apenas por conveniência da configuração local.
> - Se alguma adaptação de contrato for estritamente necessária (ex.: `SSL Mode=Disable` em banco local), justifique explicitamente e restrinja o efeito apenas ao ambiente `Local`.

Siga referências indiretas (`Configuration[...]`, `@Value("${...}")`, `os.Getenv(...)`) até `appsettings*.json`, `application*.yml`, `.env.example`, `serverless.yml`, `template.yaml`, `*.tf` ou `helm/values*.yaml`:

- **SSM Parameter Store (`ssm`)**: `GetParameter`, `GetParametersByPath`, `AddSystemsManager`, `aws-parameterstore:`. Extraia prefixo, nomes completos das chaves, tipo (`String`/`SecureString`/`StringList`) e parsing no código (`int.Parse`, `bool.Parse`, `Uri`, `json.loads`).
- **Secrets Manager (`secretsmanager`)**: `GetSecretValue`, `AddSecretsManager`, `aws-secretsmanager:`. Inspecione DTOs/records/structs ou acessos a dicionário para preservar **exatamente** o schema JSON (case das chaves, tipos numéricos vs. string, estrutura aninhada).
- **DynamoDB (`dynamodb`)**: `TableName`, Partition Key, Sort Key, tipos (`S`/`N`/`B`) e GSIs.
- **S3 (`s3`)**: buckets e objetos fixos lidos no boot (`GetObject`).
- **SQS / SNS / EventBridge (`sqs`, `sns`, `events`)**: filas (identificando `.fifo` e DLQs), tópicos, assinaturas SQS↔SNS e event buses.
- **Dependências externas não-AWS**: PostgreSQL, MySQL, SQL Server, Redis, MongoDB (`Npgsql`, `jdbc:postgresql`, `pgx`, `psycopg`, `StackExchange.Redis`, etc.).

---

## 3. Endereços Host vs. Rede Docker & Sincronização DB ↔ Secret

- **Sincronização obrigatória**: credenciais, host, porta e nome do banco gravados em Secrets Manager/SSM devem corresponder **exatamente** ao banco efetivamente acessível (banco já existente do usuário ou container em `docker-compose.deps.local.yml`).
- **Distinção limpa Host vs. Rede Docker**:
  - Processo rodando no **host** (IDE, `dotnet run`, `mvn spring-boot:run`, `go run`, `python`) → acessa LocalStack e DB via `127.0.0.1:<porta>` (ou `localhost:<porta>`).
  - Processo rodando **dentro de container** (ex.: Lambda executando no LocalStack ou app containerizado) → acessa serviços na rede Docker pelo nome do serviço (`postgres:5432`, `localstack:4566`) ou `host.docker.internal:<porta>` quando o banco está no host.
  - Parametrize via variável/override do ambiente `Local` sem espalhar arquivos duplicados de configuração.

---

## 4. Valores de Chaves (Manual vs. Randômico Contextual)

Apresente apenas as chaves que precisam de valor e pergunte em uma decisão curta se o usuário prefere: **(1) Manual**, **(2) Randômico Contextual** ou **(3) Híbrido**.

| Padrão no Nome da Chave / Contexto no Código | Formato Inferido | Exemplo Contextual Válido |
| :--- | :--- | :--- |
| `*url*`, `*uri*`, `*endpoint*`, `*webhook*` | URL HTTP/HTTPS válida | `http://localhost:8080/mock-api` |
| `*connection*`, `*conn*`, `*dsn*`, `*database_url*` | Connection string compatível com o driver + banco real | `Host=127.0.0.1;Port=5432;Database=app_local;Username=...` |
| `*jwt*`, `*signing_key*`, `*hmac*`, `*encryption_key*` | Chave criptográfica ($\ge 32$ chars) | `<48-chars-hex-ou-base64url>` |
| `*secret*`, `*api_key*`, `*token*`, `*client_secret*` | Token prefixado | `local_sk_<24-alnum>` |
| `*password*`, `*pass*`, `*pwd*` | Senha forte (sincronizada se for DB) | `LclDev#<10-alnum>` |
| `*email*`, `*mail*`, `*sender*` | E-mail válido | `noreply-local@example.local` |
| `*port*`, `*timeout*`, `*ttl*`, `*max*`, `*retry*` | Inteiro coerente | `5432`, `30`, `3` |
| `*enable*`, `*flag*`, `*is_*`, `*use_*`, `*active*` | Booleano | `true` |
| `*uuid*`, `*guid*`, `*tenant_id*`, `*client_id*` | UUID v4 | `f47ac10b-58cc-4372-a567-0e02b2c3d479` |
| `*json*`, `*config*`, `*policy*` ou DTO | JSON respeitando exatamente o contrato do DTO | `{"enabled":true,"maxAttempts":3}` |

---

## 5. Validação Real End-to-End (Critério de Conclusão)

Não declare sucesso apenas porque a fila ficou vazia ou o container subiu:
- **SQS / SNS / EventBridge → Worker/Lambda**: publique mensagem de teste, aguarde/execute o processamento e **confirme o efeito real no banco de dados ou serviço destino** (ex.: `SELECT` no PostgreSQL, `get-item` no DynamoDB, `s3 ls` do arquivo gerado).
- **SSM / Secrets Manager**: confirme no startup da app que os valores do LocalStack foram carregados sem erro de contrato/deserialização.
- **AWS Lambda**: documente sempre a diferença entre **debug direto do handler** (ex.: Mock Lambda Test Tool / SAM Local — invoca a função sem consumir fila) e **consumo real via Event Source Mapping** no LocalStack.
