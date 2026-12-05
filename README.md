# LocalStack Skill Architect (`localstack-auto-config`)

> **Language**: English · [Português (pt-BR)](README.pt-BR.md)

An interactive web app and modular AI Agent Skill (`SKILL.md` + scripts, references, and templates) designed to configure **.NET**, **Java**, **Go**, and **Python** projects (including multi-stack monorepos) to run locally with **LocalStack**—prioritizing existing machine setups (`lstk` and AWS `default` profile), running fail-fast connectivity checks, and keeping `dev`, `hom`, `staging`, and `prod` untouched.

---

## Repository Overview

```text
.
├── README.md                                        # Project & installation guide (this file)
├── index.html                                       # Web app entry point
├── package.json                                     # Scripts & dependencies (Vite + React + Tailwind)
├── vite.config.ts                                   # Vite configuration
├── src/                                             # Web app (Skill Explorer + ZIP exporter + Infra Builder)
│   ├── App.tsx                                      # Main UI: file explorer, live search, skill.zip download
│   ├── main.tsx                                     # React entry point
│   ├── index.css                                    # Global styles & Tailwind v4 theme
│   ├── components/
│   │   └── InfraBuilder.tsx                         # Interactive generator for Compose (deps/full) & lstk TOML
│   ├── data/
│   │   └── skillFiles.ts                            # Live loader for all files under skills/localstack-auto-config/
│   └── utils/
│       └── zip.ts                                   # Dependency-free browser ZIP builder for skill.zip
└── skills/
    └── localstack-auto-config/                      # Standalone AI Agent Skill package (14 files)
        ├── SKILL.md                                 # Lean control plane (7-step fail-fast runbook & rules)
        ├── scripts/
        │   ├── preflight-check.sh                   # Sanitised preflight (Docker, lstk, AWS default, proxy, CAs, arch)
        │   └── validate-connectivity.sh             # Host/registry/container TLS, proxy & licensing validator
        ├── references/
        │   ├── aws-profile-and-safety.md            # AWS default profile reuse & fail-closed anti-real-AWS guard
        │   ├── runtime-localstack.md                # lstk-first flow, hidden LOCALSTACK_AUTH_TOKEN, proxy & CA checks
        │   ├── discovery-and-values.md              # Deep resource/inner-key scan, contract preservation & E2E check
        │   ├── dotnet.md                            # .NET (appsettings.Local.json, IsEnvironment("Local"), Lambda)
        │   ├── java.md                              # Java / Spring Boot / Quarkus (application-local.yml)
        │   ├── go.md                                # Go AWS SDK v2 (.env.local, LoadDefaultConfig)
        │   └── python.md                            # Python boto3 (.env.local, path-style S3)
        └── assets/
            ├── docker-compose.local.yml.tmpl        # Full LocalStack Compose (only when lstk is absent)
            ├── docker-compose.deps.local.yml.tmpl   # Auxiliary deps Compose (Postgres/Redis alongside lstk)
            ├── lstk.config.toml.tmpl                # Sanitised lstk reference config
            └── init-aws.local.sh.tmpl               # Idempotent fail-closed local AWS seed script
```

---

## Option 1: Using the Web App (Full Site)

Use the web interface to browse every file in the skill package, generate LocalStack/dependency configuration files interactively, or download a ready-to-import `localstack-auto-config.skill.zip` bundle.

### Prerequisites
- **Node.js 20+** (or **Bun 1.1+**)

### Run Locally
```bash
# 1. Install dependencies
npm install
# or: bun install

# 2. Start the development server (http://localhost:3000)
npm run dev
```

### Build & Type-Check
```bash
npm run lint    # TypeScript check (tsc --noEmit)
npm run build   # Production build to dist/
```

### What You Can Do in the Web App
1. **Pacote da Skill (Skill Explorer)**: Inspect all 14 files in `skills/localstack-auto-config/` live, filter by filename/rule/keyword, copy any file, or download individual files.
2. **Baixar `skill.zip`**: Click the top-right **Baixar skill.zip** button to package the entire `localstack-auto-config/` folder (preserving Unix executable permissions on `.sh` scripts) directly in the browser.
3. **Gerador Compose / `lstk`**: Switch to the **Gerador Compose / lstk** tab to generate:
   - `docker-compose.deps.local.yml` (PostgreSQL/Redis only, when `lstk` manages LocalStack),
   - `docker-compose.local.yml` (full LocalStack Compose when `lstk` is not installed), or
   - `lstk.config.local.toml` (sanitised `lstk` reference with Artifactory/Docker Hub, custom tags, services, and CA bundle).

---

## Option 2: Installing ONLY the Skill (Without Running the Web App)

Everything an AI coding agent needs lives inside a single self-contained folder:

```text
skills/localstack-auto-config/
```

You can obtain this folder either by:
- Cloning this repository and copying `skills/localstack-auto-config/`, **or**
- Clicking **Baixar skill.zip** in the web app and unzipping it.

To create the `.zip` archive from the terminal:
```bash
cd skills && zip -r ../localstack-auto-config.skill.zip localstack-auto-config/
```

Ensure helper scripts remain executable after copying:
```bash
chmod +x <TARGET_SKILL_DIR>/localstack-auto-config/scripts/*.sh
```

---

### Install by AI Coding Agent

#### 1. Claude Code
Claude Code automatically discovers skills placed in either your project or your personal home directory:

- **Project-level (shared via Git in your target repo)**:
  ```bash
  mkdir -p .claude/skills
  cp -r /path/to/repo/skills/localstack-auto-config .claude/skills/
  chmod +x .claude/skills/localstack-auto-config/scripts/*.sh
  ```
- **User-level (available across all your projects)**:
  ```bash
  mkdir -p ~/.claude/skills
  cp -r /path/to/repo/skills/localstack-auto-config ~/.claude/skills/
  chmod +x ~/.claude/skills/localstack-auto-config/scripts/*.sh
  ```
Restart Claude Code or start a new session and invoke `/localstack-auto-config` (or ask in natural language to configure LocalStack).

---

#### 2. GitHub Copilot (VS Code / Copilot Coding Agent / Copilot CLI)
GitHub Copilot supports the Agent Skills directory convention in `.github/skills/` (and personal `~/.copilot/skills/`):

- **Project-level**:
  ```bash
  mkdir -p .github/skills
  cp -r /path/to/repo/skills/localstack-auto-config .github/skills/
  chmod +x .github/skills/localstack-auto-config/scripts/*.sh
  ```
- **User-level**:
  ```bash
  mkdir -p ~/.copilot/skills
  cp -r /path/to/repo/skills/localstack-auto-config ~/.copilot/skills/
  chmod +x ~/.copilot/skills/localstack-auto-config/scripts/*.sh
  ```
*(Optional)* If you use an older Copilot setup without Agent Skills enabled, reference `.github/skills/localstack-auto-config/SKILL.md` inside `.github/copilot-instructions.md`.

---

#### 3. OpenCode
OpenCode loads Agent Skills from `.opencode/skills/` (or `.agents/skills/`) at project scope and `~/.config/opencode/skills/` at global scope:

- **Project-level**:
  ```bash
  mkdir -p .opencode/skills
  cp -r /path/to/repo/skills/localstack-auto-config .opencode/skills/
  chmod +x .opencode/skills/localstack-auto-config/scripts/*.sh
  ```
- **User-level (global)**:
  ```bash
  mkdir -p ~/.config/opencode/skills
  cp -r /path/to/repo/skills/localstack-auto-config ~/.config/opencode/skills/
  chmod +x ~/.config/opencode/skills/localstack-auto-config/scripts/*.sh
  ```

---

#### 4. Devin
Devin supports both repository-scoped skill folders and Playbooks/Knowledge:

- **Repository-scoped (recommended — preserves `scripts/`, `references/`, and `assets/`)**:
  ```bash
  mkdir -p .agents/skills
  cp -r /path/to/repo/skills/localstack-auto-config .agents/skills/
  chmod +x .agents/skills/localstack-auto-config/scripts/*.sh
  ```
  *(Alternatively, commit under `.devin/skills/localstack-auto-config/`.)*
- **Devin Playbook / Knowledge**:
  1. Open **Devin → Playbooks** and create a new playbook (e.g., `localstack-auto-config`).
  2. Paste the contents of `skills/localstack-auto-config/SKILL.md` as the playbook procedure and point Devin to `.agents/skills/localstack-auto-config/` in the repository for `scripts/`, `references/`, and `assets/`.

---

#### 5. Cursor, Windsurf, OpenAI Codex CLI & Other Agent Skills Tools
Most modern agents follow the cross-tool **Agent Skills** standard (`.agents/skills/`):

| Tool | Project Path | Global / User Path |
| :--- | :--- | :--- |
| **Universal (Agent Skills standard)** | `.agents/skills/localstack-auto-config/` | `~/.agents/skills/localstack-auto-config/` |
| **Cursor** | `.cursor/skills/localstack-auto-config/` | `~/.cursor/skills/localstack-auto-config/` |
| **Windsurf** | `.windsurf/skills/localstack-auto-config/` | `~/.codeium/windsurf/skills/localstack-auto-config/` |
| **OpenAI Codex CLI** | `.agents/skills/localstack-auto-config/` | `~/.codex/skills/localstack-auto-config/` |

Quick universal install (project-level):
```bash
mkdir -p .agents/skills
cp -r /path/to/repo/skills/localstack-auto-config .agents/skills/
chmod +x .agents/skills/localstack-auto-config/scripts/*.sh
```

---

## How to Use the Skill Once Installed

Open your target **.NET**, **Java**, **Go**, or **Python** repository with your AI agent and ask, for example:

- *"Configure este projeto para rodar localmente com LocalStack."*
- *"Use the `localstack-auto-config` skill to set up LocalStack for all services in this repo."*

### What the Agent Will Do (7-Step Fail-Fast Flow)
1. **Preflight (`scripts/preflight-check.sh`)**: Checks Docker, architecture, `lstk` (reusing your existing config if installed), AWS `default` profile, proxy variables, PEM certificate validity, and any running LocalStack instance.
2. **AWS Profile Validation**: Uses the native `default` profile chain without copying credentials and flags any overriding environment variables.
3. **Host TLS & Proxy Validation**: Tests real HTTPS/CA chain on the host without `--insecure`.
4. **Registry & Architecture Check**: Confirms access to the configured LocalStack image/tag and host architecture match.
5. **Container TLS, Proxy & License Check**: Verifies proxy, CA mount parity, and `LOCALSTACK_AUTH_TOKEN` inside an ephemeral container (prompting via hidden terminal input only when needed).
6. **LocalStack Health Check**: Reuses a healthy running instance or starts LocalStack via `lstk` / Compose.
7. **Deep Scan, Seed & `Local` App Config**: Maps AWS resources and inner SSM/Secrets keys (asking once for manual vs. context-aware random values), generates an idempotent fail-closed `localstack/init-aws.local.sh`, creates isolated `Local` configs (`appsettings.Local.json`, `application-local.yml`, `.env.local`), and validates end-to-end behavior in the destination service/database.

---

## Security Notes
- **Never commit secrets**: `LOCALSTACK_AUTH_TOKEN` and proxy credentials must stay in hidden terminal sessions, system keychains, or personal `lstk` configs—never in Git.
- **Fail-closed local guard**: Generated `Local` configs and `init-aws.local.sh` reject empty or non-local endpoints (blocking accidental calls to real AWS).
- **No TLS bypasses**: Certificate issues are diagnosed and fixed with valid CA bundles rather than `--insecure` or `verify=false`.
