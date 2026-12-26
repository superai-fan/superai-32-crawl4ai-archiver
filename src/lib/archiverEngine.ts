import {
  ArchiveCodeBlock,
  ArchiveHeading,
  ArchiveImage,
  ArchiveLink,
  ArchiveTable,
  ArchivedDocument,
  ExtractOptions,
  RemovedSample,
} from '../types/archive';

const ALWAYS_DROP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'IFRAME',
  'SVG',
  'CANVAS',
  'OBJECT',
  'EMBED',
]);

const NAV_FOOTER_TAGS = new Set(['NAV', 'FOOTER', 'HEADER']);
const AD_SIDEBAR_TAGS = new Set(['ASIDE', 'FORM', 'BUTTON']);

const NOISE_ATTR_REGEX =
  /(?:^|[\s_-])(?:ad|ads|advert|advertisement|banner|promo|sponsor|sidebar|side-bar|cookie|consent|popup|modal|newsletter|subscribe|social|share|toolbar|breadcrumb|related-posts|recommend|comment|comments|footer|navbar|topbar|menu)(?:$|[\s_-])/i;

function collapseWs(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function escapeYaml(val: string): string {
  return `"${val.replace(/\r?\n/g, ' ').replace(/"/g, '\\"').trim()}"`;
}

function decodeQuotedPrintable(input: string): string {
  const joined = input.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i += 1) {
    if (joined[i] === '=' && i + 2 < joined.length) {
      const hex = joined.slice(i + 1, i + 3);
      if (/^[0-9a-fA-F]{2}$/.test(hex)) {
        bytes.push(parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    const code = joined.charCodeAt(i);
    if (code < 128) {
      bytes.push(code);
    } else {
      const encoded = new TextEncoder().encode(joined[i]);
      encoded.forEach((b) => bytes.push(b));
    }
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
}

function decodeBase64Utf8(input: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = input.replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = alphabet.indexOf(clean[i]);
    const c2 = alphabet.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === '=' ? -1 : alphabet.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' ? -1 : alphabet.indexOf(clean[i + 3]);
    if (c1 < 0 || c2 < 0) continue;
    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) bytes.push(((c2 & 15) << 4) | (c3 >> 2));
    if (c4 >= 0) bytes.push(((c3 & 3) << 6) | c4);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
}

/**
 * 解析本地 .mhtml 快照，提取主体 HTML 与来源 URL（纯离线本地解析）
 */
export function unwrapMhtmlIfNeeded(rawContent: string): { html: string; detectedUrl?: string } {
  const headSlice = rawContent.slice(0, 2000);
  if (!/MIME-Version:/i.test(headSlice) || !/multipart\/related/i.test(headSlice)) {
    return { html: rawContent };
  }

  const locationMatch = rawContent.match(/^Snapshot-Content-Location:\s*(.+)$/im)
    || rawContent.match(/^Content-Location:\s*(https?:\/\/.+)$/im);
  const detectedUrl = locationMatch ? locationMatch[1].trim() : undefined;

  const boundaryMatch = rawContent.match(/boundary="?([^"\r\n;]+)"?/i);
  if (!boundaryMatch) {
    return { html: rawContent, detectedUrl };
  }

  const boundary = boundaryMatch[1];
  const parts = rawContent.split(`--${boundary}`);
  for (const part of parts) {
    if (!/Content-Type:\s*text\/html/i.test(part)) continue;
    const splitIdx = part.search(/\r?\n\r?\n/);
    if (splitIdx < 0) continue;
    const headers = part.slice(0, splitIdx);
    const body = part.slice(splitIdx).replace(/^\r?\n\r?\n/, '');
    if (/Content-Transfer-Encoding:\s*quoted-printable/i.test(headers)) {
      return { html: decodeQuotedPrintable(body), detectedUrl };
    }
    if (/Content-Transfer-Encoding:\s*base64/i.test(headers)) {
      return { html: decodeBase64Utf8(body), detectedUrl };
    }
    return { html: body, detectedUrl };
  }

  return { html: rawContent, detectedUrl };
}

function getNoiseReason(el: Element, options: ExtractOptions): string | null {
  const tag = el.tagName.toUpperCase();
  if (ALWAYS_DROP_TAGS.has(tag)) {
    return 'script_style';
  }
  if (!options.pruneNoise) {
    return null;
  }
  if (options.removeNavFooter && NAV_FOOTER_TAGS.has(tag)) {
    if (tag === 'HEADER' && el.querySelector('h1')) {
      return null;
    }
    return 'nav_footer';
  }
  if (options.removeAdsSidebar && AD_SIDEBAR_TAGS.has(tag)) {
    return 'ads_sidebar';
  }

  const clsIdRole = `${el.getAttribute('class') || ''} ${el.getAttribute('id') || ''} ${el.getAttribute('role') || ''}`.trim();
  if (
    options.removeAdsSidebar &&
    clsIdRole &&
    NOISE_ATTR_REGEX.test(clsIdRole) &&
    !['ARTICLE', 'MAIN', 'BODY', 'HTML'].includes(tag)
  ) {
    return 'ads_sidebar';
  }

  if (el.getAttribute('aria-hidden')?.toLowerCase() === 'true') {
    return 'hidden_noise';
  }
  const styleAttr = (el.getAttribute('style') || '').replace(/\s+/g, '').toLowerCase();
  if (styleAttr.includes('display:none') || styleAttr.includes('visibility:hidden')) {
    return 'hidden_noise';
  }
  return null;
}

function pruneElementTree(
  root: Element,
  options: ExtractOptions,
  removedBreakdown: Record<string, number>,
  removedSamples: RemovedSample[]
): void {
  const children = Array.from(root.children);
  for (const child of children) {
    const reason = getNoiseReason(child, options);
    if (reason) {
      removedBreakdown[reason] = (removedBreakdown[reason] || 0) + 1;
      if (removedSamples.length < 14) {
        const preview = collapseWs(child.textContent || '').slice(0, 90);
        removedSamples.push({
          tag: child.tagName.toLowerCase(),
          reason,
          preview: preview || `<${child.tagName.toLowerCase()}> 非正文冗余节点`,
        });
      }
      child.remove();
      continue;
    }

    pruneElementTree(child, options, removedBreakdown, removedSamples);

    if (options.pruneNoise && options.pruningLevel === 'strict') {
      const tag = child.tagName.toUpperCase();
      if (tag === 'DIV' || tag === 'SECTION') {
        const txt = collapseWs(child.textContent || '');
        const hasLink = Boolean(child.querySelector('a'));
        const hasSubstantive = Boolean(child.querySelector('h1,h2,h3,h4,p,table,pre,blockquote,ul,ol'));
        if (txt.length > 0 && txt.length < 42 && hasLink && !hasSubstantive) {
          removedBreakdown.low_density = (removedBreakdown.low_density || 0) + 1;
          if (removedSamples.length < 14) {
            removedSamples.push({
              tag: tag.toLowerCase(),
              reason: 'low_density',
              preview: txt.slice(0, 90),
            });
          }
          child.remove();
        }
      }
    }
  }
}

function extractInlineMd(
  node: Node,
  options: ExtractOptions,
  links: ArchiveLink[],
  images: ArchiveImage[]
): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '').replace(/\s+/g, ' ');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  const childrenMd = () =>
    Array.from(el.childNodes)
      .map((ch) => extractInlineMd(ch, options, links, images))
      .join('');

  if (tag === 'BR') return '  \n';
  if (tag === 'STRONG' || tag === 'B') {
    const inner = childrenMd().trim();
    return inner ? `**${inner}**` : '';
  }
  if (tag === 'EM' || tag === 'I') {
    const inner = childrenMd().trim();
    return inner ? `*${inner}*` : '';
  }
  if (tag === 'CODE') {
    const inner = collapseWs(el.textContent || '');
    return inner ? `\`${inner}\`` : '';
  }
  if (tag === 'DEL' || tag === 'S') {
    const inner = childrenMd().trim();
    return inner ? `~~${inner}~~` : '';
  }
  if (tag === 'A') {
    const inner = childrenMd().trim();
    const href = (el.getAttribute('href') || '').trim();
    if (href && !href.toLowerCase().startsWith('javascript:')) {
      const label = inner || href;
      links.push({ text: label, href });
      return options.includeLinks ? `[${label}](${href})` : label;
    }
    return inner;
  }
  if (tag === 'IMG') {
    const alt = (el.getAttribute('alt') || '').trim() || '图片';
    const src = (el.getAttribute('src') || '').trim();
    if (src) {
      images.push({ alt, src });
      return options.includeImages ? `![${alt}](${src})` : '';
    }
    return '';
  }
  return childrenMd();
}

function extractTableMd(
  tableEl: Element,
  options: ExtractOptions,
  links: ArchiveLink[],
  images: ArchiveImage[]
): { markdown: string; table: ArchiveTable } {
  const rowEls = Array.from(tableEl.querySelectorAll('tr'));
  const rows: string[][] = [];

  for (const tr of rowEls) {
    const cellEls = Array.from(tr.children).filter(
      (c) => c.tagName.toUpperCase() === 'TH' || c.tagName.toUpperCase() === 'TD'
    );
    if (cellEls.length === 0) continue;
    const row = cellEls.map((cell) =>
      collapseWs(extractInlineMd(cell, options, links, images)).replace(/\|/g, '\\|')
    );
    rows.push(row);
  }

  if (rows.length === 0) {
    return { markdown: '', table: { headers: [], rows: [] } };
  }

  const colCount = Math.max(...rows.map((r) => r.length));
  const normalized = rows.map((r) => [...r, ...Array(colCount - r.length).fill('')]);
  const headers = normalized[0];
  const bodyRows = normalized.slice(1);

  const mdLines = [
    `| ${headers.join(' | ')} |`,
    `| ${Array(colCount).fill('---').join(' | ')} |`,
    ...bodyRows.map((r) => `| ${r.join(' | ')} |`),
  ];

  return {
    markdown: mdLines.join('\n'),
    table: { headers, rows: bodyRows },
  };
}

function renderListMd(
  listEl: Element,
  options: ExtractOptions,
  links: ArchiveLink[],
  images: ArchiveImage[],
  topLevelItems: string[],
  depth = 0
): string {
  const ordered = listEl.tagName.toUpperCase() === 'OL';
  const indent = '  '.repeat(depth);
  const lines: string[] = [];
  let idx = 1;

  for (const child of Array.from(listEl.children)) {
    if (child.tagName.toUpperCase() !== 'LI') continue;
    const inlineParts: string[] = [];
    const nestedLists: string[] = [];

    for (const sub of Array.from(child.childNodes)) {
      if (sub.nodeType === Node.ELEMENT_NODE) {
        const subTag = (sub as Element).tagName.toUpperCase();
        if (subTag === 'UL' || subTag === 'OL') {
          nestedLists.push(
            renderListMd(sub as Element, options, links, images, topLevelItems, depth + 1)
          );
          continue;
        }
      }
      inlineParts.push(extractInlineMd(sub, options, links, images));
    }

    const itemText = collapseWs(inlineParts.join(''));
    if (itemText) {
      const marker = ordered ? `${idx}.` : '-';
      lines.push(`${indent}${marker} ${itemText}`);
      if (depth === 0) {
        topLevelItems.push(itemText);
      }
      idx += 1;
    }
    nestedLists.forEach((nl) => {
      if (nl) lines.push(nl);
    });
  }

  return lines.join('\n');
}

function detectCodeLanguage(preEl: Element): string {
  const codeEl = preEl.querySelector('code');
  const candidates = [preEl.getAttribute('class') || '', codeEl?.getAttribute('class') || ''];
  for (const cls of candidates) {
    const match = cls.match(/(?:language|lang)-([a-zA-Z0-9_+-]+)/);
    if (match) return match[1].toLowerCase();
  }
  return '';
}

function extractCustomFields(
  schemaFields: string[],
  title: string,
  summary: string,
  author: string,
  keywords: string,
  headings: ArchiveHeading[],
  paragraphs: string[],
  keyPoints: string[]
): Record<string, string> {
  const result: Record<string, string> = {};
  const allLines = [...paragraphs, ...keyPoints];

  for (const rawField of schemaFields) {
    const fieldName = rawField.trim();
    if (!fieldName) continue;
    const low = fieldName.toLowerCase();
    let value = '';

    for (const line of allLines) {
      const colonIdx = line.indexOf(`${fieldName}：`);
      const asciiIdx = line.indexOf(`${fieldName}:`);
      if (colonIdx >= 0) {
        value = line.slice(colonIdx + fieldName.length + 1).trim();
        break;
      }
      if (asciiIdx >= 0) {
        value = line.slice(asciiIdx + fieldName.length + 1).trim();
        break;
      }
    }

    if (!value) {
      if (/标题|主题|title|topic/.test(low)) {
        value = title;
      } else if (/摘要|概述|结论|summary/.test(low)) {
        value = summary || keyPoints[0] || title;
      } else if (/作者|来源|author/.test(low)) {
        value = author || '未署名';
      } else if (/日期|时间|版本|date|version/.test(low)) {
        const joined = [title, ...allLines].join(' ');
        const match = joined.match(
          /(20\d{2}[-/年]\d{1,2}(?:[-/月]\d{1,2}日?)?|v\d+\.\d+(?:\.\d+)?)/i
        );
        value = match ? match[1] : '未标注';
      } else if (/标签|关键词|tag|keyword/.test(low)) {
        value = keywords || headings.slice(1, 4).map((h) => h.text).join('、') || '通用归档';
      } else if (/读者|受众|人群|audience/.test(low)) {
        const hit = allLines.find((p) => /适用|面向|读者|研发|团队|用户|工程师|从业者/.test(p));
        value = hit ? hit.slice(0, 120) : '通用知识库读者';
      } else {
        const hHit = headings.find((h) => h.text.includes(fieldName));
        if (hHit) {
          value = hHit.text;
        } else {
          const pHit = allLines.find((p) => p.includes(fieldName));
          value = pHit ? pHit.slice(0, 140) : '未在正文中显式命中';
        }
      }
    }

    result[fieldName] = value;
  }

  return result;
}

export function archiveHtmlDocument(params: {
  rawInput: string;
  sourceUrl?: string;
  titleOverride?: string;
  fileName?: string;
  options: ExtractOptions;
  existingId?: string;
}): ArchivedDocument {
  const { html, detectedUrl } = unwrapMhtmlIfNeeded(params.rawInput);
  const resolvedSourceUrl =
    (params.sourceUrl || '').trim() || detectedUrl || 'https://example.com/guide';

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  const metaAuthor =
    doc.querySelector('meta[name="author"]')?.getAttribute('content')?.trim() || '';
  const metaDesc =
    doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ||
    doc.querySelector('meta[property="og:description"]')?.getAttribute('content')?.trim() ||
    '';
  const metaKeywords =
    doc.querySelector('meta[name="keywords"]')?.getAttribute('content')?.trim() || '';
  const metaTitle = doc.querySelector('title')?.textContent?.trim() || '';

  // Capture raw visible plain text before pruning for side-by-side comparison
  const rawClone = doc.body ? (doc.body.cloneNode(true) as Element) : null;
  if (rawClone) {
    rawClone.querySelectorAll('script,style,noscript').forEach((n) => n.remove());
  }
  const rawPlainText = collapseWs(rawClone?.textContent || html);
  const rawChars = html.length;

  const removedBreakdown: Record<string, number> = {};
  const removedSamples: RemovedSample[] = [];

  if (doc.body) {
    pruneElementTree(doc.body, params.options, removedBreakdown, removedSamples);
  }
  if (doc.head) {
    doc.head.querySelectorAll('script,style').forEach((el) => {
      removedBreakdown.script_style = (removedBreakdown.script_style || 0) + 1;
      el.remove();
    });
  }

  let contentRoot: Element | null = doc.querySelector('main, article');
  if (!contentRoot || collapseWs(contentRoot.textContent || '').length < 40) {
    contentRoot = doc.body;
  }

  const blocks: string[] = [];
  const headings: ArchiveHeading[] = [];
  const paragraphs: string[] = [];
  const topLevelListItems: string[] = [];
  const tables: ArchiveTable[] = [];
  const codeBlocks: ArchiveCodeBlock[] = [];
  const links: ArchiveLink[] = [];
  const images: ArchiveImage[] = [];

  function walkBlocks(container: Element): void {
    for (const child of Array.from(container.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const txt = collapseWs(child.textContent || '');
        if (txt.length > 14 && ['BODY', 'MAIN', 'ARTICLE', 'SECTION', 'DIV'].includes(container.tagName.toUpperCase())) {
          blocks.push(txt);
          paragraphs.push(txt);
        }
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;

      const el = child as Element;
      const tag = el.tagName.toUpperCase();

      if (/^H[1-6]$/.test(tag)) {
        const level = Number(tag.slice(1));
        const txt = collapseWs(extractInlineMd(el, params.options, links, images));
        if (txt) {
          headings.push({ level, text: txt });
          blocks.push(`${'#'.repeat(level)} ${txt}`);
        }
      } else if (tag === 'P') {
        const txt = collapseWs(extractInlineMd(el, params.options, links, images));
        if (txt) {
          paragraphs.push(collapseWs(el.textContent || ''));
          blocks.push(txt);
        }
      } else if (tag === 'PRE') {
        const lang = detectCodeLanguage(el);
        const code = (el.textContent || '').replace(/^\n+|\n+$/g, '');
        if (code) {
          codeBlocks.push({ language: lang || 'text', code });
          blocks.push(`\`\`\`${lang}\n${code}\n\`\`\``);
        }
      } else if (tag === 'BLOCKQUOTE') {
        const quote = collapseWs(extractInlineMd(el, params.options, links, images));
        if (quote) {
          paragraphs.push(collapseWs(el.textContent || ''));
          blocks.push(
            quote
              .split('\n')
              .map((l) => `> ${l}`)
              .join('\n')
          );
        }
      } else if (tag === 'UL' || tag === 'OL') {
        const listMd = renderListMd(el, params.options, links, images, topLevelListItems);
        if (listMd) blocks.push(listMd);
      } else if (tag === 'TABLE') {
        const { markdown, table } = extractTableMd(el, params.options, links, images);
        if (markdown) {
          tables.push(table);
          blocks.push(markdown);
        }
      } else if (tag === 'HR') {
        blocks.push('---');
      } else if (tag === 'IMG') {
        const alt = (el.getAttribute('alt') || '').trim() || '图片';
        const src = (el.getAttribute('src') || '').trim();
        if (src) {
          images.push({ alt, src });
          if (params.options.includeImages) {
            blocks.push(`![${alt}](${src})`);
          }
        }
      } else {
        walkBlocks(el);
      }
    }
  }

  if (contentRoot) {
    walkBlocks(contentRoot);
  }

  const resolvedTitle =
    (params.titleOverride || '').trim() ||
    headings[0]?.text ||
    metaTitle ||
    (params.fileName ? params.fileName.replace(/\.(html?|mhtml)$/i, '') : '') ||
    '未命名网页归档';

  // Deduplicate links
  const dedupLinks: ArchiveLink[] = [];
  const seenLinks = new Set<string>();
  for (const item of links) {
    const key = `${item.text}|${item.href}`;
    if (!seenLinks.has(key)) {
      seenLinks.add(key);
      dedupLinks.push(item);
    }
  }

  const bodyMarkdown = blocks.filter((b) => b.trim()).join('\n\n').trim();
  const cleanChars = bodyMarkdown.length;
  const noiseReductionRatio = Number(
    Math.max(0, Math.min(0.99, (rawChars - cleanChars) / Math.max(rawChars, 1))).toFixed(4)
  );
  const noiseReductionPercent = Number((noiseReductionRatio * 100).toFixed(1));
  const archivedAt = new Date().toISOString();

  const rawKeywords = metaKeywords
    .split(/[,，;；]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  const tags =
    rawKeywords.length > 0
      ? rawKeywords.slice(0, 6)
      : headings
          .filter((h) => h.level >= 2)
          .slice(0, 3)
          .map((h) => h.text.slice(0, 14));

  const frontmatter = params.options.includeFrontmatter
    ? [
        '---',
        `title: ${escapeYaml(resolvedTitle)}`,
        `source_url: ${escapeYaml(resolvedSourceUrl)}`,
        `archived_at: ${escapeYaml(archivedAt)}`,
        `author: ${escapeYaml(metaAuthor || '未知')}`,
        `tags: [${tags.map((t) => escapeYaml(t)).join(', ')}]`,
        `noise_reduction: ${noiseReductionPercent}%`,
        '---',
        '',
      ].join('\n')
    : '';

  const markdown = frontmatter + bodyMarkdown;

  const summary =
    metaDesc ||
    paragraphs[0]?.slice(0, 200) ||
    bodyMarkdown.slice(0, 180) ||
    '暂无摘要内容';

  const keyPoints: string[] = [];
  for (const li of topLevelListItems.slice(0, 6)) {
    const cleanLi = li.replace(/\*\*/g, '');
    if (!keyPoints.includes(cleanLi)) keyPoints.push(cleanLi);
  }
  if (keyPoints.length < 4) {
    for (const h of headings) {
      if (h.level >= 2 && !keyPoints.includes(h.text)) {
        keyPoints.push(h.text);
      }
      if (keyPoints.length >= 6) break;
    }
  }

  const customFields = extractCustomFields(
    params.options.schemaFields,
    resolvedTitle,
    summary,
    metaAuthor,
    metaKeywords,
    headings,
    paragraphs,
    keyPoints
  );

  const wordMatches = bodyMarkdown.match(/[\u4e00-\u9fff]|[A-Za-z0-9_]+/g);
  const wordCount = wordMatches ? wordMatches.length : 0;
  const estimatedTokens = Math.max(1, Math.round(wordCount * 1.25));
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 320));
  const removedNodes = Object.values(removedBreakdown).reduce((acc, n) => acc + n, 0);

  return {
    id: params.existingId || `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: resolvedTitle,
    sourceUrl: resolvedSourceUrl,
    fileName: params.fileName,
    archivedAt,
    rawHtml: html,
    rawPlainText,
    markdown,
    bodyMarkdown,
    structured: {
      title: resolvedTitle,
      sourceUrl: resolvedSourceUrl,
      summary,
      author: metaAuthor,
      tags,
      keyPoints,
      headings,
      tables,
      links: dedupLinks,
      images,
      codeBlocks,
      customFields,
    },
    stats: {
      rawChars,
      cleanChars,
      noiseReductionRatio,
      noiseReductionPercent,
      wordCount,
      estimatedTokens,
      readingMinutes,
      removedNodes,
      removedBreakdown,
      removedSamples,
    },
    options: {
      ...params.options,
      schemaFields: [...params.options.schemaFields],
    },
    engineUsed: 'browser_offline',
  };
}

export function slugifyFilename(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 48)
    .trim();
  return cleaned || 'archived-page';
}

export function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportDocumentMarkdown(doc: ArchivedDocument): void {
  const blob = new Blob([doc.markdown], { type: 'text/markdown;charset=utf-8' });
  triggerDownloadBlob(blob, `${slugifyFilename(doc.title)}.md`);
}

export function exportDocumentJson(doc: ArchivedDocument): void {
  const payload = {
    title: doc.title,
    sourceUrl: doc.sourceUrl,
    archivedAt: doc.archivedAt,
    structured: doc.structured,
    stats: doc.stats,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownloadBlob(blob, `${slugifyFilename(doc.title)}.json`);
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoreZip(entries: Array<{ name: string; content: string }>): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const checksum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Store (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const parts = [...localParts, ...centralParts, eocd];
  const totalBytes = parts.reduce((acc, p) => acc + p.length, 0);
  const merged = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const part of parts) {
    merged.set(part, cursor);
    cursor += part.length;
  }

  return new Blob([merged.buffer], {
    type: 'application/zip',
  });
}

export async function exportBatchArchiveZip(docs: ArchivedDocument[]): Promise<void> {
  const manifest = {
    exportedAt: new Date().toISOString(),
    totalDocuments: docs.length,
    documents: docs.map((d, idx) => ({
      index: idx + 1,
      id: d.id,
      title: d.title,
      sourceUrl: d.sourceUrl,
      archivedAt: d.archivedAt,
      wordCount: d.stats.wordCount,
      noiseReductionPercent: d.stats.noiseReductionPercent,
      markdownFile: `markdown/${idx + 1}-${slugifyFilename(d.title)}.md`,
      jsonFile: `structured/${idx + 1}-${slugifyFilename(d.title)}.json`,
    })),
  };

  const entries: Array<{ name: string; content: string }> = [
    { name: 'manifest.json', content: JSON.stringify(manifest, null, 2) },
  ];

  docs.forEach((doc, idx) => {
    const base = `${idx + 1}-${slugifyFilename(doc.title)}`;
    entries.push({
      name: `markdown/${base}.md`,
      content: doc.markdown,
    });
    entries.push({
      name: `structured/${base}.json`,
      content: JSON.stringify(
        {
          title: doc.title,
          sourceUrl: doc.sourceUrl,
          archivedAt: doc.archivedAt,
          structured: doc.structured,
          stats: doc.stats,
        },
        null,
        2
      ),
    });
  });

  const blob = buildStoreZip(entries);
  triggerDownloadBlob(blob, `superai-webarchive-pack-${docs.length}.zip`);
}
