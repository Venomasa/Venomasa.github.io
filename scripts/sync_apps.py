#!/usr/bin/env python3
"""
Synchronize release metadata, download URLs, file sizes, release summaries,
and latest commit info from Venomasa's app repositories into data/apps.json.
HTML pages stay completely free of hardcoded versions and hydrate dynamically
from /data/apps.json + live GitHub API conditional ETag requests.
"""

from __future__ import annotations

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

REPOS: List[str] = [
    "Frscan",
    "BiometricExcelExporter",
    "WallpaperStudio",
    "misaha",
    "League-of-Customs",
]

DEFAULT_FALLBACKS: Dict[str, Dict[str, Any]] = {
    "BiometricExcelExporter": {
        "release": {
            "tag": "v1.0.0",
            "publishedAt": "",
            "dateFormatted": "",
            "summary": "Standalone Windows release featuring Fox HR dark two-screen interface, subnet device discovery, built-in mock data generator, and automated Windows EXE packaging.",
            "primaryUrl": "https://github.com/Venomasa/BiometricExcelExporter/releases/latest",
            "primaryBytes": 0,
            "primarySize": "",
        }
    }
}


def api_get(url: str, token: Optional[str]) -> Any:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "Venomasa-Site-Sync/2.0",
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

    entry: Dict[str, Any] = dict(prev_entry or DEFAULT_FALLBACKS.get(repo) or {})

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

    for repo in REPOS:
        entry = build_repo_entry(repo, token, prev_apps.get(repo))
        if entry:
            apps_data[repo] = entry

    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    new_manifest = json.dumps({"apps": apps_data}, indent=2, ensure_ascii=False) + "\n"
    if not MANIFEST_PATH.exists() or MANIFEST_PATH.read_text(encoding="utf-8") != new_manifest:
        MANIFEST_PATH.write_text(new_manifest, encoding="utf-8")
        print(f"[updated] {MANIFEST_PATH.relative_to(ROOT)}")
    else:
        print("[unchanged] data/apps.json")


if __name__ == "__main__":
    main()
