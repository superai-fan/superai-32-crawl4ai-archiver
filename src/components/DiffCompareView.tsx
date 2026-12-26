import React from 'react';
import { CheckCircle2, Filter, Scissors } from 'lucide-react';
import { ArchivedDocument } from '../types/archive';

interface DiffCompareViewProps {
  doc: ArchivedDocument;
}

const REASON_LABELS: Record<string, string> = {
  script_style: '脚本与样式标签',
  nav_footer: '导航栏与页脚',
  ads_sidebar: '侧栏、广告与评论挂件',
  hidden_noise: '隐藏冗余节点',
  low_density: '低密度链接区块',
};

export const DiffCompareView: React.FC<DiffCompareViewProps> = ({ doc }) => {
  const savedChars = Math.max(0, doc.stats.rawChars - doc.stats.cleanChars);
  const breakdownEntries = Object.entries(doc.stats.removedBreakdown);
  const totalRemoved = Math.max(1, doc.stats.removedNodes);

  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Metrics summary strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
            <div className="text-xs text-[#475569]">原始快照体积</div>
            <div className="mt-1 font-mono text-lg font-semibold text-[#0F172A]">
              {doc.stats.rawChars.toLocaleString()} 字符
            </div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
            <div className="text-xs text-[#475569]">净化后正文</div>
            <div className="mt-1 font-mono text-lg font-semibold text-[#0F172A]">
              {doc.stats.cleanChars.toLocaleString()} 字符
            </div>
          </div>
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5">
            <div className="text-xs text-[#16A34A]">去噪精简比例</div>
            <div className="mt-1 font-mono text-lg font-semibold text-[#16A34A]">
              {doc.stats.noiseReductionPercent}%
            </div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
            <div className="text-xs text-[#475569]">已剔除噪声节点</div>
            <div className="mt-1 font-mono text-lg font-semibold text-[#0F172A]">
              {doc.stats.removedNodes} 处（省 {savedChars.toLocaleString()} 字符）
            </div>
          </div>
        </div>

        {/* Removed noise breakdown */}
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <Filter className="h-4 w-4 text-[#475569]" />
            噪声剥离明细
          </div>
          {breakdownEntries.length === 0 ? (
            <p className="mt-2 text-xs text-[#94A3B8]">
              当前规则未剔除冗余节点（可能关闭了正文去噪或原网页本身已非常精简）。
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-2.5">
                {breakdownEntries.map(([reason, count]) => {
                  const pct = Math.round((count / totalRemoved) * 100);
                  return (
                    <div key={reason}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="text-[#475569]">{REASON_LABELS[reason] || reason}</span>
                        <span className="font-mono font-medium text-[#0F172A]">
                          {count} 处 ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                        <div
                          className="h-full rounded-full bg-[#0F172A]"
                          style={{ width: `${Math.max(8, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                  <Scissors className="h-3.5 w-3.5" />
                  被过滤的典型噪声片段
                </div>
                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {doc.stats.removedSamples.map((sample, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 rounded border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs"
                    >
                      <span className="shrink-0 rounded bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[10px] text-[#475569]">
                        &lt;{sample.tag}&gt;
                      </span>
                      <span className="truncate text-[#475569]">{sample.preview}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Side-by-side raw vs purified */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="flex flex-col rounded-xl border border-[#E5E7EB] bg-white">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5">
              <span className="text-xs font-semibold text-[#475569]">净化前 · 原始网页提取文本</span>
              <span className="font-mono text-[11px] text-[#94A3B8]">
                {doc.rawPlainText.length} 字符
              </span>
            </div>
            <pre className="max-h-[420px] flex-1 overflow-y-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-6 text-[#475569]">
              {doc.rawPlainText}
            </pre>
          </section>

          <section className="flex flex-col rounded-xl border border-[#E5E7EB] bg-white">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                净化后 · 高保真归档正文
              </span>
              <span className="font-mono text-[11px] text-[#16A34A]">
                {doc.bodyMarkdown.length} 字符
              </span>
            </div>
            <pre className="max-h-[420px] flex-1 overflow-y-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-6 text-[#0F172A]">
              {doc.bodyMarkdown}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
};
