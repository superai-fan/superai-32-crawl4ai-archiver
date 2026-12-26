export type PruningLevel = 'relaxed' | 'balanced' | 'strict';

export type WorkspaceTab = 'markdown' | 'structured' | 'diff';

export interface ExtractOptions {
  pruneNoise: boolean;
  removeNavFooter: boolean;
  removeAdsSidebar: boolean;
  includeFrontmatter: boolean;
  includeImages: boolean;
  includeLinks: boolean;
  pruningLevel: PruningLevel;
  schemaFields: string[];
}

export interface ArchiveHeading {
  level: number;
  text: string;
}

export interface ArchiveTable {
  headers: string[];
  rows: string[][];
}

export interface ArchiveLink {
  text: string;
  href: string;
}

export interface ArchiveImage {
  alt: string;
  src: string;
}

export interface ArchiveCodeBlock {
  language: string;
  code: string;
}

export interface RemovedSample {
  tag: string;
  reason: string;
  preview: string;
}

export interface ArchiveStats {
  rawChars: number;
  cleanChars: number;
  noiseReductionRatio: number;
  noiseReductionPercent: number;
  wordCount: number;
  estimatedTokens: number;
  readingMinutes: number;
  removedNodes: number;
  removedBreakdown: Record<string, number>;
  removedSamples: RemovedSample[];
}

export interface StructuredKnowledge {
  title: string;
  sourceUrl: string;
  summary: string;
  author: string;
  tags: string[];
  keyPoints: string[];
  headings: ArchiveHeading[];
  tables: ArchiveTable[];
  links: ArchiveLink[];
  images: ArchiveImage[];
  codeBlocks: ArchiveCodeBlock[];
  customFields: Record<string, string>;
}

export interface ArchivedDocument {
  id: string;
  title: string;
  sourceUrl: string;
  fileName?: string;
  archivedAt: string;
  rawHtml: string;
  rawPlainText: string;
  markdown: string;
  bodyMarkdown: string;
  structured: StructuredKnowledge;
  stats: ArchiveStats;
  options: ExtractOptions;
  engineUsed: 'browser_offline' | 'local_python_service';
}

export interface RulePreset {
  id: string;
  name: string;
  description: string;
  builtin?: boolean;
  options: ExtractOptions;
}

export interface ActivityRecord {
  id: string;
  docId: string;
  title: string;
  action: string;
  reductionPercent: number;
  timestamp: string;
  engine: 'browser_offline' | 'local_python_service';
}

export interface AppSettings {
  localServiceUrl: string;
  modelBaseUrl: string;
  modelApiKey: string;
  modelName: string;
  defaultSourceUrl: string;
  preferLocalPythonService: boolean;
}

export const DEFAULT_EXTRACT_OPTIONS: ExtractOptions = {
  pruneNoise: true,
  removeNavFooter: true,
  removeAdsSidebar: true,
  includeFrontmatter: true,
  includeImages: true,
  includeLinks: true,
  pruningLevel: 'balanced',
  schemaFields: ['核心主题', '目标读者', '关键结论', '版本或日期'],
};

export const DEFAULT_SETTINGS: AppSettings = {
  localServiceUrl: '',
  modelBaseUrl: '',
  modelApiKey: '',
  modelName: '',
  defaultSourceUrl: '',
  preferLocalPythonService: false,
};

export const BUILTIN_PRESETS: RulePreset[] = [
  {
    id: 'preset-article',
    name: '通用文章归档',
    description: '保留正文段落、标题层级、代码块、表格与链接，剔除导航页脚与广告栏。',
    builtin: true,
    options: {
      pruneNoise: true,
      removeNavFooter: true,
      removeAdsSidebar: true,
      includeFrontmatter: true,
      includeImages: true,
      includeLinks: true,
      pruningLevel: 'balanced',
      schemaFields: ['核心主题', '目标读者', '关键结论', '版本或日期'],
    },
  },
  {
    id: 'preset-tech-docs',
    name: '技术文档精粹',
    description: '适用于开发规范与接口文档，侧重保留代码块、参数表与版本字段。',
    builtin: true,
    options: {
      pruneNoise: true,
      removeNavFooter: true,
      removeAdsSidebar: true,
      includeFrontmatter: true,
      includeImages: false,
      includeLinks: true,
      pruningLevel: 'strict',
      schemaFields: ['核心主题', '版本或日期', '适用场景', '注意事项'],
    },
  },
  {
    id: 'preset-minimal',
    name: '极致正文纯享',
    description: '剔除图片与低密度区块，输出最精炼的知识库阅读文本。',
    builtin: true,
    options: {
      pruneNoise: true,
      removeNavFooter: true,
      removeAdsSidebar: true,
      includeFrontmatter: true,
      includeImages: false,
      includeLinks: false,
      pruningLevel: 'strict',
      schemaFields: ['核心主题', '关键结论', '关键词'],
    },
  },
];
