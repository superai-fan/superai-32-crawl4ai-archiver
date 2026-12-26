import { ArchivedDocument, ExtractOptions } from '../types/archive';

const LOOPBACK_RE = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d{2,5})?(?:\/.*)?$/i;

export function resolveLoopbackBaseUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://127.0.0.1:8787';
  if (!LOOPBACK_RE.test(trimmed)) return null;
  return trimmed;
}

export async function checkLocalServiceHealth(rawUrl: string): Promise<{
  connected: boolean;
  message: string;
}> {
  const baseUrl = resolveLoopbackBaseUrl(rawUrl);
  if (!baseUrl) {
    return {
      connected: false,
      message: '为保障离线安全，本地解析服务仅允许连接 127.0.0.1 或 localhost 地址',
    };
  }
  try {
    const resp = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) {
      return { connected: false, message: `本地服务返回状态码 ${resp.status}` };
    }
    const data = (await resp.json()) as { status?: string; mode?: string };
    if (data.status === 'ok') {
      return { connected: true, message: '本地离线解析服务已就绪' };
    }
    return { connected: false, message: '本地服务响应异常' };
  } catch {
    return { connected: false, message: '未检测到本地解析服务，已自动使用内置离线引擎' };
  }
}

export async function extractViaLocalService(params: {
  baseUrl: string;
  html: string;
  sourceUrl: string;
  titleOverride?: string;
  fileName?: string;
  options: ExtractOptions;
  existingId?: string;
}): Promise<ArchivedDocument | null> {
  const safeBase = resolveLoopbackBaseUrl(params.baseUrl);
  if (!safeBase) return null;

  try {
    const resp = await fetch(`${safeBase}/api/archive/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        html: params.html,
        source_url: params.sourceUrl,
        title: params.titleOverride || null,
        options: {
          prune_noise: params.options.pruneNoise,
          remove_nav_footer: params.options.removeNavFooter,
          remove_ads_sidebar: params.options.removeAdsSidebar,
          include_frontmatter: params.options.includeFrontmatter,
          include_images: params.options.includeImages,
          include_links: params.options.includeLinks,
          pruning_level: params.options.pruningLevel,
          schema_fields: params.options.schemaFields,
        },
      }),
    });

    if (!resp.ok) return null;
    const payload = (await resp.json()) as {
      result?: {
        title: string;
        source_url: string;
        archived_at: string;
        markdown: string;
        body_markdown: string;
        raw_plain_text: string;
        structured: {
          title: string;
          source_url: string;
          summary: string;
          author: string;
          tags: string[];
          key_points: string[];
          headings: Array<{ level: number; text: string }>;
          tables: Array<{ headers: string[]; rows: string[][] }>;
          links: Array<{ text: string; href: string }>;
          images: Array<{ alt: string; src: string }>;
          code_blocks: Array<{ language: string; code: string }>;
          custom_fields: Record<string, string>;
        };
        stats: {
          raw_chars: number;
          clean_chars: number;
          noise_reduction_ratio: number;
          noise_reduction_percent: number;
          word_count: number;
          estimated_tokens: number;
          removed_nodes: number;
          removed_breakdown: Record<string, number>;
          removed_samples: Array<{ tag: string; reason: string; preview: string }>;
        };
      };
    };

    const r = payload.result;
    if (!r) return null;

    return {
      id: params.existingId || `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: r.title,
      sourceUrl: r.source_url,
      fileName: params.fileName,
      archivedAt: r.archived_at,
      rawHtml: params.html,
      rawPlainText: r.raw_plain_text,
      markdown: r.markdown,
      bodyMarkdown: r.body_markdown,
      structured: {
        title: r.structured.title,
        sourceUrl: r.structured.source_url,
        summary: r.structured.summary,
        author: r.structured.author,
        tags: r.structured.tags,
        keyPoints: r.structured.key_points,
        headings: r.structured.headings,
        tables: r.structured.tables,
        links: r.structured.links,
        images: r.structured.images,
        codeBlocks: r.structured.code_blocks,
        customFields: r.structured.custom_fields,
      },
      stats: {
        rawChars: r.stats.raw_chars,
        cleanChars: r.stats.clean_chars,
        noiseReductionRatio: r.stats.noise_reduction_ratio,
        noiseReductionPercent: r.stats.noise_reduction_percent,
        wordCount: r.stats.word_count,
        estimatedTokens: r.stats.estimated_tokens,
        readingMinutes: Math.max(1, Math.ceil(r.stats.word_count / 320)),
        removedNodes: r.stats.removed_nodes,
        removedBreakdown: r.stats.removed_breakdown,
        removedSamples: r.stats.removed_samples,
      },
      options: {
        ...params.options,
        schemaFields: [...params.options.schemaFields],
      },
      engineUsed: 'local_python_service',
    };
  } catch {
    return null;
  }
}
