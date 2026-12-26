import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import { archiveHtmlDocument, unwrapMhtmlIfNeeded } from './lib/archiverEngine';
import { DEFAULT_EXTRACT_OPTIONS } from './types/archive';

beforeEach(() => {
  window.localStorage.clear();
});

describe('archiverEngine 离线 HTML 净化与提取引擎', () => {
  it('能剔除导航/广告/脚本并生成带 YAML 文档头的高保真 Markdown 与结构化 JSON', () => {
    const noisyHtml = `<!doctype html>
    <html>
      <head>
        <title>测试归档文档</title>
        <meta name="author" content="王明" />
        <meta name="description" content="离线快照净化测试摘要。" />
        <style>.ad { color: red; }</style>
      </head>
      <body>
        <nav><a href="https://example.com/nav">导航链接</a></nav>
        <div class="ad-banner">广告横幅内容</div>
        <main>
          <article>
            <h1>测试归档文档</h1>
            <p>这是正文核心段落，发布日期：2026-08-01。</p>
            <blockquote>重要引用观点</blockquote>
            <table>
              <tr><th>指标</th><th>数值</th></tr>
              <tr><td>去噪率</td><td>75%</td></tr>
            </table>
            <pre><code class="language-ts">const ok = true;</code></pre>
            <p>详情见 <a href="https://example.com/guide">参考指南</a>。</p>
          </article>
        </main>
        <footer>页脚版权声明</footer>
        <script>console.log("noise_script");</script>
      </body>
    </html>`;

    const doc = archiveHtmlDocument({
      rawInput: noisyHtml,
      sourceUrl: 'https://example.com/guide',
      options: DEFAULT_EXTRACT_OPTIONS,
    });

    expect(doc.title).toBe('测试归档文档');
    expect(doc.markdown).toContain('---');
    expect(doc.markdown).toContain('title: "测试归档文档"');
    expect(doc.markdown).toContain('# 测试归档文档');
    expect(doc.markdown).toContain('| 指标 | 数值 |');
    expect(doc.markdown).toContain('```ts');
    expect(doc.markdown).toContain('> 重要引用观点');
    expect(doc.markdown).toContain('[参考指南](https://example.com/guide)');
    expect(doc.markdown).not.toContain('广告横幅内容');
    expect(doc.markdown).not.toContain('页脚版权声明');
    expect(doc.markdown).not.toContain('noise_script');

    expect(doc.structured.tables).toHaveLength(1);
    expect(doc.structured.tables[0].headers).toEqual(['指标', '数值']);
    expect(doc.structured.links).toHaveLength(1);
    expect(doc.structured.codeBlocks).toHaveLength(1);
    expect(doc.structured.customFields['版本或日期']).toContain('2026-08-01');
    expect(doc.stats.removedNodes).toBeGreaterThanOrEqual(4);
    expect(doc.stats.noiseReductionPercent).toBeGreaterThan(10);
  });

  it('能解析 MHTML 快照中的主体 HTML 与来源地址', () => {
    const mhtml = [
      'MIME-Version: 1.0',
      'Snapshot-Content-Location: https://example.com/snapshot',
      'Content-Type: multipart/related; boundary="----=_NextPart"',
      '',
      '------=_NextPart',
      'Content-Type: text/html; charset="utf-8"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      '<html><body><article><h1>MHTML =E6=B5=8B=E8=AF=95</h1><p>Content ok.</p></article></body></html>',
      '------=_NextPart--',
    ].join('\r\n');

    const unwrapped = unwrapMhtmlIfNeeded(mhtml);
    expect(unwrapped.detectedUrl).toBe('https://example.com/snapshot');
    expect(unwrapped.html).toContain('<h1>MHTML 测试</h1>');
  });
});

describe('SuperAI 网页归档通 UI 工作台', () => {
  it('初始保持优雅空态，不预塞假数据，支持一键载入示例网页并切换三大视图', async () => {
    render(<App />);

    // Verify empty initial state
    expect(screen.getByText('开始你的第一次离线网页归档')).toBeInTheDocument();
    expect(screen.getByText('知识库为空')).toBeInTheDocument();

    // Load sample webpage
    fireEvent.click(screen.getByRole('button', { name: '一键载入示例网页' }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('企业级本地知识库网页归档实践指南')).toBeInTheDocument();
    });

    // Switch to Structured Data view and add a custom field
    fireEvent.click(screen.getAllByRole('button', { name: '结构化数据' })[0]);
    expect(screen.getByText('自定义字段模板抽取')).toBeInTheDocument();

    const fieldInput = screen.getByLabelText('新增提取字段名');
    fireEvent.change(fieldInput, { target: { value: '合规' } });
    fireEvent.click(screen.getByRole('button', { name: '添加字段' }));

    await waitFor(() => {
      expect(screen.getByText('合规')).toBeInTheDocument();
    });

    // Switch to Diff Compare view
    fireEvent.click(screen.getAllByRole('button', { name: '净化对比' })[0]);
    expect(screen.getByText('噪声剥离明细')).toBeInTheDocument();
    expect(screen.getByText('净化前 · 原始网页提取文本')).toBeInTheDocument();
  });

  it('支持粘贴自定义 HTML 源码与全文检索知识库', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '粘贴源码' }));
    const textarea = screen.getByLabelText('网页 HTML 源码');
    fireEvent.change(textarea, {
      target: {
        value:
          '<main><h1>自定义粘贴测试页</h1><p>这是一段包含独特关键词“量子索引”的正文。</p></main>',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: '立即净化并归档' }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('自定义粘贴测试页')).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText('全文检索归档知识库');
    fireEvent.change(searchInput, { target: { value: '量子索引' } });
    expect(screen.getAllByText('自定义粘贴测试页').length).toBeGreaterThanOrEqual(1);

    fireEvent.change(searchInput, { target: { value: '不存在的词条XYZ' } });
    expect(screen.getByText(/未找到匹配/)).toBeInTheDocument();
  });

  it('设置弹窗所有凭据字段默认为空、密码框掩码且支持 Escape 关闭', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: '打开设置' }));
    expect(screen.getByRole('dialog', { name: '应用设置' })).toBeInTheDocument();

    const apiKeyInput = screen.getByLabelText(/访问凭据/) as HTMLInputElement;
    expect(apiKeyInput.type).toBe('password');
    expect(apiKeyInput.value).toBe('');

    const modelUrlInput = screen.getByLabelText('本地模型接口地址') as HTMLInputElement;
    expect(modelUrlInput.value).toBe('');
    expect(modelUrlInput.placeholder).toBe('http://127.0.0.1:11434/v1');

    const defaultSourceInput = screen.getByLabelText('默认来源标注地址') as HTMLInputElement;
    expect(defaultSourceInput.value).toBe('');
    expect(defaultSourceInput.placeholder).toBe('https://example.com/guide');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '应用设置' })).not.toBeInTheDocument();
  });
});
