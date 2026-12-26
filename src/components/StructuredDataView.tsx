import React, { useState } from 'react';
import { Braces, Check, Copy, Plus, Table2, Trash2 } from 'lucide-react';
import { ArchivedDocument } from '../types/archive';

interface StructuredDataViewProps {
  doc: ArchivedDocument;
  onUpdateSchemaFields: (fields: string[]) => void;
}

export const StructuredDataView: React.FC<StructuredDataViewProps> = ({
  doc,
  onUpdateSchemaFields,
}) => {
  const [newField, setNewField] = useState('');
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const jsonPayload = JSON.stringify(
    {
      title: doc.title,
      sourceUrl: doc.sourceUrl,
      archivedAt: doc.archivedAt,
      structured: doc.structured,
      stats: doc.stats,
    },
    null,
    2
  );

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newField.trim();
    if (!cleaned) return;
    if (doc.options.schemaFields.includes(cleaned)) {
      setNewField('');
      return;
    }
    onUpdateSchemaFields([...doc.options.schemaFields, cleaned]);
    setNewField('');
  };

  const handleRemoveField = (field: string) => {
    onUpdateSchemaFields(doc.options.schemaFields.filter((f) => f !== field));
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonPayload);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setCopiedJson(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-5 py-2.5">
        <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-white p-0.5">
          <button
            type="button"
            onClick={() => setShowRawJson(false)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              !showRawJson
                ? 'bg-[#0F172A] text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            结构化卡片视图
          </button>
          <button
            type="button"
            onClick={() => setShowRawJson(true)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              showRawJson
                ? 'bg-[#0F172A] text-white'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Braces className="h-3.5 w-3.5" />
            标准 JSON 数据
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopyJson}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F3F4F6]"
        >
          {copiedJson ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#16A34A]" />
              <span className="text-[#16A34A]">已复制 JSON</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>复制 JSON</span>
            </>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {showRawJson ? (
          <pre className="mx-auto max-w-4xl whitespace-pre-wrap break-words rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 font-mono text-xs leading-6 text-[#0F172A]">
            {jsonPayload}
          </pre>
        ) : (
          <div className="mx-auto max-w-4xl space-y-5">
            {/* Summary & Key Points */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  自动内容摘要
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#0F172A]">{doc.structured.summary}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {doc.structured.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-xs text-[#475569]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </section>

              <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  核心要点提炼（{doc.structured.keyPoints.length}）
                </h3>
                {doc.structured.keyPoints.length === 0 ? (
                  <p className="mt-2 text-xs text-[#94A3B8]">暂无提取到的列表要点</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-sm text-[#0F172A]">
                    {doc.structured.keyPoints.map((pt, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F172A]" />
                        <span className="leading-6">{pt}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Custom Field Template Extraction */}
            <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">自定义字段模板抽取</h3>
                  <p className="text-xs text-[#475569]">
                    添加任意业务字段（如“注意事项”“核心参数”“发布日期”），系统将立即从当前网页重新抽取
                  </p>
                </div>
                <form onSubmit={handleAddField} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newField}
                    onChange={(e) => setNewField(e.target.value)}
                    placeholder="新增提取字段名..."
                    aria-label="新增提取字段名"
                    className="w-44 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加字段
                  </button>
                </form>
              </div>

              <div className="mt-4 divide-y divide-[#E5E7EB] rounded-lg border border-[#E5E7EB]">
                {Object.entries(doc.structured.customFields).map(([field, val]) => (
                  <div
                    key={field}
                    className="flex items-start justify-between gap-4 px-3.5 py-2.5 text-sm"
                  >
                    <div className="w-36 shrink-0 font-medium text-[#475569]">{field}</div>
                    <div className="flex-1 text-[#0F172A]">{val}</div>
                    <button
                      type="button"
                      onClick={() => handleRemoveField(field)}
                      aria-label={`删除字段 ${field}`}
                      className="rounded p-1 text-[#94A3B8] hover:bg-[#F9FAFB] hover:text-[#0F172A]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Extracted Tables */}
            <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                提取到的表格数据集（{doc.structured.tables.length}）
              </h3>
              {doc.structured.tables.length === 0 ? (
                <p className="mt-2 text-xs text-[#94A3B8]">当前网页正文中未包含数据表格。</p>
              ) : (
                <div className="mt-3 space-y-4">
                  {doc.structured.tables.map((tbl, tIdx) => (
                    <div
                      key={tIdx}
                      className="overflow-x-auto rounded-lg border border-[#E5E7EB]"
                    >
                      <table className="w-full border-collapse text-left text-xs">
                        <thead className="bg-[#F9FAFB] text-[#475569]">
                          <tr>
                            {tbl.headers.map((h, hIdx) => (
                              <th key={hIdx} className="border-b border-[#E5E7EB] px-3 py-2 font-semibold">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E7EB] bg-white text-[#0F172A]">
                          {tbl.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="px-3 py-2">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Extracted Links */}
            <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                链接表（{doc.structured.links.length}）
              </h3>
              {doc.structured.links.length === 0 ? (
                <p className="mt-2 text-xs text-[#94A3B8]">正文中未包含可归档链接。</p>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-lg border border-[#E5E7EB]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-[#F9FAFB] text-[#475569]">
                      <tr>
                        <th className="border-b border-[#E5E7EB] px-3 py-2 font-semibold">锚文本</th>
                        <th className="border-b border-[#E5E7EB] px-3 py-2 font-semibold">链接地址</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] bg-white">
                      {doc.structured.links.map((lk, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-medium text-[#0F172A]">{lk.text}</td>
                          <td className="px-3 py-2 font-mono text-[#475569]">{lk.href}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
