# Configuração LocalStack para Python (Perfil `local` + Perfil AWS `default`)

Regras obrigatórias:
- Isole a configuração em `.env.local` (listado no `.gitignore`) e ative o override apenas quando `APP_ENV=local`.
- Reutilize a cadeia nativa do `boto3` (perfil AWS `default` resolve região e credenciais automaticamente). Não substitua por `test`/`test` por padrão.
- **Fail-Closed anti-AWS real**: quando `APP_ENV=local`, exija `AWS_ENDPOINT_URL` explícito apontando para LocalStack e lance `RuntimeError` se ausente ou contiver `amazonaws.com`.

---

## 1. `.env.local`

```bash
APP_ENV=local
AWS_ENDPOINT_URL=http://127.0.0.1:4566
```
> Não copie credenciais ou região já presentes no perfil AWS `default`.

## 2. Factory *Fail-Closed* (`config/aws_local.py`)

```python
import os
from urllib.parse import urlparse
import boto3
from botocore.config import Config

ALLOWED_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "localstack", "host.docker.internal"}


def is_local_env() -> bool:
    return os.getenv("APP_ENV", "").strip().lower() == "local"


def get_aws_client(service_name: str):
    kwargs: dict = {}

    if is_local_env():
        endpoint = os.getenv("AWS_ENDPOINT_URL", "").strip()
        parsed = urlparse(endpoint)
        if (
            parsed.scheme not in ("http", "https")
            or parsed.username is not None
            or parsed.password is not None
            or (parsed.hostname or "").lower() not in ALLOWED_LOCAL_HOSTS
        ):
            raise RuntimeError(
                "APP_ENV=local exige AWS_ENDPOINT_URL apontando para um host local do LocalStack "
                "(fallback para AWS real bloqueado)."
            )
        kwargs["endpoint_url"] = endpoint

        if service_name == "s3":
            kwargs["config"] = Config(s3={"addressing_style": "path"})

        # Somente se o perfil default (ex.: SSO expirado) exigir credencial fictícia no processo local:
        if os.getenv("LOCALSTACK_USE_DUMMY_CREDS", "").lower() == "true":
            kwargs["aws_access_key_id"] = "test"
            kwargs["aws_secret_access_key"] = "test"

    return boto3.client(service_name, **kwargs)
```

## 3. Validação

```bash
pytest
set -a && source .env.local && set +a && python main.py
```
