"""SuperAI 网页归档通 — 纯本地离线网页快照净化与结构化提取服务。

零外网请求：仅依赖 Python 标准库 html.parser 与 FastAPI，不引入任何出网客户端。
开源归属：基于 Crawl4AI (Apache-2.0) 归档理念构建，详见根目录 NOTICE.txt。
"""

from __future__ import annotations

import datetime as dt
import re
import uuid
from dataclasses import dataclass, field
from html.parser import HTMLParser
from typing import Any, Dict, List, Literal, Optional, Tuple

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# Data Models
# ---------------------------------------------------------------------------

PruningLevel = Literal["relaxed", "balanced", "strict"]


class ExtractOptions(BaseModel):
    prune_noise: bool = True
    remove_nav_footer: bool = True
    remove_ads_sidebar: bool = True
    include_frontmatter: bool = True
    include_images: bool = True
    include_links: bool = True
    pruning_level: PruningLevel = "balanced"
    schema_fields: List[str] = Field(
        default_factory=lambda: ["核心主题", "目标读者", "关键结论", "版本或日期"]
    )


class ExtractRequest(BaseModel):
    html: str = Field(..., min_length=1, description="原始网页 HTML 快照内容")
    source_url: str = Field(default="https://example.com/guide", description="来源标注地址（仅用于元数据记录，不发起网络请求）")
    title: Optional[str] = Field(default=None, description="可选覆盖标题")
    options: ExtractOptions = Field(default_factory=ExtractOptions)


class PresetCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = Field(default="", max_length=240)
    options: ExtractOptions = Field(default_factory=ExtractOptions)


class PresetItem(PresetCreate):
    id: str
    builtin: bool = False
    created_at: str


class JobCreateRequest(BaseModel):
    html: str = Field(..., min_length=1)
    source_url: str = Field(default="https://example.com/guide")
    title: Optional[str] = None
    options: ExtractOptions = Field(default_factory=ExtractOptions)


class BatchItem(BaseModel):
    html: str = Field(..., min_length=1)
    source_url: str = Field(default="https://example.com/guide")
    title: Optional[str] = None


class BatchRequest(BaseModel):
    items: List[BatchItem] = Field(..., min_length=1, max_length=50)
    options: ExtractOptions = Field(default_factory=ExtractOptions)


# ---------------------------------------------------------------------------
# Pure Stdlib HTML Noise Pruning & Structured Markdown Extractor
# ---------------------------------------------------------------------------

ALWAYS_DROP_TAGS = {"script", "style", "noscript", "template", "iframe", "svg", "canvas", "object", "embed"}
NAV_FOOTER_TAGS = {"nav", "footer", "header"}
AD_SIDEBAR_TAGS = {"aside", "form", "button"}
VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}

NOISE_ATTR_PATTERN = re.compile(
    r"(?:^|[\s_-])(?:ad|ads|advert|advertisement|banner|promo|sponsor|sidebar|side-bar|"
    r"cookie|consent|popup|modal|newsletter|subscribe|social|share|toolbar|breadcrumb|"
    r"related-posts|recommend|comment|comments|footer|navbar|topbar|menu)(?:$|[\s_-])",
    re.IGNORECASE,
)


@dataclass
class _DomNode:
    tag: str
    attrs: Dict[str, str] = field(default_factory=dict)
    children: List[Any] = field(default_factory=list)  # _DomNode | str
    parent: Optional["_DomNode"] = None


class _TreeBuilder(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = _DomNode(tag="document")
        self._stack: List[_DomNode] = [self.root]

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        node = _DomNode(tag=t, attrs=attr_map, parent=self._stack[-1])
        self._stack[-1].children.append(node)
        if t not in VOID_TAGS:
            self._stack.append(node)

    def handle_startendtag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        node = _DomNode(tag=t, attrs=attr_map, parent=self._stack[-1])
        self._stack[-1].children.append(node)

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        for idx in range(len(self._stack) - 1, 0, -1):
            if self._stack[idx].tag == t:
                del self._stack[idx:]
                break

    def handle_data(self, data: str) -> None:
        if data:
            self._stack[-1].children.append(data)


def _collapse_ws(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _node_text(node: _DomNode) -> str:
    parts: List[str] = []

    def walk(cur: Any) -> None:
        if isinstance(cur, str):
            parts.append(cur)
        elif isinstance(cur, _DomNode):
            if cur.tag in ALWAYS_DROP_TAGS:
                return
            for ch in cur.children:
                walk(ch)

    walk(node)
    return _collapse_ws("".join(parts))


def _raw_code_text(node: _DomNode) -> str:
    parts: List[str] = []

    def walk(cur: Any) -> None:
        if isinstance(cur, str):
            parts.append(cur)
        elif isinstance(cur, _DomNode):
            if cur.tag == "br":
                parts.append("\n")
            else:
                for ch in cur.children:
                    walk(ch)

    walk(node)
    return "".join(parts).strip("\n")


def _find_first(node: _DomNode, tags: Tuple[str, ...]) -> Optional[_DomNode]:
    for ch in node.children:
        if isinstance(ch, _DomNode):
            if ch.tag in tags:
                return ch
            found = _find_first(ch, tags)
            if found is not None:
                return found
    return None


def _collect_meta(root: _DomNode) -> Dict[str, str]:
    meta: Dict[str, str] = {}

    def walk(cur: _DomNode) -> None:
        for ch in cur.children:
            if isinstance(ch, _DomNode):
                if ch.tag == "title" and "title" not in meta:
                    txt = _node_text(ch)
                    if txt:
                        meta["title"] = txt
                elif ch.tag == "meta":
                    name = (ch.attrs.get("name") or ch.attrs.get("property") or "").lower().strip()
                    content = ch.attrs.get("content", "").strip()
                    if name and content and name not in meta:
                        meta[name] = content
                walk(ch)

    walk(root)
    return meta


def _is_noise_node(node: _DomNode, options: ExtractOptions) -> Optional[str]:
    if node.tag in ALWAYS_DROP_TAGS:
        return "script_style"
    if not options.prune_noise:
        return None
    if options.remove_nav_footer and node.tag in NAV_FOOTER_TAGS:
        # Keep <header> inside <article> if it contains an <h1>
        if node.tag == "header" and _find_first(node, ("h1",)) is not None:
            return None
        return "nav_footer"
    if options.remove_ads_sidebar and node.tag in AD_SIDEBAR_TAGS:
        return "ads_sidebar"

    cls_id = f"{node.attrs.get('class', '')} {node.attrs.get('id', '')} {node.attrs.get('role', '')}".strip()
    if options.remove_ads_sidebar and cls_id and NOISE_ATTR_PATTERN.search(cls_id):
        # Avoid dropping the primary <article> or <main> container
        if node.tag not in ("article", "main", "body", "html"):
            return "ads_sidebar"

    if node.attrs.get("aria-hidden", "").lower() == "true":
        return "hidden_noise"
    style = node.attrs.get("style", "").replace(" ", "").lower()
    if "display:none" in style or "visibility:hidden" in style:
        return "hidden_noise"
    return None


def _prune_tree(
    node: _DomNode,
    options: ExtractOptions,
    removed_counts: Dict[str, int],
    removed_samples: List[Dict[str, str]],
) -> Optional[_DomNode]:
    reason = _is_noise_node(node, options)
    if reason is not None:
        removed_counts[reason] = removed_counts.get(reason, 0) + 1
        preview = _node_text(node)[:90]
        if len(removed_samples) < 12:
            removed_samples.append({
                "tag": node.tag,
                "reason": reason,
                "preview": preview or f"<{node.tag}> 冗余节点",
            })
        return None

    cloned = _DomNode(tag=node.tag, attrs=dict(node.attrs))
    for ch in node.children:
        if isinstance(ch, str):
            cloned.children.append(ch)
        elif isinstance(ch, _DomNode):
            kept = _prune_tree(ch, options, removed_counts, removed_samples)
            if kept is not None:
                kept.parent = cloned
                cloned.children.append(kept)

    # Strict pruning removes ultra-short pure-link boilerplate divs
    if options.prune_noise and options.pruning_level == "strict" and cloned.tag in ("div", "section"):
        text = _node_text(cloned)
        if text and len(text) < 40:
            has_heading_or_data = _find_first(cloned, ("h1", "h2", "h3", "h4", "table", "pre", "blockquote", "p")) is not None
            has_link = _find_first(cloned, ("a",)) is not None
            if has_link and not has_heading_or_data:
                removed_counts["low_density"] = removed_counts.get("low_density", 0) + 1
                return None

    return cloned


def _extract_inline_md(
    node: _DomNode,
    options: ExtractOptions,
    links: List[Dict[str, str]],
    images: List[Dict[str, str]],
) -> str:
    parts: List[str] = []
    for ch in node.children:
        if isinstance(ch, str):
            parts.append(re.sub(r"\s+", " ", ch))
        elif isinstance(ch, _DomNode):
            t = ch.tag
            if t == "br":
                parts.append("  \n")
            elif t in ("strong", "b"):
                inner = _extract_inline_md(ch, options, links, images).strip()
                if inner:
                    parts.append(f"**{inner}**")
            elif t in ("em", "i"):
                inner = _extract_inline_md(ch, options, links, images).strip()
                if inner:
                    parts.append(f"*{inner}*")
            elif t == "code":
                inner = _node_text(ch)
                if inner:
                    parts.append(f"`{inner}`")
            elif t in ("del", "s"):
                inner = _extract_inline_md(ch, options, links, images).strip()
                if inner:
                    parts.append(f"~~{inner}~~")
            elif t == "a":
                inner = _extract_inline_md(ch, options, links, images).strip()
                href = ch.attrs.get("href", "").strip()
                if href and not href.lower().startswith("javascript:"):
                    label = inner or href
                    links.append({"text": label, "href": href})
                    if options.include_links:
                        parts.append(f"[{label}]({href})")
                    else:
                        parts.append(label)
                elif inner:
                    parts.append(inner)
            elif t == "img":
                alt = ch.attrs.get("alt", "").strip() or "图片"
                src = ch.attrs.get("src", "").strip()
                if src:
                    images.append({"alt": alt, "src": src})
                    if options.include_images:
                        parts.append(f"![{alt}]({src})")
            else:
                parts.append(_extract_inline_md(ch, options, links, images))
    return "".join(parts)


def _extract_table(
    table_node: _DomNode,
    options: ExtractOptions,
    links: List[Dict[str, str]],
    images: List[Dict[str, str]],
) -> Tuple[str, Dict[str, Any]]:
    rows: List[List[str]] = []

    def collect_rows(cur: _DomNode) -> None:
        for ch in cur.children:
            if isinstance(ch, _DomNode):
                if ch.tag == "tr":
                    cells: List[str] = []
                    for cell in ch.children:
                        if isinstance(cell, _DomNode) and cell.tag in ("th", "td"):
                            cell_txt = _collapse_ws(_extract_inline_md(cell, options, links, images))
                            cells.append(cell_txt.replace("|", "\\|"))
                    if cells:
                        rows.append(cells)
                else:
                    collect_rows(ch)

    collect_rows(table_node)
    if not rows:
        return "", {"headers": [], "rows": []}

    col_count = max(len(r) for r in rows)
    normalized = [r + [""] * (col_count - len(r)) for r in rows]
    headers = normalized[0]
    body_rows = normalized[1:] if len(normalized) > 1 else []

    md_lines = [
        "| " + " | ".join(headers) + " |",
        "| " + " | ".join(["---"] * col_count) + " |",
    ]
    for r in body_rows:
        md_lines.append("| " + " | ".join(r) + " |")

    return "\n".join(md_lines), {"headers": headers, "rows": body_rows}


def _detect_code_lang(pre_node: _DomNode) -> str:
    candidates = [pre_node.attrs.get("class", "")]
    code_child = _find_first(pre_node, ("code",))
    if code_child is not None:
        candidates.append(code_child.attrs.get("class", ""))
    for cls in candidates:
        m = re.search(r"(?:language|lang)-([a-zA-Z0-9_+-]+)", cls)
        if m:
            return m.group(1).lower()
    return ""


def _render_list(
    list_node: _DomNode,
    options: ExtractOptions,
    links: List[Dict[str, str]],
    images: List[Dict[str, str]],
    list_items_out: List[str],
    depth: int = 0,
) -> str:
    ordered = list_node.tag == "ol"
    lines: List[str] = []
    indent = "  " * depth
    idx = 1
    for ch in list_node.children:
        if isinstance(ch, _DomNode) and ch.tag == "li":
            nested_blocks: List[str] = []
            inline_parts: List[str] = []
            for sub in ch.children:
                if isinstance(sub, _DomNode) and sub.tag in ("ul", "ol"):
                    nested_blocks.append(
                        _render_list(sub, options, links, images, list_items_out, depth + 1)
                    )
                elif isinstance(sub, _DomNode):
                    inline_parts.append(_extract_inline_md(sub, options, links, images))
                elif isinstance(sub, str):
                    inline_parts.append(re.sub(r"\s+", " ", sub))
            item_text = _collapse_ws("".join(inline_parts))
            if item_text:
                prefix = f"{idx}." if ordered else "-"
                lines.append(f"{indent}{prefix} {item_text}")
                if depth == 0:
                    list_items_out.append(item_text)
                idx += 1
            for nb in nested_blocks:
                if nb:
                    lines.append(nb)
    return "\n".join(lines)


def _escape_yaml(val: str) -> str:
    cleaned = val.replace("\n", " ").replace('"', '\\"').strip()
    return f'"{cleaned}"'


def _extract_custom_fields(
    schema_fields: List[str],
    title: str,
    summary: str,
    meta: Dict[str, str],
    headings: List[Dict[str, Any]],
    paragraphs: List[str],
    key_points: List[str],
) -> Dict[str, str]:
    result: Dict[str, str] = {}
    all_lines = paragraphs + key_points
    for raw_field in schema_fields:
        field_name = raw_field.strip()
        if not field_name:
            continue
        low = field_name.lower()
        value = ""

        # Direct colon / key-value match in content lines
        for line in all_lines:
            if line.startswith(f"{field_name}：") or line.startswith(f"{field_name}:"):
                value = line.split("：", 1)[-1].split(":", 1)[-1].strip()
                break

        if not value:
            if any(k in low for k in ("标题", "主题", "title", "topic")):
                value = title
            elif any(k in low for k in ("摘要", "概述", "summary", "结论")):
                value = summary or (key_points[0] if key_points else title)
            elif any(k in low for k in ("作者", "来源", "author")):
                value = meta.get("author", "文档作者（未署名）")
            elif any(k in low for k in ("日期", "时间", "版本", "date", "version")):
                date_match = re.search(
                    r"(20\d{2}[-/年]\d{1,2}(?:[-/月]\d{1,2}日?)?|v\d+\.\d+(?:\.\d+)?)",
                    " ".join([title] + all_lines),
                    re.IGNORECASE,
                )
                value = date_match.group(1) if date_match else meta.get("article:published_time", "未标注")
            elif any(k in low for k in ("标签", "关键词", "tag", "keyword")):
                value = meta.get("keywords", "、".join(h["text"] for h in headings[:3]) or "通用归档")
            elif any(k in low for k in ("读者", "受众", "audience")):
                matched = next((p for p in all_lines if any(w in p for w in ("适用", "面向", "开发者", "团队", "读者", "工程师", "用户"))), "")
                value = matched[:120] if matched else "通用知识库读者"
            else:
                # Try matching a heading or paragraph containing the field keyword
                matched_h = next((h["text"] for h in headings if field_name in h["text"]), "")
                if matched_h:
                    value = matched_h
                else:
                    matched_p = next((p for p in all_lines if field_name in p), "")
                    value = matched_p[:140] if matched_p else "未在正文中显式命中"

        result[field_name] = value
    return result


def extract_archive(req: ExtractRequest) -> Dict[str, Any]:
    html_text = req.html.strip()
    if not html_text:
        raise HTTPException(status_code=400, detail="HTML 内容不能为空")

    parser = _TreeBuilder()
    parser.feed(html_text)
    parser.close()

    meta = _collect_meta(parser.root)
    raw_plain_text = _node_text(parser.root)
    raw_chars = len(html_text)

    removed_counts: Dict[str, int] = {}
    removed_samples: List[Dict[str, str]] = []
    pruned_root = _prune_tree(parser.root, req.options, removed_counts, removed_samples)
    if pruned_root is None:
        pruned_root = _DomNode(tag="document")

    # Prefer <main> or <article> when available and substantive
    content_root = _find_first(pruned_root, ("main", "article"))
    if content_root is None or len(_node_text(content_root)) < 40:
        content_root = _find_first(pruned_root, ("body",)) or pruned_root

    blocks: List[str] = []
    headings: List[Dict[str, Any]] = []
    paragraphs: List[str] = []
    list_items: List[str] = []
    tables: List[Dict[str, Any]] = []
    code_blocks: List[Dict[str, str]] = []
    links: List[Dict[str, str]] = []
    images: List[Dict[str, str]] = []

    def render_blocks(node: _DomNode) -> None:
        for ch in node.children:
            if isinstance(ch, str):
                txt = _collapse_ws(ch)
                if txt and node.tag in ("body", "main", "article", "section", "div") and len(txt) > 12:
                    blocks.append(txt)
                    paragraphs.append(txt)
                continue

            t = ch.tag
            if t in ("h1", "h2", "h3", "h4", "h5", "h6"):
                level = int(t[1])
                txt = _collapse_ws(_extract_inline_md(ch, req.options, links, images))
                if txt:
                    headings.append({"level": level, "text": txt})
                    blocks.append(f"{'#' * level} {txt}")
            elif t == "p":
                txt = _collapse_ws(_extract_inline_md(ch, req.options, links, images))
                if txt:
                    paragraphs.append(_node_text(ch))
                    blocks.append(txt)
            elif t == "pre":
                lang = _detect_code_lang(ch)
                code = _raw_code_text(ch)
                if code:
                    code_blocks.append({"language": lang or "text", "code": code})
                    blocks.append(f"```{lang}\n{code}\n```")
            elif t == "blockquote":
                quote_txt = _collapse_ws(_extract_inline_md(ch, req.options, links, images))
                if quote_txt:
                    paragraphs.append(_node_text(ch))
                    blocks.append("\n".join(f"> {line}" for line in quote_txt.splitlines()))
            elif t in ("ul", "ol"):
                md_list = _render_list(ch, req.options, links, images, list_items)
                if md_list:
                    blocks.append(md_list)
            elif t == "table":
                md_table, table_obj = _extract_table(ch, req.options, links, images)
                if md_table:
                    tables.append(table_obj)
                    blocks.append(md_table)
            elif t == "hr":
                blocks.append("---")
            elif t == "img":
                alt = ch.attrs.get("alt", "").strip() or "图片"
                src = ch.attrs.get("src", "").strip()
                if src:
                    images.append({"alt": alt, "src": src})
                    if req.options.include_images:
                        blocks.append(f"![{alt}]({src})")
            elif t in ("head", "title", "meta", "link"):
                continue
            else:
                render_blocks(ch)

    render_blocks(content_root)

    resolved_title = (
        (req.title or "").strip()
        or (headings[0]["text"] if headings else "")
        or meta.get("title", "")
        or "未命名网页归档"
    )

    # Deduplicate links
    dedup_links: List[Dict[str, str]] = []
    seen_href: set[str] = set()
    for item in links:
        key = f"{item['text']}|{item['href']}"
        if key not in seen_href:
            seen_href.add(key)
            dedup_links.append(item)

    body_markdown = "\n\n".join(b for b in blocks if b.strip()).strip()
    clean_chars = len(body_markdown)
    noise_ratio = round(max(0.0, min(0.99, (raw_chars - clean_chars) / max(raw_chars, 1))), 4)
    now_iso = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()

    raw_keywords = [k.strip() for k in re.split(r"[,，;；]+", meta.get("keywords", "")) if k.strip()]
    tags = raw_keywords[:6] if raw_keywords else [h["text"][:16] for h in headings[1:4]]

    if req.options.include_frontmatter:
        tags_yaml = "[" + ", ".join(_escape_yaml(t) for t in tags) + "]"
        fm_lines = [
            "---",
            f"title: {_escape_yaml(resolved_title)}",
            f"source_url: {_escape_yaml(req.source_url)}",
            f"archived_at: {_escape_yaml(now_iso)}",
            f"author: {_escape_yaml(meta.get('author', '未知'))}",
            f"tags: {tags_yaml}",
            f"noise_reduction: {round(noise_ratio * 100, 1)}%",
            "---",
            "",
        ]
        full_markdown = "\n".join(fm_lines) + body_markdown
    else:
        full_markdown = body_markdown

    summary = meta.get("description", "").strip()
    if not summary and paragraphs:
        summary = paragraphs[0][:200]
    elif not summary:
        summary = body_markdown[:180]

    key_points: List[str] = []
    for item in list_items[:6]:
        if item not in key_points:
            key_points.append(item)
    if len(key_points) < 4:
        for h in headings:
            if h["level"] >= 2 and h["text"] not in key_points:
                key_points.append(h["text"])
            if len(key_points) >= 6:
                break

    custom_fields = _extract_custom_fields(
        req.options.schema_fields,
        resolved_title,
        summary,
        meta,
        headings,
        paragraphs,
        key_points,
    )

    word_count = len(re.findall(r"[\u4e00-\u9fff]|[A-Za-z0-9_]+", body_markdown))
    estimated_tokens = max(1, round(word_count * 1.25))

    return {
        "title": resolved_title,
        "source_url": req.source_url,
        "archived_at": now_iso,
        "markdown": full_markdown,
        "body_markdown": body_markdown,
        "raw_plain_text": raw_plain_text,
        "structured": {
            "title": resolved_title,
            "source_url": req.source_url,
            "summary": summary,
            "author": meta.get("author", ""),
            "tags": tags,
            "key_points": key_points,
            "headings": headings,
            "tables": tables,
            "links": dedup_links,
            "images": images,
            "code_blocks": code_blocks,
            "custom_fields": custom_fields,
        },
        "stats": {
            "raw_chars": raw_chars,
            "clean_chars": clean_chars,
            "noise_reduction_ratio": noise_ratio,
            "noise_reduction_percent": round(noise_ratio * 100, 1),
            "word_count": word_count,
            "estimated_tokens": estimated_tokens,
            "removed_nodes": sum(removed_counts.values()),
            "removed_breakdown": removed_counts,
            "removed_samples": removed_samples,
        },
    }


# ---------------------------------------------------------------------------
# FastAPI App & In-Memory Store
# ---------------------------------------------------------------------------

app = FastAPI(
    title="SuperAI 网页归档通本地解析服务",
    version="1.0.0",
    description="纯本地离线网页快照净化与结构化知识提取引擎（零外网请求）",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _default_presets() -> Dict[str, PresetItem]:
    now_iso = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    items = [
        PresetItem(
            id="preset-article",
            name="通用文章归档",
            description="保留标题层级、正文段落、代码块、表格与链接，剔除导航页脚与广告挂件。",
            builtin=True,
            created_at=now_iso,
            options=ExtractOptions(
                prune_noise=True,
                remove_nav_footer=True,
                remove_ads_sidebar=True,
                include_frontmatter=True,
                include_images=True,
                include_links=True,
                pruning_level="balanced",
                schema_fields=["核心主题", "目标读者", "关键结论", "版本或日期"],
            ),
        ),
        PresetItem(
            id="preset-tech-docs",
            name="技术文档精粹",
            description="面向开发手册与接口规范，强化代码片段、参数表格与版本信息抽取。",
            builtin=True,
            created_at=now_iso,
            options=ExtractOptions(
                prune_noise=True,
                remove_nav_footer=True,
                remove_ads_sidebar=True,
                include_frontmatter=True,
                include_images=False,
                include_links=True,
                pruning_level="strict",
                schema_fields=["核心主题", "版本或日期", "核心参数", "注意事项"],
            ),
        ),
        PresetItem(
            id="preset-minimal",
            name="极致纯文本净化",
            description="移除图片与低密度区块，输出最精炼的知识库文本条目。",
            builtin=True,
            created_at=now_iso,
            options=ExtractOptions(
                prune_noise=True,
                remove_nav_footer=True,
                remove_ads_sidebar=True,
                include_frontmatter=True,
                include_images=False,
                include_links=False,
                pruning_level="strict",
                schema_fields=["核心主题", "关键结论", "关键词"],
            ),
        ),
    ]
    return {item.id: item for item in items}


PRESETS_STORE: Dict[str, PresetItem] = _default_presets()
JOBS_STORE: Dict[str, Dict[str, Any]] = {}


@app.get("/api/health")
def get_health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "superai-32-crawl4ai-archiver-bridge",
        "mode": "offline_local",
        "outbound_network": False,
        "version": "1.0.0",
        "active_jobs": 0,
        "total_jobs": len(JOBS_STORE),
        "preset_count": len(PRESETS_STORE),
    }


@app.get("/api/presets")
def list_presets() -> Dict[str, Any]:
    return {"presets": [p.model_dump() for p in PRESETS_STORE.values()]}


@app.post("/api/presets", status_code=201)
def create_preset(payload: PresetCreate) -> Dict[str, Any]:
    preset_id = f"preset-{uuid.uuid4().hex[:8]}"
    now_iso = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    item = PresetItem(
        id=preset_id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        options=payload.options,
        builtin=False,
        created_at=now_iso,
    )
    PRESETS_STORE[preset_id] = item
    return {"preset": item.model_dump()}


@app.delete("/api/presets/{preset_id}")
def delete_preset(preset_id: str) -> Dict[str, Any]:
    if preset_id not in PRESETS_STORE:
        raise HTTPException(status_code=404, detail="预设不存在")
    removed = PRESETS_STORE.pop(preset_id)
    return {"deleted": True, "id": removed.id}


@app.post("/api/archive/extract")
def archive_extract(payload: ExtractRequest) -> Dict[str, Any]:
    result = extract_archive(payload)
    return {"status": "ok", "result": result}


@app.post("/api/jobs", status_code=201)
def create_job(payload: JobCreateRequest) -> Dict[str, Any]:
    job_id = f"job-{uuid.uuid4().hex[:10]}"
    now_iso = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    extracted = extract_archive(
        ExtractRequest(
            html=payload.html,
            source_url=payload.source_url,
            title=payload.title,
            options=payload.options,
        )
    )
    job_record = {
        "id": job_id,
        "status": "completed",
        "source_url": payload.source_url,
        "title": extracted["title"],
        "created_at": now_iso,
        "completed_at": now_iso,
        "stages": [
            {"stage": "parse_snapshot", "label": "解析本地网页快照", "progress": 25},
            {"stage": "prune_noise", "label": "剔除导航广告冗余", "progress": 55},
            {"stage": "convert_markdown", "label": "生成高保真 Markdown", "progress": 80},
            {"stage": "extract_structured", "label": "提取结构化知识条目", "progress": 100},
        ],
        "result": extracted,
    }
    JOBS_STORE[job_id] = job_record
    return {"job": job_record}


@app.get("/api/jobs")
def list_jobs() -> Dict[str, Any]:
    ordered = list(reversed(list(JOBS_STORE.values())))
    return {"jobs": ordered, "total": len(ordered)}


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str) -> Dict[str, Any]:
    if job_id not in JOBS_STORE:
        raise HTTPException(status_code=404, detail="归档任务不存在")
    return {"job": JOBS_STORE[job_id]}


@app.post("/api/batch", status_code=201)
def create_batch(payload: BatchRequest) -> Dict[str, Any]:
    batch_id = f"batch-{uuid.uuid4().hex[:8]}"
    now_iso = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    results: List[Dict[str, Any]] = []
    for idx, item in enumerate(payload.items):
        extracted = extract_archive(
            ExtractRequest(
                html=item.html,
                source_url=item.source_url,
                title=item.title,
                options=payload.options,
            )
        )
        job_id = f"{batch_id}-{idx + 1}"
        job_record = {
            "id": job_id,
            "status": "completed",
            "source_url": item.source_url,
            "title": extracted["title"],
            "created_at": now_iso,
            "completed_at": now_iso,
            "result": extracted,
        }
        JOBS_STORE[job_id] = job_record
        results.append(job_record)

    return {
        "batch_id": batch_id,
        "status": "completed",
        "count": len(results),
        "jobs": results,
    }
