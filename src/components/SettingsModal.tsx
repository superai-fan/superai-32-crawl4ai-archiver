import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { AppSettings } from '../types/archive';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings) => void;
  onTestLocalService: (url: string) => Promise<{ connected: boolean; message: string }>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onClose,
  onSave,
  onTestLocalService,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ connected: boolean; message: string } | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setTestResult(null);
    }
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    const res = await onTestLocalService(draft.localServiceUrl);
    setTestResult(res);
    setTesting(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/25 px-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="应用设置"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-xl border border-[#E5E7EB] bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">工作台设置</h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              配置本地离线引擎、可选本地模型接口与默认归档来源标注
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="rounded-lg p-1.5 text-[#475569] transition-colors hover:bg-[#F9FAFB] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[75vh] space-y-5 overflow-y-auto px-6 py-5">
          <div className="flex items-start gap-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
            <div className="text-xs leading-relaxed text-[#0F172A]">
              <span className="font-semibold text-[#16A34A]">纯本地离线归档保护已锁定开启：</span>
              所有网页快照净化与结构化提取均在本机完成，不向任何外部网站发起抓取或上报请求。
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              本地解析引擎
            </h3>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
              <div>
                <div className="text-sm font-medium text-[#0F172A]">优先使用本机后台解析服务</div>
                <div className="text-xs text-[#475569]">
                  关闭时直接使用内置浏览器离线引擎；开启后将优先连接本机 127.0.0.1 服务
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.preferLocalPythonService}
                onChange={(e) =>
                  setDraft({ ...draft, preferLocalPythonService: e.target.checked })
                }
                className="h-4 w-4 accent-[#0F172A]"
              />
            </label>

            <div>
              <label
                htmlFor="settings-local-service-url"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                本地解析服务地址（可选）
              </label>
              <div className="flex gap-2">
                <input
                  id="settings-local-service-url"
                  type="text"
                  value={draft.localServiceUrl}
                  onChange={(e) => setDraft({ ...draft, localServiceUrl: e.target.value })}
                  placeholder="http://127.0.0.1:8787"
                  className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing}
                  className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F3F4F6] disabled:opacity-50"
                >
                  {testing ? '检测中...' : '检测连接'}
                </button>
              </div>
              {testResult && (
                <p
                  className={`mt-1.5 flex items-center gap-1.5 text-xs ${
                    testResult.connected ? 'text-[#16A34A]' : 'text-[#475569]'
                  }`}
                >
                  {testResult.connected && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {testResult.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-3 border-t border-[#E5E7EB] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              可选本地模型与归档默认项
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="settings-model-base-url"
                  className="mb-1 block text-xs font-medium text-[#0F172A]"
                >
                  本地模型接口地址
                </label>
                <input
                  id="settings-model-base-url"
                  type="text"
                  value={draft.modelBaseUrl}
                  onChange={(e) => setDraft({ ...draft, modelBaseUrl: e.target.value })}
                  placeholder="http://127.0.0.1:11434/v1"
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="settings-model-name"
                  className="mb-1 block text-xs font-medium text-[#0F172A]"
                >
                  模型名称
                </label>
                <input
                  id="settings-model-name"
                  type="text"
                  value={draft.modelName}
                  onChange={(e) => setDraft({ ...draft, modelName: e.target.value })}
                  placeholder="qwen2.5:7b"
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-model-api-key"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                访问凭据（可选，仅保存在本机浏览器）
              </label>
              <input
                id="settings-model-api-key"
                type="password"
                autoComplete="off"
                value={draft.modelApiKey}
                onChange={(e) => setDraft({ ...draft, modelApiKey: e.target.value })}
                placeholder="默认留空，如需鉴权请手动输入"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-default-source-url"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                默认来源标注地址
              </label>
              <input
                id="settings-default-source-url"
                type="text"
                value={draft.defaultSourceUrl}
                onChange={(e) => setDraft({ ...draft, defaultSourceUrl: e.target.value })}
                placeholder="https://example.com/guide"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3 text-xs leading-relaxed text-[#475569]">
            <div className="font-medium text-[#0F172A]">开源归属与许可说明</div>
            <p className="mt-1">
              Powered by Crawl4AI 归档规范（开源协议 Apache-2.0，UncleCode &amp; Crawl4AI Contributors，上游项目{' '}
              <a
                href="https://github.com/unclecode/crawl4ai"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-[#0F172A]"
              >
                unclecode/crawl4ai
              </a>
              ）。完整署名声明请查阅软件根目录 NOTICE.txt。
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F9FAFB] hover:text-[#0F172A]"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
            >
              保存设置
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
