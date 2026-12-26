import React, { useEffect, useState } from 'react';
import { Code2, X } from 'lucide-react';

interface PasteHtmlModalProps {
  open: boolean;
  defaultSourceUrl: string;
  onClose: () => void;
  onSubmit: (payload: { html: string; sourceUrl: string; title: string }) => void;
}

export const PasteHtmlModal: React.FC<PasteHtmlModalProps> = ({
  open,
  defaultSourceUrl,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setTitle('');
      setSourceUrl(defaultSourceUrl || '');
      setHtml('');
      setError('');
    }
  }, [open, defaultSourceUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!html.trim()) {
      setError('请粘贴有效的网页 HTML 源码内容');
      return;
    }
    onSubmit({
      html: html.trim(),
      sourceUrl: sourceUrl.trim() || 'https://example.com/guide',
      title: title.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/25 px-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="粘贴网页源码"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl border border-[#E5E7EB] bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] text-[#0F172A]">
              <Code2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">粘贴网页 HTML 源码</h2>
              <p className="text-xs text-[#475569]">
                将浏览器中“查看网页源代码”或剪贴板 HTML 粘贴到下方即可离线净化归档
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F9FAFB] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4 px-6 py-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="paste-title" className="mb-1 block text-xs font-medium text-[#0F172A]">
                自定义文档标题（可选）
              </label>
              <input
                id="paste-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="留空则自动识别网页主标题"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="paste-url" className="mb-1 block text-xs font-medium text-[#0F172A]">
                来源网址标注（仅用于归档元数据）
              </label>
              <input
                id="paste-url"
                type="text"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://example.com/guide"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="paste-html-input" className="mb-1 block text-xs font-medium text-[#0F172A]">
              网页 HTML 源码
            </label>
            <textarea
              id="paste-html-input"
              rows={11}
              value={html}
              onChange={(e) => {
                setHtml(e.target.value);
                if (error) setError('');
              }}
              placeholder="<article><h1>文章标题</h1><p>在此粘贴完整或局部 HTML 源码...</p></article>"
              className="w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3 font-mono text-xs leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:bg-white focus:outline-none"
            />
            {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F9FAFB] hover:text-[#0F172A]"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              立即净化并归档
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
