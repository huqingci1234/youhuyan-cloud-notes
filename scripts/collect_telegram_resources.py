#!/usr/bin/env python3
"""Collect recent public posts from @aya_app_tool into the private review queue."""
import hashlib
import os
import re
from datetime import datetime, timezone, timedelta
from urllib.parse import urlparse

import psycopg
import requests
from bs4 import BeautifulSoup

CHANNEL = os.getenv("TELEGRAM_CHANNEL", "aya_app_tool").strip().lstrip("@")
DATABASE_URL = os.environ["NEON_DATABASE_URL"]
DAYS = 15
KEYWORDS = ("安卓", "android", "apk", "windows", "软件", "工具", "电视", "android tv", "tv", "github", "开源", "影视", "应用", "更新")
VERSION_RE = re.compile(r"(?:版本|version|v)\s*[:：]?\s*v?([0-9]+(?:\.[0-9A-Za-z_-]+){1,4})", re.I)
URL_RE = re.compile(r"https?://[^\s<>\u3000\u3001\u3002\uff0c\uff1b\uff09\)\]]+")

def clean_url(value):
    return value.rstrip(".,;，。；）)]}>")

def category_for(text):
    t = text.lower()
    if "windows" in t or "电脑" in t or "win" in t:
        return "Windows 工具"
    if "android tv" in t or "安卓tv" in t or "电视" in t or "tv版" in t:
        return "安卓 TV"
    if "github.com" in t or "开源" in t:
        return "GitHub 开源项目"
    if "影视" in t or "播放器" in t or "追剧" in t:
        return "影视软件"
    if "安卓" in t or "android" in t or "apk" in t or "应用" in t:
        return "安卓应用"
    return "其他资源"

def platforms_for(text):
    t = text.lower()
    result = []
    if any(x in t for x in ("安卓", "android", "apk")):
        result.append("Android")
    if any(x in t for x in ("android tv", "安卓tv", "电视", "tv版")):
        result.append("Android TV")
    if any(x in t for x in ("windows", "win版", "电脑")):
        result.append("Windows")
    return result or ["待核实"]

def parse_date(node):
    time_node = node.select_one("time[datetime]")
    if not time_node:
        return datetime.now(timezone.utc).date()
    raw = time_node.get("datetime", "")
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00")).date()
    except ValueError:
        return datetime.now(timezone.utc).date()

def collect_posts():
    url = f"https://t.me/s/{CHANNEL}"
    response = requests.get(url, timeout=30, headers={"User-Agent": "Mozilla/5.0 (compatible; YouhuYanResourceCollector/1.0)"})
    response.raise_for_status()
    soup = BeautifulSoup(response.text, "html.parser")
    cutoff = datetime.now(timezone.utc).date() - timedelta(days=DAYS)
    posts = []
    for node in soup.select(".tgme_widget_message_wrap"):
        text_node = node.select_one(".tgme_widget_message_text")
        if not text_node:
            continue
        text = text_node.get_text("\n", strip=True)
        if len(text) < 8 or not any(k in text.lower() for k in KEYWORDS):
            continue
        date = parse_date(node)
        if date < cutoff:
            continue
        post_link = node.select_one("a.tgme_widget_message_date[href]")
        post_url = post_link.get("href") if post_link else ""
        if not post_url:
            post = node.select_one("[data-post]")
            post_id = post.get("data-post", "").split("/")[-1] if post else ""
            post_url = f"https://t.me/{CHANNEL}/{post_id}" if post_id else ""
        if not post_url:
            continue
        urls = []
        for a in node.select(".tgme_widget_message_text a[href]"):
            href = clean_url(a.get("href", ""))
            if href.startswith("http://") or href.startswith("https://"):
                urls.append(href)
        urls.extend(clean_url(x) for x in URL_RE.findall(text))
        unique = []
        for link in urls:
            if link not in unique:
                host = (urlparse(link).hostname or "").lower()
                if host and not host.endswith("t.me") and not host.endswith("telegram.me"):
                    unique.append(link)
        title = next((line.strip(" #\t") for line in text.splitlines() if len(line.strip()) >= 4), "")[:160]
        if not title:
            continue
        version_match = VERSION_RE.search(text)
        version = version_match.group(1) if version_match else ""
        github_links = [u for u in unique if (urlparse(u).hostname or "").lower() in ("github.com", "www.github.com")]
        private_links = [u for u in unique if u not in github_links]
        posts.append({
            "source_url": post_url,
            "title": title,
            "body": text[:12000],
            "summary": re.sub(r"\s+", " ", text)[:300],
            "category": category_for(text),
            "platforms": platforms_for(text),
            "version": version,
            "release_date": date,
            "public_url": github_links[0] if github_links else "",
            "private_url": private_links[0] if private_links else "",
            "private_notes": "\n".join(github_links[1:] + private_links[1:])[:4000],
        })
    return posts

def main():
    posts = collect_posts()
    inserted = 0
    with psycopg.connect(DATABASE_URL, connect_timeout=20) as conn:
        for item in posts:
            exists = conn.execute(
                "SELECT 1 FROM public.resource_private_sources WHERE source_url = %s LIMIT 1",
                (item["source_url"],)
            ).fetchone()
            if exists:
                continue
            slug = "tg-" + hashlib.sha256(item["source_url"].encode()).hexdigest()[:18]
            row = conn.execute(
                """INSERT INTO public.resources
                   (slug,title,summary,content,category,resource_url,cover_url,is_pinned,status,sort_order,
                    version,platforms,release_date,changelog,updated_at)
                   VALUES (%s,%s,%s,%s,%s,%s,'',false,'pending',0,%s,%s,%s,'',now())
                   ON CONFLICT (slug) DO NOTHING
                   RETURNING id""",
                (slug,item["title"],item["summary"],item["body"],item["category"],item["public_url"],
                 item["version"],item["platforms"],item["release_date"])
            ).fetchone()
            if not row:
                continue
            conn.execute(
                """INSERT INTO public.resource_private_sources
                   (resource_id,source_type,source_url,download_url,notes)
                   VALUES (%s,'telegram',%s,%s,%s)
                   ON CONFLICT (source_url) WHERE source_url <> '' DO NOTHING""",
                (row[0],item["source_url"],item["private_url"],item["private_notes"])
            )
            inserted += 1
        conn.commit()
    print(f"Scanned {len(posts)} eligible posts from @{'@' if False else ''}{CHANNEL}; added {inserted} pending review items.")

if __name__ == "__main__":
    main()
