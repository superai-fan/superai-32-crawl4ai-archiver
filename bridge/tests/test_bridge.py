"""离线桥接服务测试：验证 HTML 净化、Markdown 生成、结构化提取、预设增查删与批量归档。"""

from __future__ import annotations

import pathlib
import sys

from fastapi.testclient import TestClient

ROOT_DIR = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from server import app  # noqa: E402

client = TestClient(app)

SAMPLE_NOISY_HTML = """<!doctype html>
<html lang="zh-CN">
<head>
  <title>本地知识库归档实践指南</title>
  <meta name="author" content="陈林" />
  <meta name="description" content="介绍如何将离线网页快照净化为高保真 Markdown 与结构化 JSON 条目。" />
  <meta name="keywords" content="知识归档,正文净化,离线处理" />
  <style>.ad-banner { display: block; color: red; }</style>
</head>
<body>
  <nav class="navbar">
    <a href="https://example.com/home">首页</a>
    <a href="https://example.com/pricing">定价</a>
  </nav>
  <div class="ad-banner">限时推广广告位：立即订阅优惠</div>
  <aside class="sidebar">
    <h3>热门推荐</h3>
    <a href="https://example.com/promo">推广链接</a>
  </aside>
  <main>
    <article>
      <h1>本地知识库归档实践指南</h1>
      <p>在个人与团队知识管理中，原始网页快照往往夹杂大量导航、广告与脚本噪声。适用人群：研发工程师与知识库维护团队。</p>
      <blockquote>高质量的知识归档核心在于保真留存结构信息，同时彻底剔除界面噪声。</blockquote>
      <h2>核心处理流程</h2>
      <ul>
        <li>解析本地 HTML 或 MHTML 快照节点树</li>
        <li>剔除导航栏、页脚、广告与脚本片段</li>
        <li>输出带文档头的干净 Markdown 与结构化数据</li>
      </ul>
      <h2>性能基准对比</h2>
      <table>
        <thead>
          <tr><th>处理阶段</th><th>耗时</th><th>精简率</th></tr>
        </thead>
        <tbody>
          <tr><td>噪声节点过滤</td><td>12ms</td><td>64%</td></tr>
          <tr><td>Markdown 序列化</td><td>8ms</td><td>71%</td></tr>
        </tbody>
      </table>
      <h2>配置示例</h2>
      <pre><code class="language-json">{
  "version": "v2.4.0",
  "offline": true
}</code></pre>
      <p>更多规范请查阅 <a href="https://example.com/guide">归档标准手册</a>，发布日期：2026-05-18。</p>
    </article>
  </main>
  <footer class="site-footer">
    <p>版权所有 2026 示例站点 · 隐私政策 · 联系我们</p>
  </footer>
  <script>console.log("tracking_noise_script");</script>
</body>
</html>
"""


def test_health_endpoint() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["mode"] == "offline_local"
    assert data["outbound_network"] is False
    assert data["preset_count"] >= 3


def test_presets_crud() -> None:
    list_resp = client.get("/api/presets")
    assert list_resp.status_code == 200
    initial_count = len(list_resp.json()["presets"])
    assert initial_count >= 3

    create_resp = client.post(
        "/api/presets",
        json={
            "name": "合规周报归档模板",
            "description": "提取周报关键指标与表格",
            "options": {
                "prune_noise": True,
                "remove_nav_footer": True,
                "remove_ads_sidebar": True,
                "include_frontmatter": True,
                "pruning_level": "strict",
                "schema_fields": ["核心主题", "版本或日期", "关键结论"],
            },
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()["preset"]
    preset_id = created["id"]
    assert created["name"] == "合规周报归档模板"

    del_resp = client.delete(f"/api/presets/{preset_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

    missing_resp = client.delete(f"/api/presets/{preset_id}")
    assert missing_resp.status_code == 404


def test_archive_extract_prunes_noise_and_extracts_structure() -> None:
    resp = client.post(
        "/api/archive/extract",
        json={
            "html": SAMPLE_NOISY_HTML,
            "source_url": "https://example.com/guide",
            "options": {
                "prune_noise": True,
                "remove_nav_footer": True,
                "remove_ads_sidebar": True,
                "include_frontmatter": True,
                "include_images": True,
                "include_links": True,
                "pruning_level": "balanced",
                "schema_fields": ["核心主题", "目标读者", "版本或日期", "作者"],
            },
        },
    )
    assert resp.status_code == 200
    result = resp.json()["result"]

    md = result["markdown"]
    assert md.startswith("---")
    assert 'title: "本地知识库归档实践指南"' in md
    assert "# 本地知识库归档实践指南" in md
    assert "## 核心处理流程" in md
    assert "| 处理阶段 | 耗时 | 精简率 |" in md
    assert "```json" in md
    assert "> 高质量的知识归档核心在于保真留存结构信息" in md
    assert "[归档标准手册](https://example.com/guide)" in md

    # Noise must be removed
    assert "tracking_noise_script" not in md
    assert "限时推广广告位" not in md
    assert "版权所有 2026 示例站点" not in md
    assert "热门推荐" not in md

    structured = result["structured"]
    assert structured["title"] == "本地知识库归档实践指南"
    assert structured["author"] == "陈林"
    assert len(structured["tables"]) == 1
    assert structured["tables"][0]["headers"] == ["处理阶段", "耗时", "精简率"]
    assert len(structured["tables"][0]["rows"]) == 2
    assert len(structured["links"]) == 1
    assert structured["links"][0]["href"] == "https://example.com/guide"
    assert len(structured["code_blocks"]) == 1
    assert structured["code_blocks"][0]["language"] == "json"
    assert structured["custom_fields"]["作者"] == "陈林"
    assert "2026-05-18" in structured["custom_fields"]["版本或日期"]

    stats = result["stats"]
    assert stats["removed_nodes"] >= 5
    assert stats["noise_reduction_ratio"] > 0.2


def test_extract_empty_html_returns_400() -> None:
    resp = client.post(
        "/api/archive/extract",
        json={"html": "   ", "source_url": "https://example.com/empty"},
    )
    assert resp.status_code == 400


def test_jobs_and_batch_endpoints() -> None:
    job_resp = client.post(
        "/api/jobs",
        json={
            "html": SAMPLE_NOISY_HTML,
            "source_url": "https://example.com/guide",
        },
    )
    assert job_resp.status_code == 201
    job = job_resp.json()["job"]
    assert job["status"] == "completed"
    assert job["title"] == "本地知识库归档实践指南"

    get_resp = client.get(f"/api/jobs/{job['id']}")
    assert get_resp.status_code == 200
    assert get_resp.json()["job"]["id"] == job["id"]

    not_found = client.get("/api/jobs/job-does-not-exist")
    assert not_found.status_code == 404

    batch_resp = client.post(
        "/api/batch",
        json={
            "items": [
                {"html": "<html><body><article><h1>文档一</h1><p>正文一内容用于测试归档。</p></article></body></html>", "source_url": "https://example.com/doc-1"},
                {"html": "<html><body><article><h1>文档二</h1><p>正文二内容用于批量验证。</p></article></body></html>", "source_url": "https://example.com/doc-2"},
            ]
        },
    )
    assert batch_resp.status_code == 201
    batch_data = batch_resp.json()
    assert batch_data["count"] == 2
    assert batch_data["jobs"][0]["title"] == "文档一"
    assert batch_data["jobs"][1]["title"] == "文档二"

    list_resp = client.get("/api/jobs")
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] >= 3
