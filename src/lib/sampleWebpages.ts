export interface SampleWebpage {
  id: string;
  label: string;
  category: string;
  sourceUrl: string;
  fileName: string;
  html: string;
}

export const SAMPLE_WEBPAGES: SampleWebpage[] = [
  {
    id: 'sample-rag-guide',
    label: '企业知识库归档实践指南',
    category: '技术专栏',
    sourceUrl: 'https://example.com/guide/knowledge-archive',
    fileName: 'knowledge-archive-guide.html',
    html: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>企业级本地知识库网页归档实践指南</title>
  <meta name="author" content="林致远" />
  <meta name="description" content="系统梳理离线网页快照去噪、高保真 Markdown 留存与结构化知识条目提取的标准方法，帮助团队构建高质量离线资料库。" />
  <meta name="keywords" content="知识库归档,网页净化,Markdown规范,离线文档" />
  <style>
    .site-nav { background: #111; color: #fff; padding: 12px; }
    .ad-banner { border: 1px dashed #999; padding: 16px; }
  </style>
</head>
<body>
  <nav class="site-nav navbar">
    <a href="https://example.com/">首页</a>
    <a href="https://example.com/products">产品矩阵</a>
    <a href="https://example.com/pricing">价格方案</a>
    <a href="https://example.com/login">登录账号</a>
  </nav>

  <div class="ad-banner promo-slot">
    <strong>限时推广：</strong> 立即升级年度会员享 5 折优惠！点击领取专属礼包。
  </div>

  <div class="cookie-banner">
    本站点使用 Cookie 优化浏览体验，继续访问即表示同意隐私条款。
  </div>

  <aside class="sidebar related-posts">
    <h3>热门排行</h3>
    <ul>
      <li><a href="https://example.com/hot-1">点击查看本周热文 TOP10</a></li>
      <li><a href="https://example.com/hot-2">订阅每周精选邮件简报</a></li>
    </ul>
  </aside>

  <main>
    <article>
      <h1>企业级本地知识库网页归档实践指南</h1>
      <p>在日常研发与行业研究过程中，直接保存的完整网页往往包含超过 60% 的导航栏、侧边推荐、广告脚本与页脚版权噪声。面向研发团队、产品经理与知识库维护者，建立一套<strong>离线可控、结构清晰</strong>的归档流程至关重要。</p>
      <blockquote>好的知识归档不是简单保存整张网页，而是保留有价值的标题骨架、数据表格、代码片段与出处链接，同时彻底剥离视觉噪声。</blockquote>

      <h2>一、三步完成高质量正文净化</h2>
      <ol>
        <li><strong>结构识别与降噪</strong>：自动剔除导航、页脚、侧栏、广告横幅、隐藏脚本与内联样式。</li>
        <li><strong>高保真 Markdown 留存</strong>：完整保留多级标题、引用块、列表层级、代码块语言标注与规范表格。</li>
        <li><strong>结构化知识抽取</strong>：按团队自定义字段模板自动提取摘要、要点、版本日期与参考链接表。</li>
      </ol>

      <h2>二、不同归档策略效果对比</h2>
      <table>
        <thead>
          <tr>
            <th>归档策略</th>
            <th>平均去噪率</th>
            <th>表格与代码保真度</th>
            <th>适用场景</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>原始网页直接保存</td>
            <td>0%</td>
            <td>依赖外部资源</td>
            <td>临时离线留底</td>
          </tr>
          <tr>
            <td>纯文本复制粘贴</td>
            <td>48%</td>
            <td>结构与表格丢失</td>
            <td>零散摘录</td>
          </tr>
          <tr>
            <td>SuperAI 正文净化归档</td>
            <td>72%</td>
            <td>高保真本地留存</td>
            <td>团队知识库与检索问答</td>
          </tr>
        </tbody>
      </table>

      <h2>三、推荐的归档文档头规范</h2>
      <p>为便于后续在本地知识库中按来源与时间检索，建议统一附加标准 YAML 文档头，发布日期：2026-06-12，规范版本：v2.1.0。</p>
      <pre><code class="language-yaml">title: "企业级本地知识库网页归档实践指南"
source_url: "https://example.com/guide/knowledge-archive"
tags: ["知识库归档", "网页净化", "离线文档"]
offline_verified: true</code></pre>

      <h2>四、合规与参考资料</h2>
      <p>所有归档动作均应在本地快照上完成，严禁绕过站点访问限制。更多排版与命名规范可查阅 <a href="https://example.com/guide/naming-spec">知识库命名规范手册</a> 与 <a href="https://example.com/guide/table-format">表格清洗参考说明</a>。</p>
    </article>
  </main>

  <section class="comments-section">
    <h3>评论区 (128)</h3>
    <p>游客A：沙发！顺便推广一下我的个人站点...</p>
  </section>

  <footer class="site-footer">
    <p>© 2026 Example Tech Media. 保留所有权利 · 隐私协议 · 商务合作</p>
  </footer>
  <script>
    window.__analytics_id = "demo_noise_001";
    console.log("page_view_event");
  </script>
</body>
</html>`,
  },
  {
    id: 'sample-release-notes',
    label: '产品版本更新日志 v3.4',
    category: '版本公告',
    sourceUrl: 'https://example.com/releases/v3-4',
    fileName: 'release-notes-v3.4.html',
    html: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>桌面文档协作平台 v3.4 更新日志</title>
  <meta name="author" content="产品发布团队" />
  <meta name="description" content="v3.4 版本带来离线全文检索加速、多表格无损导出与自定义知识卡片模板。" />
  <meta name="keywords" content="更新日志,版本发布,离线检索,性能优化" />
</head>
<body>
  <header class="topbar">
    <a href="https://example.com/">返回官网</a>
    <a href="https://example.com/download">下载客户端</a>
  </header>
  <div class="newsletter-popup">订阅产品更新提醒，第一时间获取内测资格！</div>
  <main>
    <article>
      <h1>桌面文档协作平台 v3.4 更新日志</h1>
      <p>发布日期：2026-07-08。本次升级面向重度知识管理用户与本地文档团队，重点优化离线解析吞吐率与批量归档体验。</p>
      <h2>重点新特性</h2>
      <ul>
        <li><strong>离线检索引擎升级</strong>：千篇归档文档关键词检索响应时间缩短至 15ms 以内。</li>
        <li><strong>表格结构自动识别</strong>：自动清洗合并单元格并输出标准 Markdown 与结构化 JSON 数据集。</li>
        <li><strong>批量打包导出</strong>：支持一键生成含索引清单的本地知识包，便于跨设备备份。</li>
      </ul>
      <h2>核心性能指标提升</h2>
      <table>
        <thead>
          <tr><th>测试项</th><th>v3.3 耗时</th><th>v3.4 耗时</th><th>提升幅度</th></tr>
        </thead>
        <tbody>
          <tr><td>单页快照净化 (120KB)</td><td>42ms</td><td>14ms</td><td>66.7%</td></tr>
          <tr><td>50 篇文档全文搜索</td><td>31ms</td><td>9ms</td><td>71.0%</td></tr>
          <tr><td>批量导出归档包</td><td>540ms</td><td>190ms</td><td>64.8%</td></tr>
        </tbody>
      </table>
      <h2>升级与迁移说明</h2>
      <p>注意事项：原有自定义模板无需手动迁移，系统会在首次启动时自动兼容。如需查看详细变更清单，请访问 <a href="https://example.com/releases/migration-v3-4">升级迁移指南</a>。</p>
    </article>
  </main>
  <footer class="footer">
    <p>联系客服 · 服务条款 · 站点地图</p>
  </footer>
  <script>var bannerFlag = true;</script>
</body>
</html>`,
  },
  {
    id: 'sample-benchmark-report',
    label: '行业调研数据摘录报告',
    category: '研究报告',
    sourceUrl: 'https://example.com/research/2026-doc-workflow',
    fileName: 'research-report-2026.html',
    html: `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>2026 个人与团队知识沉淀效率调研报告</title>
  <meta name="author" content="效率研究院" />
  <meta name="description" content="调研 1,200 名知识工作者在网页资料收藏、整理与二次检索中的核心痛点与最佳实践。" />
  <meta name="keywords" content="行业调研,知识沉淀,资料整理,团队效率" />
</head>
<body>
  <nav class="navbar">
    <a href="https://example.com/research">全部报告</a>
    <a href="https://example.com/about">关于我们</a>
  </nav>
  <aside class="sponsor-sidebar">赞助商广告：云端协作限时免费试用 30 天</aside>
  <main>
    <article>
      <h1>2026 个人与团队知识沉淀效率调研报告</h1>
      <p>适用人群：信息分析师、研发负责人与知识运营团队。报告基于 2026 年第二季度对 1,200 名一线从业者的问卷与访谈整理而成。</p>
      <blockquote>高达 78% 的受访者表示，“收藏即吃灰”的最大原因并非资料不足，而是网页原文冗杂、缺乏统一结构与可检索摘要。</blockquote>
      <h2>核心发现</h2>
      <ul>
        <li>经过正文净化与结构化标签整理的资料，二次复查率提升 3.2 倍。</li>
        <li>超过 65% 的政企与研发团队明确要求归档工具支持 100% 本地离线运行。</li>
        <li>带标准文档头的 Markdown 与结构化 JSON 是最受青睐的长期归档格式。</li>
      </ul>
      <h2>受访者工具诉求分布</h2>
      <table>
        <thead>
          <tr><th>核心诉求</th><th>占比</th><th>优先级</th></tr>
        </thead>
        <tbody>
          <tr><td>一键去除网页广告与导航噪声</td><td>86%</td><td>P0</td></tr>
          <tr><td>本地离线处理、不上传外网</td><td>79%</td><td>P0</td></tr>
          <tr><td>自动提取表格与自定义字段</td><td>64%</td><td>P1</td></tr>
        </tbody>
      </table>
      <p>完整附录指标请参考 <a href="https://example.com/research/appendix">调研方法与样本说明</a>。</p>
    </article>
  </main>
  <div class="share-toolbar">分享到社交平台 · 点赞 · 收藏 · 转发</div>
  <footer class="site-footer">Copyright 2026 Research Lab.</footer>
</body>
</html>`,
  },
];
