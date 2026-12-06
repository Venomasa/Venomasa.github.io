#!/usr/bin/env python3
"""
Synchronize release metadata, download URLs, file sizes, release summaries,
and latest commit info from Venomasa's app repositories into data/apps.json
and the static HTML pages. Idempotent: produces zero diff when nothing changed.
"""

from __future__ import annotations

import html
import json
import os
import re
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "data" / "apps.json"

APPS: Dict[str, str] = {
    "Frscan": "apps/frscan/index.html",
    "BiometricExcelExporter": "apps/biometric-excel-exporter/index.html",
    "WallpaperStudio": "apps/wallpaper-studio/index.html",
    "misaha": "apps/misaha/index.html",
    "League-of-Customs": "apps/league-of-customs/index.html",
}

HTML_FILES: List[Path] = [
    ROOT / "index.html",
    ROOT / "work" / "index.html",
    *(ROOT / rel_path for rel_path in APPS.values()),
]


def api_get(url: str, token: Optional[str]) -> Any:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "Venomasa-Site-Sync/1.0",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code in (403, 404):
            print(f"[skip] {url} -> HTTP {exc.code}")
            return None
        raise
    except Exception as exc:
        print(f"[warn] {url} -> {exc}")
        return None


def sanitize_text(text: str) -> str:
    s = str(text or "")
    s = s.replace("\u2014", ":").replace(chr(38) + "mdash;", ":")
    s = re.sub(r"offline\x2dfirst", "offline", s, flags=re.IGNORECASE)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def format_bytes(size: Any) -> str:
    if not isinstance(size, (int, float)) or size <= 0:
        return ""
    if size >= 1024 * 1024:
        return f"{size / (1024 * 1024):.1f} MB"
    return f"{round(size / 1024)} KB"


def format_iso_date(iso: str) -> str:
    if not iso:
        return ""
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return f"{dt.strftime('%b')} {dt.day}, {dt.year}"
    except Exception:
        return ""


def is_safe_download(url: str) -> bool:
    return bool(re.match(r"^https://github\.com/Venomasa/[^/]+/releases/", str(url or ""), re.IGNORECASE))


def is_safe_gh_url(url: str) -> bool:
    return bool(re.match(r"^https://github\.com/Venomasa/", str(url or ""), re.IGNORECASE))


def pick_assets(assets: List[Dict[str, Any]]) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    valid = [a for a in (assets or []) if isinstance(a, dict) and is_safe_download(a.get("browser_download_url", ""))]
    if not valid:
        return None, None

    def find_first(pred):
        for item in valid:
            if pred(item):
                return item
        return None

    primary = (
        find_first(lambda a: bool(re.search(r"setup.*\.exe$", a.get("name", ""), re.I)))
        or find_first(lambda a: bool(re.search(r"\.apk$", a.get("name", ""), re.I)))
        or find_first(lambda a: bool(re.search(r"\.exe$", a.get("name", ""), re.I)) and "portable" not in a.get("name", "").lower())
        or find_first(lambda a: bool(re.search(r"\.exe$", a.get("name", ""), re.I)))
        or valid[0]
    )

    secondary = (
        find_first(lambda a: a is not primary and "portable" in a.get("name", "").lower())
        or find_first(lambda a: a is not primary and bool(re.search(r"\.zip$", a.get("name", ""), re.I)))
        or find_first(lambda a: a is not primary and bool(re.search(r"\.exe$", a.get("name", ""), re.I)))
    )
    return primary, secondary


def summarize_release_notes(rel: Dict[str, Any]) -> str:
    title = str(rel.get("name") or "").strip()
    raw = str(rel.get("body") or "").replace("\r\n", "\n")
    clean_lines: List[str] = []
    for line in raw.split("\n"):
        line = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", line)
        line = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", line)
        line = re.sub(r"<[^>]+>", "", line)
        line = re.sub(r"^[\s#>*\-+]+", "", line)
        line = re.sub(r"[*`~]", "", line)
        line = sanitize_text(line)
        if len(line) > 14 and not re.match(r"^https?://", line, re.I):
            clean_lines.append(line)

    if clean_lines:
        joined = " ".join(clean_lines[:3])
        return f"{joined[:257].rstrip()}..." if len(joined) > 260 else joined
    if title and title != rel.get("tag_name"):
        return sanitize_text(title)
    return ""


def clean_commit_message(msg: str) -> str:
    first = sanitize_text(str(msg or "").splitlines()[0] if msg else "")
    if not first:
        return ""
    return f"{first[:107].rstrip()}..." if len(first) > 110 else first


def build_repo_entry(repo: str, token: Optional[str], prev_entry: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    rel_raw = api_get(f"https://api.github.com/repos/Venomasa/{repo}/releases/latest", token)
    commits_raw = api_get(f"https://api.github.com/repos/Venomasa/{repo}/commits?per_page=1", token)

    entry: Dict[str, Any] = dict(prev_entry or {})

    if isinstance(rel_raw, dict) and rel_raw.get("tag_name"):
        tag = str(rel_raw["tag_name"])
        published_at = str(rel_raw.get("published_at") or "")
        primary, secondary = pick_assets(rel_raw.get("assets") or [])
        summary = summarize_release_notes(rel_raw)

        rel_obj: Dict[str, Any] = {
            "tag": tag,
            "publishedAt": published_at,
            "dateFormatted": format_iso_date(published_at),
            "summary": summary,
        }
        if primary:
            rel_obj["primaryUrl"] = primary["browser_download_url"]
            rel_obj["primaryBytes"] = primary.get("size", 0)
            rel_obj["primarySize"] = format_bytes(primary.get("size", 0))
        if secondary:
            rel_obj["secondaryUrl"] = secondary["browser_download_url"]
            rel_obj["secondaryBytes"] = secondary.get("size", 0)
            rel_obj["secondarySize"] = format_bytes(secondary.get("size", 0))
        entry["release"] = rel_obj

    if isinstance(commits_raw, list) and commits_raw and isinstance(commits_raw[0], dict):
        c = commits_raw[0]
        sha = str(c.get("sha") or "")[:7]
        url = str(c.get("html_url") or "")
        commit_meta = c.get("commit") or {}
        message = clean_commit_message(commit_meta.get("message") or "")
        date_iso = str((commit_meta.get("committer") or {}).get("date") or "")
        if sha and is_safe_gh_url(url):
            entry["commit"] = {
                "sha": sha,
                "url": url,
                "message": message,
                "date": date_iso,
                "dateFormatted": format_iso_date(date_iso),
            }

    return entry if entry else None


def esc_text(val: str) -> str:
    return html.escape(val, quote=False)


def esc_attr(val: str) -> str:
    return html.escape(val, quote=True)


def replace_attr_href(tag_open: str, new_href: str) -> str:
    if re.search(r'\bhref="[^"]*"', tag_open):
        return re.sub(r'\bhref="[^"]*"', f'href="{esc_attr(new_href)}"', tag_open, count=1)
    return tag_open[:-1] + f' href="{esc_attr(new_href)}">'


def update_simple_element(doc: str, tag: str, attr_name: str, new_text: str) -> str:
    pattern = re.compile(rf'(<{tag}\b[^>]*\b{re.escape(attr_name)}\b[^>]*>)(.*?)(</{tag}>)', re.DOTALL)
    return pattern.sub(lambda m: m.group(1) + esc_text(new_text) + m.group(3), doc)


def update_store_html(content: str, entry: Dict[str, Any]) -> str:
    rel = entry.get("release") or {}
    commit = entry.get("commit") or {}

    if rel.get("tag"):
        tag = rel["tag"]
        plain_ver = re.sub(r"^v", "", tag, flags=re.I)
        date_str = rel.get("dateFormatted") or ""
        primary_url = rel.get("primaryUrl") or ""
        primary_size = rel.get("primarySize") or ""
        secondary_url = rel.get("secondaryUrl") or ""
        secondary_size = rel.get("secondarySize") or ""
        summary = rel.get("summary") or ""

        content = update_simple_element(content, "span", "data-rel-version", tag)
        content = update_simple_element(content, "dd", "data-rel-version-plain", plain_ver)
        if date_str:
            content = update_simple_element(content, "dd", "data-rel-date", date_str)

        if primary_size:
            def repl_primary_size(m: re.Match) -> str:
                open_tag = m.group(1)
                p_m = re.search(r'data-size-prefix="([^"]*)"', open_tag)
                s_m = re.search(r'data-size-suffix="([^"]*)"', open_tag)
                prefix = p_m.group(1) if p_m else ""
                suffix = s_m.group(1) if s_m else ""
                return open_tag + esc_text(f"{prefix}{primary_size}{suffix}") + m.group(3)

            content = re.sub(
                r'(<(?:dd|span)\b[^>]*\bdata-rel-size="primary"[^>]*>)(.*?)(</(?:dd|span)>)',
                repl_primary_size,
                content,
                flags=re.DOTALL,
            )

        if secondary_size:
            content = re.sub(
                r'(<(?:dd|span)\b[^>]*\bdata-rel-size="secondary"[^>]*>)(.*?)(</(?:dd|span)>)',
                lambda m: m.group(1) + esc_text(secondary_size) + m.group(3),
                content,
                flags=re.DOTALL,
            )

        if primary_url:
            def repl_primary_dl(m: re.Match) -> str:
                open_tag = replace_attr_href(m.group(1), primary_url)
                inner = m.group(2)
                lp = re.search(r'data-label-prefix="([^"]*)"', open_tag)
                if lp:
                    label_text = f"{lp.group(1)} ({primary_size})" if primary_size else f"{lp.group(1)} {tag}"
                    inner = re.sub(
                        r'(<span\b[^>]*\bdata-rel-btn-label\b[^>]*>)(.*?)(</span>)',
                        lambda sm: sm.group(1) + esc_text(label_text) + sm.group(3),
                        inner,
                        flags=re.DOTALL,
                    )
                return open_tag + inner + m.group(3)

            content = re.sub(
                r'(<a\b[^>]*\bdata-rel-download="primary"[^>]*>)(.*?)(</a>)',
                repl_primary_dl,
                content,
                flags=re.DOTALL,
            )

        if secondary_url:
            content = re.sub(
                r'(<a\b[^>]*\bdata-rel-download="secondary"[^>]*>)',
                lambda m: replace_attr_href(m.group(1), secondary_url),
                content,
            )

        def repl_meta(m: re.Match) -> str:
            open_tag = m.group(1)
            suf_m = re.search(r'data-meta-suffix="([^"]*)"', open_tag)
            suffix = suf_m.group(1) if suf_m else ""
            txt = f"{tag} \u00B7 {suffix}" if suffix else tag
            return open_tag + esc_text(txt) + m.group(3)

        content = re.sub(
            r'(<span\b[^>]*\bdata-rel-meta\b[^>]*>)(.*?)(</span>)',
            repl_meta,
            content,
            flags=re.DOTALL,
        )

        wn_ver = f"Release {tag} \u00B7 {date_str}" if date_str else f"Release {tag}"
        content = update_simple_element(content, "div", "data-rel-whats-new-ver", wn_ver)

        if summary:
            content = update_simple_element(content, "p", "data-rel-whats-new-body", summary)

    if commit.get("sha") and commit.get("url"):
        sha = commit["sha"]
        c_url = commit["url"]
        c_date = commit.get("dateFormatted") or ""
        c_msg = commit.get("message") or ""
        link_label = f"{sha} \u00B7 {c_date}" if c_date else sha

        def repl_commit_link(m: re.Match) -> str:
            open_tag = replace_attr_href(m.group(1), c_url)
            return open_tag + esc_text(link_label) + m.group(3)

        content = re.sub(
            r'(<a\b[^>]*\bdata-commit-link\b[^>]*>)(.*?)(</a>)',
            repl_commit_link,
            content,
            flags=re.DOTALL,
        )

        def repl_commit_bar(m: re.Match) -> str:
            open_tag = re.sub(r"\s+hidden\b", "", m.group(1))
            inner = m.group(2)
            inner = re.sub(
                r'(<a\b[^>]*\bdata-commit-msg-link\b[^>]*>)',
                lambda am: replace_attr_href(am.group(1), c_url),
                inner,
            )
            inner = update_simple_element(inner, "code", "data-commit-sha", sha)
            inner = update_simple_element(inner, "span", "data-commit-msg", c_msg)
            return open_tag + inner + m.group(3)

        content = re.sub(
            r'(<p\b[^>]*\bdata-commit-bar\b[^>]*>)(.*?)(</p>)',
            repl_commit_bar,
            content,
            flags=re.DOTALL,
        )

    return content


def update_compact_badges(content: str, apps_data: Dict[str, Any]) -> str:
    def repl_badge(m: re.Match) -> str:
        open_tag = m.group(1)
        repo_m = re.search(r'data-repo-latest-ver="([^"]*)"', open_tag)
        if not repo_m:
            return m.group(0)
        repo = repo_m.group(1)
        entry = apps_data.get(repo) or {}
        rel = entry.get("release") or {}
        tag = rel.get("tag")
        if not tag:
            return m.group(0)
        size_str = rel.get("primarySize") or ""
        tpl_m = re.search(r'data-ver-template="([^"]*)"', open_tag)
        if tpl_m:
            txt = tpl_m.group(1).replace("{ver}", tag).replace("{size}", size_str)
        else:
            txt = tag
        return open_tag + esc_text(txt) + m.group(3)

    return re.sub(
        r'(<(?:span|div)\b[^>]*\bdata-repo-latest-ver="[^"]*"[^>]*>)(.*?)(</(?:span|div)>)',
        repl_badge,
        content,
        flags=re.DOTALL,
    )


def main() -> None:
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")

    prev_manifest: Dict[str, Any] = {}
    if MANIFEST_PATH.exists():
        try:
            prev_manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        except Exception:
            prev_manifest = {}

    prev_apps = prev_manifest.get("apps") if isinstance(prev_manifest.get("apps"), dict) else {}
    apps_data: Dict[str, Any] = {}

    for repo in APPS:
        entry = build_repo_entry(repo, token, prev_apps.get(repo))
        if entry:
            apps_data[repo] = entry

    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    new_manifest = json.dumps({"apps": apps_data}, indent=2, ensure_ascii=False) + "\n"
    if not MANIFEST_PATH.exists() or MANIFEST_PATH.read_text(encoding="utf-8") != new_manifest:
        MANIFEST_PATH.write_text(new_manifest, encoding="utf-8")
        print(f"[updated] {MANIFEST_PATH.relative_to(ROOT)}")

    for repo, rel_path in APPS.items():
        path = ROOT / rel_path
        if not path.exists() or repo not in apps_data:
            continue
        original = path.read_text(encoding="utf-8")
        updated = update_store_html(original, apps_data[repo])
        if updated != original:
            path.write_text(updated, encoding="utf-8")
            print(f"[updated] {rel_path}")

    for path in HTML_FILES:
        if not path.exists():
            continue
        original = path.read_text(encoding="utf-8")
        updated = update_compact_badges(original, apps_data)
        if updated != original:
            path.write_text(updated, encoding="utf-8")
            print(f"[updated badges] {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
