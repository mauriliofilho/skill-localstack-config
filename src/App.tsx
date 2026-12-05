/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText, FolderOpen, Search, Terminal } from 'lucide-react';
import {
  SECTION_LABELS,
  SKILL_PACKAGE_NAME,
  skillFiles,
  type SkillFile,
  type SkillSection,
} from './data/skillFiles';
import { buildZipBlob, triggerBlobDownload } from './utils/zip';
import { InfraBuilder } from './components/InfraBuilder';

type WorkspaceTab = 'explorer' | 'builder';

const SECTIONS: SkillSection[] = ['control', 'scripts', 'references', 'assets'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('explorer');
  const [selectedPath, setSelectedPath] = useState<string>(
    skillFiles[0]?.path ?? 'SKILL.md'
  );
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return skillFiles;
    return skillFiles.filter(
      (f) =>
        f.path.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        f.content.toLowerCase().includes(q)
    );
  }, [query]);

  const activeFile: SkillFile | undefined =
    skillFiles.find((f) => f.path === selectedPath) ?? filteredFiles[0];

  const skillMdFile = skillFiles.find((f) => f.path === 'SKILL.md');
  const totalBytes = useMemo(
    () => skillFiles.reduce((sum, f) => sum + f.bytes, 0),
    []
  );

  const handleDownloadZip = () => {
    const zipBlob = buildZipBlob(
      skillFiles.map((f) => ({
        path: `${SKILL_PACKAGE_NAME}/${f.path}`,
        content: f.content,
      }))
    );
    triggerBlobDownload(zipBlob, `${SKILL_PACKAGE_NAME}.skill.zip`);
  };

  const handleDownloadSingleFile = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], {
      type: 'text/plain;charset=utf-8',
    });
    triggerBlobDownload(blob, activeFile.name);
  };

  const handleCopyFile = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const renderSectionIcon = (section: SkillSection) => {
    if (section === 'scripts') return <Terminal className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    if (section === 'assets') return <FileCode2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    if (section === 'references') return <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    return <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
      <header className="h-14 border-b border-slate-800 bg-slate-950/95 px-6 flex items-center justify-between gap-8 shrink-0">
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            LocalStack Skill Architect
          </span>
          <span className="text-slate-600" aria-hidden="true">/</span>
          <span className="font-mono text-xs text-slate-400 truncate">
            {activeTab === 'explorer'
              ? `${SKILL_PACKAGE_NAME}/${activeFile?.path ?? ''}`
              : 'gerador-infra-local'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Baixar skill.zip
        </button>
      </header>

      {/* Sub-toolbar with mode switch + quiet unboxed metadata */}
      <div className="border-b border-slate-800 bg-slate-900/40 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-md">
          <button
            type="button"
            onClick={() => setActiveTab('explorer')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'explorer'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Pacote da Skill
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('builder')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'builder'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Gerador Compose / lstk
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
          <span>{skillFiles.length} arquivos</span>
          <span aria-hidden="true">·</span>
          <span>SKILL.md: {skillMdFile?.lines ?? 0} linhas</span>
          <span aria-hidden="true">·</span>
          <span>{formatBytes(totalBytes)}</span>
          <span aria-hidden="true">·</span>
          <span>.NET / Java / Go / Python</span>
        </div>
      </div>

      {/* Main Content */}
      {activeTab === 'builder' ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6">
          <InfraBuilder />
        </main>
      ) : (
        <div className="flex-1 flex min-h-0">
          {/* Sidebar Navigation (272px) */}
          <aside className="w-72 border-r border-slate-800 bg-slate-900/30 flex flex-col shrink-0">
            <div className="p-3 border-b border-slate-800">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filtrar arquivos ou regras..."
                  aria-label="Filtrar arquivos da skill"
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-md text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-5">
              {filteredFiles.length === 0 ? (
                <div className="text-xs text-slate-400 px-2 py-6 text-center space-y-2">
                  <p>Nenhum arquivo encontrado para &ldquo;{query}&rdquo;.</p>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="text-indigo-400 hover:text-indigo-300 font-medium"
                  >
                    Limpar filtro
                  </button>
                </div>
              ) : (
                SECTIONS.map((section) => {
                  const filesInSection = filteredFiles.filter(
                    (f) => f.section === section
                  );
                  if (filesInSection.length === 0) return null;
                  return (
                    <div key={section} className="space-y-1">
                      <div className="px-2 pb-1 text-xs font-medium text-slate-500 flex items-center justify-between">
                        <span>{SECTION_LABELS[section]}</span>
                        <span className="font-mono tabular-nums text-[11px]">
                          {filesInSection.length}
                        </span>
                      </div>
                      {filesInSection.map((file) => {
                        const isSelected = activeFile?.path === file.path;
                        return (
                          <button
                            key={file.path}
                            type="button"
                            onClick={() => setSelectedPath(file.path)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-left transition-colors ${
                              isSelected
                                ? 'bg-indigo-600/15 text-slate-100 border border-indigo-500/40'
                                : 'text-slate-300 hover:bg-slate-800/60 border border-transparent'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              {renderSectionIcon(file.section)}
                              <span className="text-xs font-mono truncate">
                                {file.name}
                              </span>
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                              {file.lines}L
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </nav>
          </aside>

          {/* File Viewport */}
          <main className="flex-1 min-w-0 flex flex-col bg-slate-950">
            {activeFile ? (
              <>
                <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h1 className="text-base font-mono font-semibold text-slate-100 truncate">
                      {activeFile.path}
                    </h1>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {activeFile.summary}
                      <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {activeFile.lines} linhas · {formatBytes(activeFile.bytes)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyFile}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      {copied ? (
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
                      onClick={handleDownloadSingleFile}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 border border-slate-700 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Baixar arquivo
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto p-6">
                  <div className="border border-slate-800 rounded-lg bg-slate-900/40 overflow-hidden">
                    <pre className="p-5 text-xs font-mono text-slate-200 leading-relaxed overflow-x-auto">
                      <code>{activeFile.content}</code>
                    </pre>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
                Selecione um arquivo da skill para visualizar.
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
