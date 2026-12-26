import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookmarkPlus,
  CheckCircle2,
  Code2,
  Download,
  FileJson2,
  FileText,
  FolderArchive,
  GitCompareArrows,
  Layers,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ActivityRecord,
  AppSettings,
  ArchivedDocument,
  BUILTIN_PRESETS,
  DEFAULT_EXTRACT_OPTIONS,
  DEFAULT_SETTINGS,
  ExtractOptions,
  PruningLevel,
  RulePreset,
  WorkspaceTab,
} from './types/archive';
import {
  archiveHtmlDocument,
  exportBatchArchiveZip,
  exportDocumentJson,
  exportDocumentMarkdown,
} from './lib/archiverEngine';
import { checkLocalServiceHealth, extractViaLocalService } from './lib/bridgeClient';
import { SAMPLE_WEBPAGES, SampleWebpage } from './lib/sampleWebpages';
import { SettingsModal } from './components/SettingsModal';
import { PasteHtmlModal } from './components/PasteHtmlModal';
import { MarkdownPreview } from './components/MarkdownPreview';
import { StructuredDataView } from './components/StructuredDataView';
import { DiffCompareView } from './components/DiffCompareView';

const STORAGE_PRESETS_KEY = 'superai_webarchive_custom_presets_v1';
const STORAGE_SETTINGS_KEY = 'superai_webarchive_settings_v1';

function loadSavedCustomPresets(): RulePreset[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RulePreset[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSavedSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      localServiceUrl: typeof parsed.localServiceUrl === 'string' ? parsed.localServiceUrl : '',
      modelBaseUrl: typeof parsed.modelBaseUrl === 'string' ? parsed.modelBaseUrl : '',
      modelApiKey: typeof parsed.modelApiKey === 'string' ? parsed.modelApiKey : '',
      modelName: typeof parsed.modelName === 'string' ? parsed.modelName : '',
      defaultSourceUrl: typeof parsed.defaultSourceUrl === 'string' ? parsed.defaultSourceUrl : '',
      preferLocalPythonService: Boolean(parsed.preferLocalPythonService),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export default function App() {
  // Initial library is strictly empty — zero pre-seeded fake data
  const [documents, setDocuments] = useState<ArchivedDocument[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('markdown');
  const [options, setOptions] = useState<ExtractOptions>({ ...DEFAULT_EXTRACT_OPTIONS });
  const [customPresets, setCustomPresets] = useState<RulePreset[]>(() => loadSavedCustomPresets());
  const [activePresetId, setActivePresetId] = useState<string>('preset-article');
  const [newPresetName, setNewPresetName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => loadSavedSettings());
  const [localServiceConnected, setLocalServiceConnected] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isExportingBatch, setIsExportingBatch] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sampleIndexRef = useRef(0);

  const allPresets = useMemo(
    () => [...BUILTIN_PRESETS, ...customPresets],
    [customPresets]
  );

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) || null,
    [documents, activeDocId]
  );

  const allTags = useMemo(() => {
    const freq = new Map<string, number>();
    documents.forEach((doc) => {
      doc.structured.tags.forEach((tag) => {
        freq.set(tag, (freq.get(tag) || 0) + 1);
      });
    });
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([t]) => t);
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (selectedTag && !doc.structured.tags.includes(selectedTag)) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        doc.title,
        doc.sourceUrl,
        doc.markdown,
        doc.structured.summary,
        doc.structured.tags.join(' '),
        Object.values(doc.structured.customFields).join(' '),
        doc.structured.links.map((l) => `${l.text} ${l.href}`).join(' '),
      ]
        .join('\n')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [documents, searchQuery, selectedTag]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(customPresets));
    } catch {
      // Ignore storage quota errors
    }
  }, [customPresets]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const pushActivity = (doc: ArchivedDocument, action: string) => {
    const record: ActivityRecord = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      docId: doc.id,
      title: doc.title,
      action,
      reductionPercent: doc.stats.noiseReductionPercent,
      timestamp: new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      engine: doc.engineUsed,
    };
    setActivities((prev) => [record, ...prev].slice(0, 15));
  };

  const processHtmlInput = async (params: {
    rawInput: string;
    sourceUrl?: string;
    titleOverride?: string;
    fileName?: string;
    opts?: ExtractOptions;
    existingId?: string;
    actionLabel: string;
  }): Promise<ArchivedDocument> => {
    const usedOpts = params.opts || options;
    const resolvedUrl =
      (params.sourceUrl || '').trim() ||
      settings.defaultSourceUrl.trim() ||
      'https://example.com/guide';

    let archived: ArchivedDocument | null = null;
    if (settings.preferLocalPythonService) {
      archived = await extractViaLocalService({
        baseUrl: settings.localServiceUrl,
        html: params.rawInput,
        sourceUrl: resolvedUrl,
        titleOverride: params.titleOverride,
        fileName: params.fileName,
        options: usedOpts,
        existingId: params.existingId,
      });
      setLocalServiceConnected(Boolean(archived));
    }

    if (!archived) {
      archived = archiveHtmlDocument({
        rawInput: params.rawInput,
        sourceUrl: resolvedUrl,
        titleOverride: params.titleOverride,
        fileName: params.fileName,
        options: usedOpts,
        existingId: params.existingId,
      });
    }

    setDocuments((prev) => {
      if (params.existingId) {
        return prev.map((d) => (d.id === params.existingId ? archived! : d));
      }
      return [archived!, ...prev];
    });
    setActiveDocId(archived.id);
    pushActivity(archived, params.actionLabel);
    return archived;
  };

  const handleLoadSample = async (sample?: SampleWebpage) => {
    const picked =
      sample || SAMPLE_WEBPAGES[sampleIndexRef.current % SAMPLE_WEBPAGES.length];
    if (!sample) {
      sampleIndexRef.current += 1;
    }
    const archived = await processHtmlInput({
      rawInput: picked.html,
      sourceUrl: picked.sourceUrl,
      fileName: picked.fileName,
      actionLabel: '载入示例网页',
    });
    showToast(`已载入并净化《${archived.title}》（去噪率 ${archived.stats.noiseReductionPercent}%）`);
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) =>
      /\.(html?|mhtml)$/i.test(f.name) || f.type.includes('html')
    );
    if (list.length === 0) {
      showToast('请选择 .html、.htm 或 .mhtml 格式的本地网页快照文件');
      return;
    }
    for (const file of list) {
      const content = await file.text();
      await processHtmlInput({
        rawInput: content,
        fileName: file.name,
        sourceUrl: settings.defaultSourceUrl.trim() || `https://example.com/${encodeURIComponent(file.name)}`,
        actionLabel: '导入本地快照',
      });
    }
    showToast(`已成功导入并净化 ${list.length} 份本地网页快照`);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  };

  const handleReprocessActive = async (nextOptions?: ExtractOptions) => {
    const used = nextOptions || options;
    if (!activeDoc) return;
    const updated = await processHtmlInput({
      rawInput: activeDoc.rawHtml,
      sourceUrl: activeDoc.sourceUrl,
      titleOverride: activeDoc.title,
      fileName: activeDoc.fileName,
      opts: used,
      existingId: activeDoc.id,
      actionLabel: '重新净化正文',
    });
    showToast(`已按新规则更新归档（去噪率 ${updated.stats.noiseReductionPercent}%）`);
  };

  const handleUpdateSchemaFields = async (nextFields: string[]) => {
    const nextOpts: ExtractOptions = { ...options, schemaFields: nextFields };
    setOptions(nextOpts);
    if (activeDoc) {
      await handleReprocessActive(nextOpts);
    }
  };

  const handleApplyPreset = async (preset: RulePreset) => {
    setActivePresetId(preset.id);
    const cloned: ExtractOptions = {
      ...preset.options,
      schemaFields: [...preset.options.schemaFields],
    };
    setOptions(cloned);
    if (activeDoc) {
      await handleReprocessActive(cloned);
    }
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPresetName.trim();
    if (!name) return;
    const created: RulePreset = {
      id: `preset-custom-${Date.now()}`,
      name,
      description: `自定义规则（${options.schemaFields.length} 个提取字段）`,
      builtin: false,
      options: {
        ...options,
        schemaFields: [...options.schemaFields],
      },
    };
    setCustomPresets((prev) => [...prev, created]);
    setActivePresetId(created.id);
    setNewPresetName('');
    showToast(`已保存归档预设「${name}」`);
  };

  const handleDeletePreset = (id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
    if (activePresetId === id) {
      setActivePresetId('preset-article');
    }
    showToast('已删除自定义预设');
  };

  const handleDeleteDocument = (id: string) => {
    setDocuments((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeDocId === id) {
        setActiveDocId(next[0]?.id || null);
      }
      return next;
    });
    showToast('已从知识库移除该归档文档');
  };

  const handleRenameActiveTitle = (nextTitle: string) => {
    if (!activeDoc) return;
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === activeDoc.id
          ? {
              ...d,
              title: nextTitle,
              structured: { ...d.structured, title: nextTitle },
            }
          : d
      )
    );
  };

  const handleBatchExport = async () => {
    if (documents.length === 0 || isExportingBatch) return;
    setIsExportingBatch(true);
    try {
      const target = filteredDocuments.length > 0 ? filteredDocuments : documents;
      await exportBatchArchiveZip(target);
      showToast(`已导出 ${target.length} 篇归档文档为 ZIP 知识包`);
    } finally {
      setIsExportingBatch(false);
    }
  };

  const handleTestLocalService = async (url: string) => {
    const res = await checkLocalServiceHealth(url);
    setLocalServiceConnected(res.connected);
    return res;
  };

  return (
    <div
      className="flex h-screen flex-col overflow-hidden bg-white text-[#0F172A]"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragActive) setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={handleDrop}
    >
      {/* Hidden multi-file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".html,.htm,.mhtml"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            void handleFilesSelected(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Navigation Command Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-white px-4">
        <div className="flex items-center gap-3">
          <img
            src="./superai-icon.svg"
            alt="SuperAI 网页归档通"
            className="h-8 w-8 shrink-0 rounded-lg"
          />
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-[#0F172A]">
                SuperAI 网页归档通
              </h1>
              <span className="hidden rounded border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10px] font-medium text-[#475569] sm:inline-block">
                离线知识库版
              </span>
            </div>
            <p className="text-[11px] text-[#94A3B8]">网页快照净化与结构化归档工作台</p>
          </div>
        </div>

        {/* Center View Switcher */}
        <nav
          aria-label="工作台视图"
          className="hidden items-center rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-0.5 md:flex"
        >
          {(
            [
              { id: 'markdown', label: '正文归档', icon: FileText },
              { id: 'structured', label: '结构化数据', icon: FileJson2 },
              { id: 'diff', label: '净化对比', icon: GitCompareArrows },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <div
            title="所有网页快照均在本机完成解析，不发起外网请求"
            className="hidden items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-medium text-[#16A34A] xl:flex"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
            {localServiceConnected ? '本机解析服务已连接' : '纯本地离线安全'}
          </div>

          <button
            type="button"
            onClick={() => setPasteModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F9FAFB]"
          >
            <Code2 className="h-3.5 w-3.5" />
            粘贴源码
          </button>

          <button
            type="button"
            onClick={() => void handleLoadSample()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
          >
            <Sparkles className="h-3.5 w-3.5" />
            载入示例网页
          </button>

          <button
            type="button"
            onClick={() => void handleBatchExport()}
            disabled={documents.length === 0 || isExportingBatch}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FolderArchive className="h-3.5 w-3.5" />
            {isExportingBatch ? '打包中...' : '批量归档包'}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="打开设置"
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white p-1.5 text-[#475569] transition-colors hover:bg-[#F9FAFB] hover:text-[#0F172A]"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main 3-Pane Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar: Import + Multi-Document Archive Library */}
        <aside className="flex w-72 shrink-0 flex-col border-r border-[#E5E7EB] bg-[#F9FAFB]">
          {/* Compact Dropzone */}
          <div className="border-b border-[#E5E7EB] p-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`flex w-full items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs font-medium transition-colors ${
                dragActive
                  ? 'border-[#0F172A] bg-white text-[#0F172A]'
                  : 'border-[#D1D5DB] bg-white text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              拖入或选择 .html / .mhtml 快照
            </button>
          </div>

          {/* Search & Tag Filter */}
          <div className="border-b border-[#E5E7EB] p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="全文检索归档知识库..."
                aria-label="全文检索归档知识库"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white py-1.5 pl-8 pr-7 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="清空搜索"
                  className="absolute right-2 top-2 text-[#94A3B8] hover:text-[#0F172A]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {allTags.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1">
                {allTags.map((tag) => {
                  const selected = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTag(selected ? null : tag)}
                      className={`rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                        selected
                          ? 'border-[#0F172A] bg-[#0F172A] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#475569] hover:border-[#94A3B8]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Archive Library Header */}
          <div className="flex items-center justify-between px-3.5 py-2 text-[11px] font-medium text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <Archive className="h-3.5 w-3.5" />
              归档知识库（{filteredDocuments.length}/{documents.length}）
            </span>
            {selectedTag && (
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                className="text-[#0F172A] underline"
              >
                清除筛选
              </button>
            )}
          </div>

          {/* Document List */}
          <div className="flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
            {documents.length === 0 ? (
              <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-white p-4 text-center">
                <p className="text-xs font-medium text-[#0F172A]">知识库为空</p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
                  支持拖入本地保存的网页快照、粘贴源码，或点击“载入示例网页”立即体验。
                </p>
              </div>
            ) : filteredDocuments.length === 0 ? (
              <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-white p-4 text-center text-xs text-[#94A3B8]">
                未找到匹配「{searchQuery}」的归档文档
              </div>
            ) : (
              filteredDocuments.map((doc) => {
                const isSelected = doc.id === activeDocId;
                return (
                  <div
                    key={doc.id}
                    onClick={() => setActiveDocId(doc.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveDocId(doc.id);
                      }
                    }}
                    className={`group cursor-pointer rounded-xl border p-3 transition-colors ${
                      isSelected
                        ? 'border-[#0F172A] bg-[#0F172A] text-white'
                        : 'border-[#E5E7EB] bg-white text-[#0F172A] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="line-clamp-2 text-xs font-semibold leading-5">
                        {doc.title}
                      </div>
                      <button
                        type="button"
                        aria-label={`删除 ${doc.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteDocument(doc.id);
                        }}
                        className={`shrink-0 rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 ${
                          isSelected
                            ? 'text-white/70 hover:bg-white/10 hover:text-white'
                            : 'text-[#94A3B8] hover:bg-[#F3F4F6] hover:text-[#0F172A]'
                        }`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <div
                      className={`mt-1.5 flex items-center justify-between text-[11px] ${
                        isSelected ? 'text-white/75' : 'text-[#475569]'
                      }`}
                    >
                      <span>{doc.stats.wordCount} 字 · {doc.structured.tables.length} 表</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                          isSelected
                            ? 'bg-white/15 text-white'
                            : 'bg-[#F0FDF4] text-[#16A34A]'
                        }`}
                      >
                        去噪 {doc.stats.noiseReductionPercent}%
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Center Main Stage */}
        <main className="flex min-w-0 flex-1 flex-col bg-white">
          {!activeDoc ? (
            /* Elegant Empty Onboarding State */
            <div className="flex flex-1 items-center justify-center overflow-y-auto p-8">
              <div className="w-full max-w-2xl">
                <div className="text-center">
                  <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB]">
                    <img
                      src="./superai-icon.svg"
                      alt="SuperAI 网页归档通"
                      className="h-8 w-8 rounded-lg"
                    />
                  </div>
                  <h2 className="text-xl font-semibold tracking-tight text-[#0F172A]">
                    开始你的第一次离线网页归档
                  </h2>
                  <p className="mt-2 text-sm text-[#475569]">
                    自动剥离广告、导航与脚本噪声，将网页快照转化为带文档头的干净 Markdown 与结构化 JSON 知识条目
                  </p>
                </div>

                {/* Large Dropzone */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`mt-6 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                    dragActive
                      ? 'border-[#0F172A] bg-[#F9FAFB]'
                      : 'border-[#E5E7EB] bg-[#F9FAFB]/60 hover:border-[#0F172A] hover:bg-[#F9FAFB]'
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#0F172A]">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-[#0F172A]">
                    将本地 .html / .htm / .mhtml 网页快照拖放到此处
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    支持单文件或批量多文件导入 · 100% 本地离线解析，无外网传输
                  </p>
                </div>

                {/* Primary Action Buttons */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleLoadSample(SAMPLE_WEBPAGES[0])}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
                  >
                    <Sparkles className="h-4 w-4" />
                    一键载入示例网页
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasteModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F9FAFB]"
                  >
                    <Code2 className="h-4 w-4" />
                    粘贴网页 HTML 源码
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F9FAFB] hover:text-[#0F172A]"
                  >
                    <Upload className="h-4 w-4" />
                    选择本地文件
                  </button>
                </div>

                {/* Selectable Sample Cards */}
                <div className="mt-7 border-t border-[#E5E7EB] pt-5">
                  <div className="mb-3 text-center text-xs font-medium text-[#94A3B8]">
                    或选择以下内置示例快照快速体验净化与提取效果
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {SAMPLE_WEBPAGES.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => void handleLoadSample(sample)}
                        className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 text-left transition-colors hover:border-[#0F172A] hover:bg-[#F9FAFB]"
                      >
                        <span className="inline-block rounded border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10px] font-medium text-[#475569]">
                          {sample.category}
                        </span>
                        <div className="mt-2 text-xs font-semibold text-[#0F172A]">
                          {sample.label}
                        </div>
                        <div className="mt-1 truncate font-mono text-[10px] text-[#94A3B8]">
                          {sample.fileName}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Active Document Workspace */
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-5 py-3">
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    value={activeDoc.title}
                    onChange={(e) => handleRenameActiveTitle(e.target.value)}
                    aria-label="归档文档标题"
                    className="w-full truncate bg-transparent text-base font-semibold text-[#0F172A] focus:outline-none"
                  />
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                    <span className="truncate font-mono text-[11px] text-[#94A3B8]">
                      {activeDoc.sourceUrl}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[11px] font-medium text-[#16A34A]">
                      <CheckCircle2 className="h-3 w-3" />
                      去噪率 {activeDoc.stats.noiseReductionPercent}%
                    </span>
                    <span className="text-[11px] text-[#94A3B8]">
                      已剔除 {activeDoc.stats.removedNodes} 处冗余节点
                    </span>
                  </div>
                </div>

                {/* Mobile View Tabs */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => exportDocumentMarkdown(activeDoc)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F9FAFB]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    导出 .md
                  </button>
                  <button
                    type="button"
                    onClick={() => exportDocumentJson(activeDoc)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                  >
                    <FileJson2 className="h-3.5 w-3.5" />
                    导出 .json
                  </button>
                </div>
              </div>

              {/* Mobile tab bar */}
              <div className="flex border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-1.5 md:hidden">
                {(
                  [
                    { id: 'markdown', label: '正文归档' },
                    { id: 'structured', label: '结构化数据' },
                    { id: 'diff', label: '净化对比' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 rounded-md py-1 text-xs font-medium ${
                      activeTab === tab.id ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="min-h-0 flex-1 overflow-hidden">
                {activeTab === 'markdown' && <MarkdownPreview doc={activeDoc} />}
                {activeTab === 'structured' && (
                  <StructuredDataView
                    doc={activeDoc}
                    onUpdateSchemaFields={(fields) => void handleUpdateSchemaFields(fields)}
                  />
                )}
                {activeTab === 'diff' && <DiffCompareView doc={activeDoc} />}
              </div>
            </>
          )}
        </main>

        {/* Right Inspector Panel: Pruning Rules, Presets & Activity Log */}
        <aside className="hidden w-76 shrink-0 flex-col border-l border-[#E5E7EB] bg-[#F9FAFB] lg:flex xl:w-80">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              净化规则与预设模板
            </div>
            <button
              type="button"
              disabled={!activeDoc}
              onClick={() => void handleReprocessActive()}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F3F4F6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RefreshCw className="h-3 w-3" />
              重新净化
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            {/* Presets */}
            <section>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                <Layers className="h-3.5 w-3.5" />
                归档规则预设
              </div>
              <div className="space-y-1.5">
                {allPresets.map((preset) => {
                  const selected = activePresetId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      onClick={() => void handleApplyPreset(preset)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          void handleApplyPreset(preset);
                        }
                      }}
                      className={`group flex cursor-pointer items-start justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-[#0F172A] bg-[#0F172A] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#0F172A] hover:border-[#94A3B8]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{preset.name}</div>
                        <div
                          className={`mt-0.5 line-clamp-2 text-[11px] ${
                            selected ? 'text-white/75' : 'text-[#475569]'
                          }`}
                        >
                          {preset.description}
                        </div>
                      </div>
                      {!preset.builtin && (
                        <button
                          type="button"
                          aria-label={`删除预设 ${preset.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePreset(preset.id);
                          }}
                          className={`shrink-0 rounded p-1 ${
                            selected
                              ? 'text-white/70 hover:text-white'
                              : 'text-[#94A3B8] hover:text-[#0F172A]'
                          }`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSavePreset} className="mt-2.5 flex gap-1.5">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="将当前规则存为新预设..."
                  className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="保存预设"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F3F4F6]"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  保存
                </button>
              </form>
            </section>

            {/* Pruning Switches */}
            <section className="border-t border-[#E5E7EB] pt-4">
              <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                正文净化选项
              </div>
              <div className="space-y-2">
                {(
                  [
                    { key: 'pruneNoise', label: '启用智能正文去噪' },
                    { key: 'removeNavFooter', label: '剔除顶部导航与页脚' },
                    { key: 'removeAdsSidebar', label: '剔除侧栏、广告与评论' },
                    { key: 'includeFrontmatter', label: '输出 YAML 文档头信息' },
                    { key: 'includeLinks', label: '保留正文超链接' },
                    { key: 'includeImages', label: '保留图片说明标记' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#0F172A]"
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={options[item.key]}
                      onChange={(e) =>
                        setOptions((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="h-3.5 w-3.5 accent-[#0F172A]"
                    />
                  </label>
                ))}
              </div>

              <div className="mt-3">
                <div className="mb-1.5 text-xs font-medium text-[#475569]">净化严格度</div>
                <div className="grid grid-cols-3 rounded-lg border border-[#E5E7EB] bg-white p-0.5">
                  {(
                    [
                      { id: 'relaxed', label: '宽松' },
                      { id: 'balanced', label: '均衡' },
                      { id: 'strict', label: '极致' },
                    ] as Array<{ id: PruningLevel; label: string }>
                  ).map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setOptions((prev) => ({ ...prev, pruningLevel: lvl.id }))}
                      className={`rounded-md py-1 text-xs font-medium transition-colors ${
                        options.pruningLevel === lvl.id
                          ? 'bg-[#0F172A] text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Activity Log */}
            <section className="border-t border-[#E5E7EB] pt-4">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                <span>本次归档记录</span>
                <span className="font-mono text-[#94A3B8]">{activities.length}</span>
              </div>
              {activities.length === 0 ? (
                <div className="rounded-lg border border-[#E5E7EB] bg-white p-3 text-xs text-[#94A3B8]">
                  尚无处理记录。导入网页快照或载入示例网页后，将在此展示净化日志。
                </div>
              ) : (
                <div className="space-y-1.5">
                  {activities.map((act) => (
                    <div
                      key={act.id}
                      className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-[#0F172A]">{act.title}</span>
                        <span className="shrink-0 font-mono text-[10px] text-[#16A34A]">
                          -{act.reductionPercent}%
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#94A3B8]">
                        <span>{act.action}</span>
                        <span className="font-mono">{act.timestamp}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="flex items-center justify-between border-t border-[#E5E7EB] bg-white px-4 py-2.5 text-[11px] text-[#475569]">
            <span className="inline-flex items-center gap-1 text-[#16A34A]">
              <ShieldCheck className="h-3.5 w-3.5" />
              本地离线处理 · 0 外链
            </span>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="text-[#475569] underline hover:text-[#0F172A]"
            >
              开源声明
            </button>
          </div>
        </aside>
      </div>

      {/* Toast feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-full border border-[#0F172A] bg-[#0F172A] px-4 py-2 text-xs font-medium text-white shadow-md"
        >
          {toast}
        </div>
      )}

      {/* Modals */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={(next) => {
          setSettings(next);
          showToast('工作台设置已保存');
        }}
        onTestLocalService={handleTestLocalService}
      />

      <PasteHtmlModal
        open={pasteModalOpen}
        defaultSourceUrl={settings.defaultSourceUrl}
        onClose={() => setPasteModalOpen(false)}
        onSubmit={({ html, sourceUrl, title }) => {
          void processHtmlInput({
            rawInput: html,
            sourceUrl,
            titleOverride: title,
            actionLabel: '粘贴源码归档',
          }).then((doc) => {
            showToast(`已净化归档《${doc.title}》（去噪率 ${doc.stats.noiseReductionPercent}%）`);
          });
        }}
      />
    </div>
  );
}
