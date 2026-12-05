export type SkillSection = 'control' | 'scripts' | 'references' | 'assets';

export interface SkillFile {
  /** Relative path inside the skill folder, e.g. "SKILL.md" or "references/dotnet.md" */
  path: string;
  /** File name only */
  name: string;
  /** Group for sidebar navigation */
  section: SkillSection;
  /** Short human description */
  summary: string;
  /** Raw text content */
  content: string;
  /** Line count */
  lines: number;
  /** Byte size */
  bytes: number;
}

const rawModules = import.meta.glob('/skills/localstack-auto-config/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const FILE_SUMMARIES: Record<string, string> = {
  'SKILL.md': 'Painel de controle fail-fast (7 etapas), lstk first, perfil default e relatório em 4 seções',
  'scripts/preflight-check.sh': 'Preflight sanitizado: lstk, perfil default + conflitos, proxy, PEM/validade de CAs, arch e instâncias',
  'scripts/validate-connectivity.sh': 'Validador TLS/proxy no host e container, registry/arch e taxonomia diferencial de erros',
  'references/aws-profile-and-safety.md': 'Reuso do perfil AWS default, guarda fail-closed anti-AWS real e compatibilidade SSO/temporárias',
  'references/runtime-localstack.md': 'Priorização do lstk, licença LOCALSTACK_AUTH_TOKEN oculta, CAs reais, proxy corporativo e volumes',
  'references/discovery-and-values.md': 'Varredura profunda preservando contrato original de Secrets/SSM, host vs. Docker e validação E2E',
  'references/dotnet.md': 'appsettings.Local.json, perfil default nativo, guarda fail-closed e Lambda debug vs. ESM',
  'references/java.md': 'application-local.yml, DefaultCredentialsProvider, guarda fail-closed e Quarkus',
  'references/go.md': '.env.local, LoadDefaultConfig nativo, guarda fail-closed e S3 UsePathStyle',
  'references/python.md': '.env.local, boto3 default profile, guarda fail-closed e S3 path-style',
  'assets/docker-compose.local.yml.tmpl': 'Compose completo (só se lstk ausente): LOCALSTACK_AUTH_TOKEN via env, CA parity e volume persistente',
  'assets/docker-compose.deps.local.yml.tmpl': 'Compose leve apenas para PostgreSQL/Redis quando LocalStack já roda via lstk',
  'assets/lstk.config.toml.tmpl': 'Referência sanitizada para lstk (sem duplicar docker.sock, usando ~ e sem segredos)',
  'assets/init-aws.local.sh.tmpl': 'Seed idempotente fail-closed (checa /_localstack/health, bloqueia AWS real, usa perfil default)',
};

const SECTION_ORDER: Record<SkillSection, number> = {
  control: 0,
  scripts: 1,
  references: 2,
  assets: 3,
};

function classifySection(relPath: string): SkillSection {
  if (relPath === 'SKILL.md') return 'control';
  if (relPath.startsWith('scripts/')) return 'scripts';
  if (relPath.startsWith('references/')) return 'references';
  return 'assets';
}

export const SKILL_PACKAGE_NAME = 'localstack-auto-config';

export const skillFiles: SkillFile[] = Object.entries(rawModules)
  .map(([fullPath, content]) => {
    const relPath = fullPath.replace(/^\/skills\/localstack-auto-config\//, '');
    const name = relPath.split('/').pop() ?? relPath;
    const section = classifySection(relPath);
    const lines = content.split('\n').length;
    const bytes = new TextEncoder().encode(content).length;
    return {
      path: relPath,
      name,
      section,
      summary: FILE_SUMMARIES[relPath] ?? 'Arquivo auxiliar da skill',
      content,
      lines,
      bytes,
    };
  })
  .sort((a, b) => {
    const sectionDiff = SECTION_ORDER[a.section] - SECTION_ORDER[b.section];
    if (sectionDiff !== 0) return sectionDiff;
    return a.path.localeCompare(b.path);
  });

export const SECTION_LABELS: Record<SkillSection, string> = {
  control: 'Painel de Controle',
  scripts: 'Scripts Determinísticos',
  references: 'Referências Sob Demanda',
  assets: 'Templates (Assets)',
};
