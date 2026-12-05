# Configuração LocalStack para Java / Kotlin (Perfil `local` + Perfil AWS `default`)

Regras obrigatórias:
- Nunca altere `application.yml`, `application-dev.yml`, `application-hom.yml` ou `application-prod.yml`.
- Isole tudo sob `@Profile("local")` e `application-local.yml` (ou `application-local.properties`).
- Reutilize a cadeia nativa `DefaultCredentialsProvider` / `DefaultAwsRegionProviderChain` (perfil `default`); não substitua automaticamente por `test`/`test`.
- **Fail-Closed anti-AWS real**: no perfil `local`, exija `AWS_ENDPOINT_URL` / `spring.cloud.aws.endpoint` apontando para LocalStack e falhe no boot caso ausente ou aponte para `amazonaws.com`.

---

## 1. Spring Boot + Spring Cloud AWS 3.x (`src/main/resources/application-local.yml`)

```yaml
spring:
  config:
    activate:
      on-profile: local
  cloud:
    aws:
      endpoint: ${AWS_ENDPOINT_URL:http://127.0.0.1:4566}
      s3:
        endpoint: ${AWS_ENDPOINT_URL:http://127.0.0.1:4566}
        path-style-access-enabled: true
      sqs:
        endpoint: ${AWS_ENDPOINT_URL:http://127.0.0.1:4566}
      sns:
        endpoint: ${AWS_ENDPOINT_URL:http://127.0.0.1:4566}
      dynamodb:
        endpoint: ${AWS_ENDPOINT_URL:http://127.0.0.1:4566}
      parameterstore:
        endpoint: ${AWS_ENDPOINT_URL:http://127.0.0.1:4566}
      secretsmanager:
        endpoint: ${AWS_ENDPOINT_URL:http://127.0.0.1:4566}
```
> Região e credenciais são resolvidas nativamente pelo perfil `default` do AWS SDK. Inclua apenas os serviços efetivamente usados pelo projeto.

## 2. Beans Explícitos com Guarda *Fail-Closed* (AWS SDK Java v2)

```java
@Configuration
@Profile("local")
public class LocalStackAwsConfig {

    private final URI localstackUri;
    private final AwsCredentialsProvider credentialsProvider;

    public LocalStackAwsConfig(
        @Value("${spring.cloud.aws.endpoint:${AWS_ENDPOINT_URL:}}") String endpoint
    ) {
        if (endpoint == null || endpoint.isBlank()) {
            throw new IllegalStateException(
                "Perfil 'local' exige endpoint LocalStack explícito (fallback para AWS real bloqueado)."
            );
        }
        URI parsed = URI.create(endpoint.trim());
        Set<String> allowedHosts = Set.of("localhost", "127.0.0.1", "::1", "localstack", "host.docker.internal");
        boolean validScheme = "http".equalsIgnoreCase(parsed.getScheme()) || "https".equalsIgnoreCase(parsed.getScheme());
        if (!validScheme || parsed.getUserInfo() != null || parsed.getHost() == null || !allowedHosts.contains(parsed.getHost().toLowerCase())) {
            throw new IllegalStateException(
                "Perfil 'local' aceita apenas hosts locais do LocalStack (endpoint rejeitado)."
            );
        }
        this.localstackUri = parsed;

        // Reutiliza o perfil default nativo; credencial fictícia somente se explicitamente necessária no processo local
        boolean useDummy = "true".equalsIgnoreCase(System.getenv("LOCALSTACK_USE_DUMMY_CREDS"));
        this.credentialsProvider = useDummy
            ? StaticCredentialsProvider.create(AwsBasicCredentials.create("test", "test"))
            : DefaultCredentialsProvider.create();
    }

    @Bean
    public S3Client s3Client() {
        return S3Client.builder()
            .endpointOverride(localstackUri)
            .credentialsProvider(credentialsProvider)
            .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build())
            .build();
    }
}
```

## 3. Quarkus (`application-local.properties`)

```properties
%local.quarkus.s3.endpoint-override=${AWS_ENDPOINT_URL:http://127.0.0.1:4566}
%local.quarkus.s3.path-style-access=true
%local.quarkus.s3.aws.credentials.type=default
```

## 4. Validação

```bash
SPRING_PROFILES_ACTIVE=local ./mvnw test
SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run
```
