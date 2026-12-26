import React, { useState } from 'react';
import { Check, Copy, Eye, FileCode2, Link2 } from 'lucide-react';
import { ArchivedDocument } from '../types/archive';

interface MarkdownPreviewProps {
  doc: ArchivedDocument;
}

function renderInlineFormatted(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(text);
  let keyIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx}`} className="font-semibold text-[#0F172A]">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx}`}
          className="rounded border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 font-mono text-[12px] text-[#0F172A]"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('[')) {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        tokens.push(
          <span
            key={`a-${keyIdx}`}
            title={linkMatch[2]}
            className="underline decoration-[#94A3B8] underline-offset-4 text-[#0F172A]"
          >
            {linkMatch[1]}
          </span>
        );
      } else {
        tokens.push(raw);
      }
    }
    keyIdx += 1;
    lastIndex = match.index + raw.length;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function renderMarkdownBlocks(markdown: string): React.ReactNode[] {
  const lines = markdown.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  // Skip YAML frontmatter in reader mode (shown cleanly as metadata strip)
  if (lines[0]?.trim() === '---') {
    const endIdx = lines.indexOf('---', 1);
    if (endIdx > 0) {
      i = endIdx + 1;
    }
  }

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      nodes.push(
        <div
          key={`code-${i}`}
          className="my-4 overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]"
        >
          {lang && (
            <div className="border-b border-[#E5E7EB] px-3 py-1 font-mono text-[11px] uppercase text-[#475569]">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-[#0F172A]">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const cls =
        level === 1
          ? 'mt-2 mb-4 text-2xl font-bold tracking-tight text-[#0F172A]'
          : level === 2
            ? 'mt-7 mb-3 border-b border-[#E5E7EB] pb-1.5 text-lg font-semibold text-[#0F172A]'
            : 'mt-5 mb-2 text-base font-semibold text-[#0F172A]';
      nodes.push(
        <div key={`h-${i}`} className={cls}>
          {renderInlineFormatted(text)}
        </div>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      nodes.push(
        <blockquote
          key={`q-${i}`}
          className="my-4 border-l-2 border-[#0F172A] bg-[#F9FAFB] px-4 py-2.5 text-sm leading-relaxed text-[#475569]"
        >
          {renderInlineFormatted(quoteLines.join(' '))}
        </blockquote>
      );
      continue;
    }

    // GFM Table
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())
    ) {
      const headerCells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        bodyRows.push(
          lines[i]
            .trim()
            .slice(1, -1)
            .split('|')
            .map((c) => c.trim())
        );
        i += 1;
      }
      nodes.push(
        <div key={`tbl-${i}`} className="my-4 overflow-x-auto rounded-lg border border-[#E5E7EB]">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-[#F9FAFB] text-xs font-semibold text-[#475569]">
              <tr>
                {headerCells.map((h, idx) => (
                  <th key={idx} className="border-b border-[#E5E7EB] px-3.5 py-2.5">
                    {renderInlineFormatted(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] bg-white text-[#0F172A]">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-[#F9FAFB]">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2.5 text-[13px]">
                      {renderInlineFormatted(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // List
    if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const isOrdered = /^\d+\.\s+/.test(trimmed);
      const items: string[] = [];
      while (
        i < lines.length &&
        (/^[-*]\s+/.test(lines[i].trim()) || /^\d+\.\s+/.test(lines[i].trim()))
      ) {
        items.push(lines[i].trim().replace(/^(?:[-*]|\d+\.)\s+/, ''));
        i += 1;
      }
      const ListTag = isOrdered ? 'ol' : 'ul';
      nodes.push(
        <ListTag
          key={`list-${i}`}
          className={`my-3 space-y-1.5 pl-5 text-sm leading-relaxed text-[#0F172A] ${
            isOrdered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {items.map((it, idx) => (
            <li key={idx}>{renderInlineFormatted(it)}</li>
          ))}
        </ListTag>
      );
      continue;
    }

    if (trimmed === '---') {
      nodes.push(<hr key={`hr-${i}`} className="my-5 border-[#E5E7EB]" />);
      i += 1;
      continue;
    }

    // Paragraph
    const paraLines: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('> ') &&
      !lines[i].trim().startsWith('|') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    nodes.push(
      <p key={`p-${i}`} className="my-3 text-[14px] leading-7 text-[#0F172A]">
        {renderInlineFormatted(paraLines.join(' '))}
      </p>
    );
  }

  return nodes;
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({ doc }) => {
  const [viewMode, setViewMode] = useState<'reader' | 'source'>('reader');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(doc.markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-5 py-2.5">
        <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('reader')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              viewMode === 'reader'
                ? 'bg-[#0F172A] text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            清爽阅读视图
          </button>
          <button
            type="button"
            onClick={() => setViewMode('source')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              viewMode === 'source'
                ? 'bg-[#0F172A] text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            Markdown 源码
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-[#475569]">
          <span>约 {doc.stats.wordCount} 字</span>
          <span>·</span>
          <span>预计阅读 {doc.stats.readingMinutes} 分钟</span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F3F4F6]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                <span className="text-[#16A34A]">已复制</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>复制全文</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {viewMode === 'reader' ? (
          <div className="mx-auto max-w-3xl">
            {doc.options.includeFrontmatter && (
              <div className="mb-5 flex flex-wrap items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs text-[#475569]">
                <span className="font-medium text-[#0F172A]">文档头元数据：</span>
                <span>来源 {doc.sourceUrl}</span>
                {doc.structured.author && (
                  <>
                    <span>·</span>
                    <span>作者 {doc.structured.author}</span>
                  </>
                )}
                {doc.structured.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {doc.structured.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] text-[#475569]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <article>{renderMarkdownBlocks(doc.markdown)}</article>

            {doc.structured.links.length > 0 && (
              <div className="mt-8 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                  <Link2 className="h-3.5 w-3.5" />
                  正文引用链接清单（{doc.structured.links.length}）
                </div>
                <ul className="space-y-1.5 text-xs">
                  {doc.structured.links.map((lk, idx) => (
                    <li key={`${lk.href}-${idx}`} className="flex items-center justify-between gap-3">
                      <span className="truncate font-medium text-[#0F172A]">{lk.text}</span>
                      <span className="shrink-0 font-mono text-[11px] text-[#94A3B8]">
                        {lk.href}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="mx-auto max-w-4xl">
            <pre className="whitespace-pre-wrap break-words rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 font-mono text-xs leading-6 text-[#0F172A]">
              {doc.markdown}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
