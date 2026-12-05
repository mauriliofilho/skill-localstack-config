# Configuração LocalStack para .NET (Perfil `Local` + Perfil AWS `default`)

Regras obrigatórias:
- Nunca altere `appsettings.json`, `appsettings.Development.json`, `appsettings.Staging.json` ou `appsettings.Production.json`.
- Use sempre o ambiente **`Local`** (`appsettings.Local.json` + `IsEnvironment("Local")`, **nunca** `IsDevelopment()`).
- Reutilize a cadeia nativa do perfil AWS `default` (não fixe `BasicAWSCredentials("test","test")` por padrão).
- **Fail-Closed anti-AWS real**: no ambiente `Local`, se `ServiceURL`/`AWS_ENDPOINT_URL` estiver ausente ou apontar para AWS real, lance exceção imediatamente no startup.

---

## 1. `appsettings.Local.json`

Mantenha mínimo, preservando os nomes de seções/chaves originais da aplicação:
```json
{
  "AWS": {
    "Profile": "default",
    "ServiceURL": "http://127.0.0.1:4566",
    "UseHttp": true
  }
}
```
> Não copie `Region` nem credenciais do `~/.aws/*` se o perfil `default` já os define; o SDK resolve nativamente.

## 2. Perfil `"Local"` em `Properties/launchSettings.json`

Adicione sem remover perfis existentes e **sem** sobrescrever credenciais do perfil `default`:
```json
"Local": {
  "commandName": "Project",
  "dotnetRunMessages": true,
  "applicationUrl": "http://localhost:5000",
  "environmentVariables": {
    "ASPNETCORE_ENVIRONMENT": "Local",
    "DOTNET_ENVIRONMENT": "Local",
    "AWS_ENDPOINT_URL": "http://127.0.0.1:4566"
  }
}
```

## 3. Wiring Fail-Closed no `Program.cs`

```csharp
var isLocal = builder.Environment.IsEnvironment("Local");
var awsOptions = builder.Configuration.GetAWSOptions();

if (isLocal)
{
    var localstackUrl = builder.Configuration["AWS:ServiceURL"]
        ?? Environment.GetEnvironmentVariable("AWS_ENDPOINT_URL");

    var allowedHosts = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        { "localhost", "127.0.0.1", "::1", "localstack", "host.docker.internal" };

    if (!Uri.TryCreate(localstackUrl, UriKind.Absolute, out var endpointUri) ||
        (endpointUri.Scheme != Uri.UriSchemeHttp && endpointUri.Scheme != Uri.UriSchemeHttps) ||
        !string.IsNullOrEmpty(endpointUri.UserInfo) ||
        !allowedHosts.Contains(endpointUri.Host))
    {
        throw new InvalidOperationException(
            "Ambiente Local exige AWS:ServiceURL ou AWS_ENDPOINT_URL apontando para um host local permitido do LocalStack (fallback para AWS real bloqueado).");
    }

    awsOptions.DefaultClientConfig.ServiceURL = endpointUri.ToString();
    awsOptions.DefaultClientConfig.UseHttp = endpointUri.Scheme == Uri.UriSchemeHttp;

    // Somente se o perfil `default` usar SSO expirado que bloqueie o SDK localmente
    // (explicar o motivo ao usuário; nunca alterar ~/.aws/*):
    if (string.Equals(Environment.GetEnvironmentVariable("LOCALSTACK_USE_DUMMY_CREDS"), "true", StringComparison.OrdinalIgnoreCase))
    {
        awsOptions.Credentials = new Amazon.Runtime.BasicAWSCredentials("test", "test");
    }
}

builder.Services.AddDefaultAWSOptions(awsOptions);

// Se a aplicação usa S3, habilite ForcePathStyle apenas no ambiente Local:
if (isLocal)
{
    builder.Services.AddAWSService<IAmazonS3>(new Amazon.Extensions.NETCore.Setup.AWSOptions
    {
        Profile = awsOptions.Profile,
        Region = awsOptions.Region,
        Credentials = awsOptions.Credentials,
        DefaultClientConfig =
        {
            ServiceURL = awsOptions.DefaultClientConfig.ServiceURL,
            UseHttp = awsOptions.DefaultClientConfig.UseHttp,
            ForcePathStyle = true
        }
    });
}
else
{
    builder.Services.AddAWSService<IAmazonS3>();
}
```

## 4. AWS Lambda em .NET (Debug Direto vs. Event Source Mapping)

Quando detectar `Amazon.Lambda.Core` / `Amazon.Lambda.SQSEvents`:
- **Debug direto do handler** (`dotnet-lambda-test-tool`): invoca o método handler diretamente com um JSON de evento — **não** faz polling na fila SQS nem cria Event Source Mapping. Gere payload de exemplo apenas se útil e explique essa limitação claramente.
- **Consumo real de fila (Event Source Mapping)**: exige empacotar/publicar a função no LocalStack (`lambda create-function` + `lambda create-event-source-mapping`) e validar o efeito final no **banco de dados ou serviço destino** (não apenas fila vazia).
- Em ambos os casos, se o handler rodar em container do LocalStack acessando PostgreSQL no host ou na rede Docker, diferencie o host do banco (`host.docker.internal` / nome do serviço) do acesso direto pelo host (`127.0.0.1`).

## 5. Validação

```bash
dotnet test
dotnet run --launch-profile Local
```
