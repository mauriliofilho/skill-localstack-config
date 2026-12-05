import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { triggerBlobDownload } from '../utils/zip';

const ALL_SERVICES = [
  's3',
  'sqs',
  'sns',
  'dynamodb',
  'ssm',
  'secretsmanager',
  'lambda',
  'events',
  'kms',
  'ses',
] as const;

type RuntimeMode = 'deps' | 'compose' | 'lstk';
type RegistryPreset = 'artifactory' | 'dockerhub';

const ARTIFACTORY_IMAGE =
  'docker-remotes.artifactory.prod.aws.cloud.ihf/localstack/localstack-pro';
const DOCKERHUB_IMAGE = 'localstack/localstack';

export function InfraBuilder() {
  const [runtime, setRuntime] = useState<RuntimeMode>('deps');
  const [registry, setRegistry] = useState<RegistryPreset>('artifactory');
  const [customImage, setCustomImage] = useState(ARTIFACTORY_IMAGE);
  const [tag, setTag] = useState('2026.10');
  const [port, setPort] = useState('4566');
  const [includeCaBundle, setIncludeCaBundle] = useState(true);
  const [includePostgres, setIncludePostgres] = useState(true);
  const [includeRedis, setIncludeRedis] = useState(false);
  const [selectedServices, setSelectedServices] = useState<string[]>([
    's3',
    'sqs',
    'ssm',
    'secretsmanager',
  ]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleRegistryChange = (preset: RegistryPreset) => {
    setRegistry(preset);
    setCustomImage(preset === 'artifactory' ? ARTIFACTORY_IMAGE : DOCKERHUB_IMAGE);
  };

  const toggleService = (service: string) => {
    setSelectedServices((prev) =>
      prev.includes(service)
        ? prev.length > 1
          ? prev.filter((item) => item !== service)
          : prev
        : [...prev, service]
    );
  };

  const servicesCsv = selectedServices.join(',');
  const sanitizeToken = (value: string, pattern: RegExp, fallback: string) => {
    const cleaned = value.trim().replace(pattern, '');
    return cleaned || fallback;
  };
  const effectiveImage = sanitizeToken(
    customImage,
    /[^A-Za-z0-9._/-]/g,
    ARTIFACTORY_IMAGE
  );
  const effectiveTag = sanitizeToken(tag, /[^A-Za-z0-9._-]/g, 'latest');
  const parsedPort = Number.parseInt(port.replace(/[^0-9]/g, ''), 10);
  const effectivePort =
    Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
      ? String(parsedPort)
      : '4566';

  const generatedConfig = useMemo(() => {
    if (runtime === 'deps') {
      const pgBlock = includePostgres
        ? `  postgres:
    container_name: "\${POSTGRES_DOCKER_NAME:-postgres-local}"
    image: "\${POSTGRES_IMAGE:-postgres:16-alpine}"
    ports:
      - "127.0.0.1:\${LOCAL_PG_PORT:-5432}:5432"
    environment:
      - POSTGRES_USER=\${LOCAL_PG_USER:-local_user}
      - POSTGRES_PASSWORD=\${LOCAL_PG_PASSWORD:-local_pass}
      - POSTGRES_DB=\${LOCAL_PG_DB:-app_local}
    volumes:
      - postgres_local_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${LOCAL_PG_USER:-local_user} -d \${LOCAL_PG_DB:-app_local}"]
      interval: 5s
      timeout: 5s
      retries: 5`
        : '';

      const redisBlock = includeRedis
        ? `  redis:
    container_name: "\${REDIS_DOCKER_NAME:-redis-local}"
    image: "\${REDIS_IMAGE:-redis:7-alpine}"
    ports:
      - "127.0.0.1:\${LOCAL_REDIS_PORT:-6379}:6379"
    volumes:
      - redis_local_data:/data`
        : '';

      const blocks = [pgBlock, redisBlock].filter(Boolean).join('\n\n');
      const volumes = [
        includePostgres ? '  postgres_local_data:' : '',
        includeRedis ? '  redis_local_data:' : '',
      ]
        .filter(Boolean)
        .join('\n');

      return {
        filename: 'docker-compose.deps.local.yml',
        subtitle: 'Somente dependências auxiliares · LocalStack segue gerenciado pelo lstk',
        content: `# Dependências auxiliares locais (sem segunda instância do LocalStack).
# Parada normal sem perder dados: docker compose -f docker-compose.deps.local.yml stop

services:
${blocks || '  # Selecione ao menos uma dependência (PostgreSQL ou Redis) ao lado.'}
${volumes ? `\nvolumes:\n${volumes}\n` : ''}`,
      };
    }

    if (runtime === 'compose') {
      const caEnv = includeCaBundle
        ? `      - HTTPS_PROXY=\${HTTPS_PROXY:-}
      - HTTP_PROXY=\${HTTP_PROXY:-}
      - REQUESTS_CA_BUNDLE=/usr/local/share/ca-certificates/ca_bundle.crt
      - CURL_CA_BUNDLE=/usr/local/share/ca-certificates/ca_bundle.crt
      - SSL_CERT_FILE=/usr/local/share/ca-certificates/ca_bundle.crt`
        : '';
      const caVolume = includeCaBundle
        ? `\n      - "\${LOCAL_CA_BUNDLE_PATH:-~/.aws/ca_bundle.crt}:/usr/local/share/ca-certificates/ca_bundle.crt:ro"`
        : '';

      return {
        filename: 'docker-compose.local.yml',
        subtitle: 'Usar apenas quando lstk não estiver instalado · token e proxy via env',
        content: `# Use somente quando lstk não estiver instalado na máquina.
# Exporte LOCALSTACK_AUTH_TOKEN na sessão antes de subir (nunca versione segredos).

services:
  localstack:
    container_name: "\${LOCALSTACK_DOCKER_NAME:-localstack-local}"
    image: "\${LOCALSTACK_IMAGE:-${effectiveImage}}:\${LOCALSTACK_TAG:-${effectiveTag}}"
    ports:
      - "127.0.0.1:\${LOCALSTACK_PORT:-${effectivePort}}:4566"
      - "127.0.0.1:4510-4559:4510-4559"
    environment:
      - SERVICES=${servicesCsv}
      - LOCALSTACK_AUTH_TOKEN=\${LOCALSTACK_AUTH_TOKEN:-}
      - LOCALSTACK_APP_INSPECTOR=1
      - PERSISTENCE=1
      - DEBUG=\${DEBUG:-0}
      - DOCKER_HOST=unix:///var/run/docker.sock
      - NO_PROXY=\${NO_PROXY:-localhost,127.0.0.1,localstack}
      - no_proxy=\${no_proxy:-localhost,127.0.0.1,localstack}${caEnv ? `\n${caEnv}` : ''}
    volumes:
      - localstack_local_data:/var/lib/localstack
      - "/var/run/docker.sock:/var/run/docker.sock"
      - "./localstack/init-aws.local.sh:/etc/localstack/init/ready.d/init-aws.local.sh:ro"${caVolume}
    healthcheck:
      test: ["CMD", "curl", "-sf", "--noproxy", "*", "http://localhost:4566/_localstack/health"]
      interval: 10s
      timeout: 5s
      retries: 5

volumes:
  localstack_local_data:
`,
      };
    }

    const caVolLine = includeCaBundle
      ? `  "~/.aws/ca_bundle.crt:/usr/local/share/ca-certificates/ca_bundle.crt:ro",\n`
      : '';
    const caEnvBlock = includeCaBundle
      ? `REQUESTS_CA_BUNDLE = "/usr/local/share/ca-certificates/ca_bundle.crt"
CURL_CA_BUNDLE = "/usr/local/share/ca-certificates/ca_bundle.crt"
SSL_CERT_FILE = "/usr/local/share/ca-certificates/ca_bundle.crt"
# Preencha apenas na config pessoal de 'lstk config path' (nunca no Git):
# https_proxy = "http://<USUARIO>:<SENHA_URL_ENCODED>@proxynew.itau:8080"\n`
      : '';

    return {
      filename: 'lstk.config.local.toml',
      subtitle: 'Referência sanitizada · nunca sobrescrever config pessoal sem autorização',
      content: `# Localize sua configuração ativa com 'lstk config path' e valide a versão com 'lstk --version'.
# Apenas UM bloco [[containers]] pode estar ativo por vez; NÃO monte docker.sock manualmente.

[[containers]]
type = "aws"
tag  = "${effectiveTag}"
port = "${effectivePort}"
container_name = "LocalStack-CLI"
image = "${effectiveImage}"
env = ["local"]
volumes = [
${caVolLine}]

[env.local]
LOCALSTACK_APP_INSPECTOR = "1"
PERSISTENCE = "1"
SERVICES = "${servicesCsv}"
NO_PROXY = "localhost,127.0.0.1"
no_proxy = "localhost,127.0.0.1"
${caEnvBlock}`,
    };
  }, [
    runtime,
    effectiveImage,
    effectiveTag,
    effectivePort,
    servicesCsv,
    includeCaBundle,
    includePostgres,
    includeRedis,
  ]);

  const copyContent = async () => {
    await navigator.clipboard.writeText(generatedConfig.content);
    setCopiedKey(generatedConfig.filename);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const downloadContent = () => {
    const blob = new Blob([generatedConfig.content], {
      type: 'text/plain;charset=utf-8',
    });
    triggerBlobDownload(blob, generatedConfig.filename);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 border border-slate-800 bg-slate-900/60 rounded-lg p-5 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Parâmetros da Infraestrutura Local
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Prioriza lstk existente e perfil AWS default, sem credenciais hardcoded.
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-300">
            Modo de Geração
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setRuntime('deps')}
              className={`px-2 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                runtime === 'deps'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Só Deps (lstk)
            </button>
            <button
              type="button"
              onClick={() => setRuntime('compose')}
              className={`px-2 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                runtime === 'compose'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Compose Full
            </button>
            <button
              type="button"
              onClick={() => setRuntime('lstk')}
              className={`px-2 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                runtime === 'lstk'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Ref. lstk
            </button>
          </div>
        </div>

        {runtime === 'deps' ? (
          <div className="space-y-2.5 pt-2 border-t border-slate-800">
            <p className="text-xs text-slate-400">
              Use este modo quando o LocalStack já estiver rodando via <code className="font-mono text-slate-300">lstk</code>.
            </p>
            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includePostgres}
                onChange={(e) => setIncludePostgres(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
              />
              <span>Incluir PostgreSQL 16 (volume persistente)</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeRedis}
                onChange={(e) => setIncludeRedis(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
              />
              <span>Incluir Redis 7 (volume persistente)</span>
            </label>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Registry da Imagem
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-md">
                <button
                  type="button"
                  onClick={() => handleRegistryChange('artifactory')}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    registry === 'artifactory'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Artifactory Corporativo
                </button>
                <button
                  type="button"
                  onClick={() => handleRegistryChange('dockerhub')}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    registry === 'dockerhub'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Docker Hub
                </button>
              </div>
              <input
                type="text"
                value={customImage}
                onChange={(e) => setCustomImage(e.target.value)}
                aria-label="Imagem Docker sem tag"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-950 border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="ls-tag" className="block text-xs font-medium text-slate-300">
                  Tag / Versão
                </label>
                <input
                  id="ls-tag"
                  type="text"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  placeholder="latest"
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-950 border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ls-port" className="block text-xs font-medium text-slate-300">
                  Porta Host
                </label>
                <input
                  id="ls-port"
                  type="text"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-950 border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Serviços AWS Ativos</span>
                <span className="font-mono tabular-nums text-slate-400">
                  {selectedServices.length} selecionados
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {ALL_SERVICES.map((svc) => {
                  const active = selectedServices.includes(svc);
                  return (
                    <button
                      key={svc}
                      type="button"
                      onClick={() => toggleService(svc)}
                      className={`px-2.5 py-1.5 text-xs font-mono rounded border text-left transition-colors ${
                        active
                          ? 'bg-indigo-600/20 border-indigo-500/60 text-indigo-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {svc}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-800">
              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCaBundle}
                  onChange={(e) => setIncludeCaBundle(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                />
                <span>Montar CA Bundle validado (~/.aws/ca_bundle.crt)</span>
              </label>
            </div>
          </>
        )}
      </section>

      <section className="lg:col-span-7 border border-slate-800 bg-slate-900/60 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-slate-800 bg-slate-900">
          <div className="min-w-0">
            <div className="text-sm font-mono font-medium text-slate-100 truncate">
              {generatedConfig.filename}
            </div>
            <div className="text-xs text-slate-400">
              {generatedConfig.subtitle}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyContent}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {copiedKey === generatedConfig.filename ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copiar
                </>
              )}
            </button>
            <button
              type="button"
              onClick={downloadContent}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar arquivo
            </button>
          </div>
        </div>
        <pre className="p-4 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed max-h-[540px] overflow-y-auto bg-slate-950/80">
          <code>{generatedConfig.content}</code>
        </pre>
      </section>
    </div>
  );
}
