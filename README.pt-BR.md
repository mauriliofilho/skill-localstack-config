# LocalStack Skill Architect (`localstack-auto-config`)

> **Idioma**: Português (pt-BR) · [English](README.md)

Aplicação web interativa e Skill modular para agentes de IA (`SKILL.md` + scripts, referências e templates) projetada para configurar projetos **.NET**, **Java**, **Go** e **Python** (incluindo monorepos mistos) para rodar localmente com **LocalStack** — priorizando configurações já existentes na máquina (`lstk` e perfil AWS `default`), executando validações antecipadas (*fail-fast*) de conectividade e preservando `dev`, `hom`, `staging` e `prod`.

---

## Visão Geral do Repositório

```text
.
├── README.md                                        # Documentação em inglês
├── README.pt-BR.md                                  # Documentação em português (este arquivo)
├── index.html                                       # Ponto de entrada da aplicação web
├── package.json                                     # Scripts e dependências (Vite + React + Tailwind)
├── vite.config.ts                                   # Configuração do Vite
├── src/                                             # Aplicação web (Explorador da Skill + ZIP + Gerador de Infra)
│   ├── App.tsx                                      # Interface principal: explorador, busca e download do skill.zip
│   ├── main.tsx                                     # Ponto de entrada React
│   ├── index.css                                    # Estilos globais e tema Tailwind v4
│   ├── components/
│   │   └── InfraBuilder.tsx                         # Gerador interativo para Compose (deps/full) e lstk TOML
│   ├── data/
│   │   └── skillFiles.ts                            # Carregamento ao vivo dos arquivos em skills/localstack-auto-config/
│   └── utils/
│       └── zip.ts                                   # Gerador ZIP nativo no navegador para exportar skill.zip
└── skills/
    └── localstack-auto-config/                      # Pacote standalone da Skill (14 arquivos)
        ├── SKILL.md                                 # Painel de controle enxuto (runbook fail-fast em 7 etapas e regras)
        ├── scripts/
        │   ├── preflight-check.sh                   # Preflight sanitizado (Docker, lstk, AWS default, proxy, CAs, arch)
        │   └── validate-connectivity.sh             # Validador TLS, proxy e licença no host, registry e container
        ├── references/
        │   ├── aws-profile-and-safety.md            # Reuso do perfil AWS default e guarda fail-closed anti-AWS real
        │   ├── runtime-localstack.md                # Fluxo lstk-first, LOCALSTACK_AUTH_TOKEN oculto, proxy e CAs
        │   ├── discovery-and-values.md              # Varredura de chaves internas, preservação de contrato e validação E2E
        │   ├── dotnet.md                            # .NET (appsettings.Local.json, IsEnvironment("Local"), Lambda)
        │   ├── java.md                              # Java / Spring Boot / Quarkus (application-local.yml)
        │   ├── go.md                                # Go AWS SDK v2 (.env.local, LoadDefaultConfig)
        │   └── python.md                            # Python boto3 (.env.local, S3 path-style)
        └── assets/
            ├── docker-compose.local.yml.tmpl        # Compose completo do LocalStack (somente se lstk ausente)
            ├── docker-compose.deps.local.yml.tmpl   # Compose leve apenas para deps (Postgres/Redis junto ao lstk)
            ├── lstk.config.toml.tmpl                # Referência sanitizada de configuração do lstk
            └── init-aws.local.sh.tmpl               # Script idempotente e fail-closed de seed local
```

---

## Opção 1: Usando a Aplicação Web (Site Completo)

Use a interface web para inspecionar todos os arquivos da skill, gerar arquivos de configuração do LocalStack/dependências de forma interativa ou baixar o pacote `localstack-auto-config.skill.zip` pronto para importação.

### Pré-requisitos
- **Node.js 20+** (ou **Bun 1.1+**)

### Executar Localmente
```bash
# 1. Instalar dependências
npm install
# ou: bun install

# 2. Iniciar o servidor de desenvolvimento (http://localhost:3000)
npm run dev
```

### Build e Verificação de Tipos
```bash
npm run lint    # Checagem TypeScript (tsc --noEmit)
npm run build   # Build de produção em dist/
```

### Recursos Disponíveis no Site
1. **Pacote da Skill (Explorador)**: Visualize ao vivo todos os 14 arquivos de `skills/localstack-auto-config/`, filtre por nome/regra/conteúdo, copie trechos rapidamente ou baixe arquivos individuais.
2. **Baixar `skill.zip`**: Clique em **Baixar skill.zip** no topo da tela para empacotar toda a pasta `localstack-auto-config/` direto no navegador (preservando permissão executável Unix nos scripts `.sh`).
3. **Gerador Compose / `lstk`**: Na aba **Gerador Compose / lstk**, gere:
   - `docker-compose.deps.local.yml` (somente PostgreSQL/Redis, mantendo o LocalStack gerenciado pelo `lstk`),
   - `docker-compose.local.yml` (Compose completo quando o `lstk` não estiver instalado), ou
   - `lstk.config.local.toml` (referência sanitizada para `lstk` com Artifactory/Docker Hub, tag customizada, serviços e CA bundle).

---

## Opção 2: Instalando APENAS a Skill (Sem Rodar o Site)

Tudo o que o agente de IA precisa está contido em uma única pasta autossuficiente:

```text
skills/localstack-auto-config/
```

Você pode obter essa pasta:
- Clonando este repositório e copiando `skills/localstack-auto-config/`, **ou**
- Clicando em **Baixar skill.zip** no site e extraindo o arquivo.

Para empacotar o `.zip` via terminal:
```bash
cd skills && zip -r ../localstack-auto-config.skill.zip localstack-auto-config/
```

Garanta permissão de execução nos scripts após copiar:
```bash
chmod +x <DIRETORIO_DESTINO>/localstack-auto-config/scripts/*.sh
```

---

### Instalação por Ferramenta / Agente de IA

#### 1. Claude Code
O Claude Code descobre skills automaticamente na pasta do projeto ou na pasta global do usuário:

- **Nível de projeto (compartilhável via Git no repositório alvo)**:
  ```bash
  mkdir -p .claude/skills
  cp -r /caminho/do/repo/skills/localstack-auto-config .claude/skills/
  chmod +x .claude/skills/localstack-auto-config/scripts/*.sh
  ```
- **Nível de usuário (disponível em todos os projetos)**:
  ```bash
  mkdir -p ~/.claude/skills
  cp -r /caminho/do/repo/skills/localstack-auto-config ~/.claude/skills/
  chmod +x ~/.claude/skills/localstack-auto-config/scripts/*.sh
  ```
Reinicie o Claude Code ou abra uma nova sessão e acione `/localstack-auto-config` (ou peça em linguagem natural para configurar o LocalStack).

---

#### 2. GitHub Copilot (VS Code / Copilot Coding Agent / Copilot CLI)
O GitHub Copilot segue o padrão de Agent Skills em `.github/skills/` (e `~/.copilot/skills/` no escopo pessoal):

- **Nível de projeto**:
  ```bash
  mkdir -p .github/skills
  cp -r /caminho/do/repo/skills/localstack-auto-config .github/skills/
  chmod +x .github/skills/localstack-auto-config/scripts/*.sh
  ```
- **Nível de usuário**:
  ```bash
  mkdir -p ~/.copilot/skills
  cp -r /caminho/do/repo/skills/localstack-auto-config ~/.copilot/skills/
  chmod +x ~/.copilot/skills/localstack-auto-config/scripts/*.sh
  ```
*(Opcional)* Em versões mais antigas sem suporte nativo a Agent Skills, referencie `.github/skills/localstack-auto-config/SKILL.md` dentro de `.github/copilot-instructions.md`.

---

#### 3. OpenCode
O OpenCode carrega Agent Skills a partir de `.opencode/skills/` (ou `.agents/skills/`) no projeto e `~/.config/opencode/skills/` no escopo global:

- **Nível de projeto**:
  ```bash
  mkdir -p .opencode/skills
  cp -r /caminho/do/repo/skills/localstack-auto-config .opencode/skills/
  chmod +x .opencode/skills/localstack-auto-config/scripts/*.sh
  ```
- **Nível de usuário (global)**:
  ```bash
  mkdir -p ~/.config/opencode/skills
  cp -r /caminho/do/repo/skills/localstack-auto-config ~/.config/opencode/skills/
  chmod +x ~/.config/opencode/skills/localstack-auto-config/scripts/*.sh
  ```

---

#### 4. Devin
O Devin permite usar a pasta completa no repositório e/ou associá-la a um Playbook/Knowledge:

- **No repositório (recomendado — mantém `scripts/`, `references/` e `assets/` acessíveis)**:
  ```bash
  mkdir -p .agents/skills
  cp -r /caminho/do/repo/skills/localstack-auto-config .agents/skills/
  chmod +x .agents/skills/localstack-auto-config/scripts/*.sh
  ```
  *(Alternativamente, salve em `.devin/skills/localstack-auto-config/`.)*
- **Via Devin Playbook / Knowledge**:
  1. Acesse **Devin → Playbooks** e crie um novo playbook (ex.: `localstack-auto-config`).
  2. Cole o conteúdo de `skills/localstack-auto-config/SKILL.md` como procedimento e aponte o Devin para `.agents/skills/localstack-auto-config/` no repositório para usar os scripts, referências e templates.

---

#### 5. Cursor, Windsurf, OpenAI Codex CLI e Outras Ferramentas
A maioria dos agentes modernos segue o padrão aberto **Agent Skills** (`.agents/skills/`):

| Ferramenta | Caminho no Projeto | Caminho Global (Usuário) |
| :--- | :--- | :--- |
| **Padrão Universal (Agent Skills)** | `.agents/skills/localstack-auto-config/` | `~/.agents/skills/localstack-auto-config/` |
| **Cursor** | `.cursor/skills/localstack-auto-config/` | `~/.cursor/skills/localstack-auto-config/` |
| **Windsurf** | `.windsurf/skills/localstack-auto-config/` | `~/.codeium/windsurf/skills/localstack-auto-config/` |
| **OpenAI Codex CLI** | `.agents/skills/localstack-auto-config/` | `~/.codex/skills/localstack-auto-config/` |

Instalação rápida universal (nível de projeto):
```bash
mkdir -p .agents/skills
cp -r /caminho/do/repo/skills/localstack-auto-config .agents/skills/
chmod +x .agents/skills/localstack-auto-config/scripts/*.sh
```

---

## Como Usar a Skill Após Instalar

Abra seu projeto **.NET**, **Java**, **Go** ou **Python** no agente de IA e peça, por exemplo:

- *"Configure este projeto para rodar localmente com LocalStack."*
- *"Use a skill `localstack-auto-config` para configurar o LocalStack em todos os serviços deste repositório."*

### O Que o Agente Executa (Fluxo Fail-Fast em 7 Etapas)
1. **Preflight (`scripts/preflight-check.sh`)**: Verifica Docker, arquitetura, `lstk` (reutilizando sua config existente quando instalado), perfil AWS `default`, variáveis de proxy, validade PEM dos certificados e instâncias LocalStack já ativas.
2. **Validação do Perfil AWS `default`**: Reutiliza a cadeia nativa dos SDKs/CLI sem copiar credenciais e alerta conflitos com variáveis de ambiente.
3. **Validação de Proxy e TLS no Host**: Testa a cadeia HTTPS real no host sem usar `--insecure`.
4. **Validação do Registry e Arquitetura**: Confirma acesso à imagem/tag configurada e compatibilidade de arquitetura.
5. **Validação no Container (Proxy, TLS e Licença)**: Verifica proxy, correspondência do CA montado e `LOCALSTACK_AUTH_TOKEN` em container efêmero (pedindo credenciais apenas via entrada oculta no terminal quando necessário).
6. **Saúde do LocalStack**: Reutiliza instância saudável já ativa ou inicia via `lstk` / Compose.
7. **Varredura, Seed e Config `Local`**: Mapeia recursos AWS e chaves internas de SSM/Secrets (perguntando se deseja preencher manualmente ou gerar valores randômicos contextuais), cria `localstack/init-aws.local.sh` idempotente e *fail-closed*, configura perfis isolados `Local` (`appsettings.Local.json`, `application-local.yml`, `.env.local`) e valida o comportamento real no banco ou serviço de destino.

---

## Boas Práticas de Segurança
- **Nunca versione segredos**: `LOCALSTACK_AUTH_TOKEN` e credenciais de proxy devem ficar apenas em sessão oculta no terminal, keychain do sistema ou config pessoal do `lstk` — nunca no Git.
- **Proteção *fail-closed* contra AWS real**: As configs `Local` e o `init-aws.local.sh` bloqueiam endpoints vazios ou externos, impedindo chamadas acidentais para a AWS real.
- **Sem contorno de TLS**: Falhas de certificado são diagnosticadas e corrigidas com CA bundle válido, sem `--insecure` ou `verify=false`.
