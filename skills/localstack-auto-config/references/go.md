# Configuração LocalStack para Go (Perfil `local` + Perfil AWS `default`)

Regras obrigatórias:
- Isole a configuração em `.env.local` (listado no `.gitignore`) e ative o override apenas quando `APP_ENV=local`.
- Reutilize a cadeia nativa `config.LoadDefaultConfig` (perfil AWS `default` resolve região e credenciais automaticamente). Não substitua por `test`/`test` por padrão.
- **Fail-Closed anti-AWS real**: quando `APP_ENV=local`, exija `AWS_ENDPOINT_URL` apontando para o LocalStack e retorne erro se vazio ou se contiver `amazonaws.com`.

---

## 1. `.env.local`

```bash
APP_ENV=local
AWS_ENDPOINT_URL=http://127.0.0.1:4566
```
> Não copie `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` nem `AWS_DEFAULT_REGION` se o perfil `default` já os fornece.

## 2. Loader *Fail-Closed* (`internal/config/aws_local.go`)

```go
package config

import (
	"context"
	"errors"
	"net/url"
	"os"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

func IsLocalEnv() bool {
	return strings.EqualFold(os.Getenv("APP_ENV"), "local")
}

func validateLocalEndpoint(raw string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil {
		return "", errors.New("APP_ENV=local exige AWS_ENDPOINT_URL válido apontando para LocalStack")
	}
	switch strings.ToLower(u.Hostname()) {
	case "localhost", "127.0.0.1", "::1", "localstack", "host.docker.internal":
		return u.String(), nil
	default:
		return "", errors.New("APP_ENV=local bloqueou host não-local (fallback para AWS real impedido)")
	}
}

func LoadAWSConfig(ctx context.Context) (aws.Config, error) {
	var opts []func(*config.LoadOptions) error

	if IsLocalEnv() {
		endpoint, err := validateLocalEndpoint(os.Getenv("AWS_ENDPOINT_URL"))
		if err != nil {
			return aws.Config{}, err
		}
		opts = append(opts, config.WithBaseEndpoint(endpoint))

		// Somente se o perfil default (ex.: SSO expirado) exigir credencial fictícia no processo local:
		if strings.EqualFold(os.Getenv("LOCALSTACK_USE_DUMMY_CREDS"), "true") {
			opts = append(opts, config.WithCredentialsProvider(
				credentials.NewStaticCredentialsProvider("test", "test", ""),
			))
		}
	}

	return config.LoadDefaultConfig(ctx, opts...)
}

func NewS3Client(cfg aws.Config) *s3.Client {
	return s3.NewFromConfig(cfg, func(o *s3.Options) {
		if IsLocalEnv() {
			o.UsePathStyle = true
		}
	})
}
```

## 3. Validação

```bash
go test ./...
set -a && source .env.local && set +a && go run ./cmd/app
```
