(()=> {
  const $ = id => document.getElementById(id);
  const title = $("title");
  const content = $("content");
  const state = $("saveState");
  const list = $("draftList");
  // Keep the existing storage key so drafts from the previous website remain available.
  const KEY = "youhuyan-cloud-notes-local-v1";
  const dateNode = $("todayDate");
  const timeNode = $("todayTime");
  const shortDate = $("todayShort");

  function updateClock() {
    const now = new Date();
    if (dateNode) dateNode.textContent = new Intl.DateTimeFormat("zh-CN", {year:"numeric",month:"long",day:"numeric",weekday:"long"}).format(now);
    if (timeNode) timeNode.textContent = new Intl.DateTimeFormat("zh-CN", {hour:"2-digit",minute:"2-digit",hour12:false}).format(now);
    if (shortDate) shortDate.textContent = new Intl.DateTimeFormat("en", {month:"short",day:"2-digit"}).format(now).toUpperCase();
    const year = $("yearNow");
    if (year) year.textContent = now.getFullYear();
  }
  updateClock();
  setInterval(updateClock, 30000);

  let notes = [];
  let activeId = null;
  let timer = null;
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || "[]");
    notes = Array.isArray(stored) ? stored : [];
  } catch (_) { notes = []; }

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
  const stamp = value => new Date(value).toLocaleString("zh-CN", {month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});

  const ARTICLE_API = "https://api.github.com/repos/huqingci1234/youhuyan-cloud-notes/contents/articles?ref=main";

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  }

  function inlineMarkdown(value) {
    let out = escapeHtml(value);
    out = out.replace(/\x60([^\x60]+)\x60/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return out;
  }

  function markdownToHtml(markdown) {
    const lines = markdown.replace(/\r/g, "").split("\n");
    const html = [];
    let paragraph = [];
    let listType = "";
    let inCode = false;
    let codeLines = [];
    const flushParagraph = () => {
      if (paragraph.length) { html.push("<p>" + paragraph.map(inlineMarkdown).join("<br>") + "</p>"); paragraph = []; }
    };
    const closeList = () => { if (listType) { html.push(listType === "ul" ? "</ul>" : "</ol>"); listType = ""; } };
    for (const line of lines) {
      if (line.trim().startsWith("```")) {
        flushParagraph(); closeList();
        if (inCode) { html.push("<pre><code>" + escapeHtml(codeLines.join("\n")) + "</code></pre>"); codeLines = []; inCode = false; }
        else inCode = true;
        continue;
      }
      if (inCode) { codeLines.push(line); continue; }
      const trimmed = line.trim();
      if (!trimmed) { flushParagraph(); closeList(); continue; }
      const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (heading) { flushParagraph(); closeList(); const level = heading[1].length; html.push("<h" + level + ">" + inlineMarkdown(heading[2]) + "</h" + level + ">"); continue; }
      if (/^(---|\*\*\*)$/.test(trimmed)) { flushParagraph(); closeList(); html.push("<hr>"); continue; }
      if (trimmed.startsWith(">")) { flushParagraph(); closeList(); html.push("<blockquote>" + inlineMarkdown(trimmed.replace(/^>\s?/, "")) + "</blockquote>"); continue; }
      const unordered = trimmed.match(/^[-*+]\s+(.+)$/);
      const ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (unordered || ordered) {
        flushParagraph();
        const wanted = unordered ? "ul" : "ol";
        if (listType !== wanted) { closeList(); html.push(wanted === "ul" ? "<ul>" : "<ol>"); listType = wanted; }
        html.push("<li>" + inlineMarkdown((unordered || ordered)[1]) + "</li>");
        continue;
      }
      closeList(); paragraph.push(trimmed);
    }
    flushParagraph(); closeList();
    if (inCode) html.push("<pre><code>" + escapeHtml(codeLines.join("\n")) + "</code></pre>");
    return html.join("\n");
  }

  function parseArticle(raw, fallbackTitle) {
    let body = raw.replace(/^\uFEFF/, "");
    const meta = {title:fallbackTitle, date:""};
    if (body.startsWith("---\n")) {
      const end = body.indexOf("\n---", 4);
      if (end !== -1) {
        const front = body.slice(4, end);
        body = body.slice(end + 4).replace(/^\n+/, "");
        front.split("\n").forEach(line => {
          const match = line.match(/^(title|date):\s*(.*)$/i);
          if (match) meta[match[1].toLowerCase()] = match[2].replace(/^["']|["']$/g, "").trim();
        });
      }
    }
    if (!meta.title || meta.title === fallbackTitle) {
      const firstHeading = body.match(/^#\s+(.+)$/m);
      if (firstHeading) { meta.title = firstHeading[1].trim(); body = body.replace(firstHeading[0], "").replace(/^\n+/, ""); }
    }
    return {meta, body};
  }

  async function loadArticles() {
    const host = $("articleList");
    if (!host) return;
    try {
      const response = await fetch(ARTICLE_API, {headers:{"Accept":"application/vnd.github+json"},cache:"no-store"});
      if (!response.ok) throw new Error("文章列表暂时无法读取");
      const files = (await response.json()).filter(file => file.type === "file" && file.name.toLowerCase().endsWith(".md") && file.name.toLowerCase() !== "readme.md").sort((a,b) => b.name.localeCompare(a.name));
      if (!files.length) {
        host.innerHTML = '<div class="public-empty"><div class="empty-illustration"><span>文</span><i></i><b></b></div><div class="empty-copy"><strong>这里还没有公开文章</strong><p>点击上方“发布新文章”，在 GitHub 的 articles 文件夹中新建 Markdown 文件。提交后网站会自动更新。</p></div></div>';
        return;
      }
      host.innerHTML = "";
      files.forEach(file => {
        const card = document.createElement("a");
        card.className = "article-card";
        card.href = "?article=" + encodeURIComponent(file.name);
        const titleText = file.name.replace(/\.md$/i,"").replace(/^\d{4}-\d{2}-\d{2}[-_]?/,"").replace(/[-_]/g," ");
        card.innerHTML = '<span class="article-kicker">PUBLIC ARTICLE</span><strong>' + escapeHtml(titleText) + '</strong><span class="article-open">阅读全文 →</span>';
        card.addEventListener("click", event => {
          event.preventDefault();
          openArticle(file);
        });
        host.append(card);
      });
      const requested = new URLSearchParams(location.search).get("article");
      if (requested) {
        const match = files.find(file => file.name === requested);
        if (match) openArticle(match);
      }
    } catch (error) {
      host.innerHTML = '<div class="public-empty"><div class="empty-copy"><strong>暂时无法读取文章列表</strong><p>请稍后刷新页面，或检查 GitHub Pages 是否已完成部署。</p></div></div>';
    }
  }

  async function openArticle(file) {
    const reader = $("articleReader");
    const contentNode = $("articleContent");
    const listNode = $("articleList");
    contentNode.innerHTML = '<p class="article-loading">正在打开文章…</p>';
    reader.hidden = false;
    listNode.hidden = true;
    history.pushState({}, "", "?article=" + encodeURIComponent(file.name));
    reader.scrollIntoView({behavior:"smooth",block:"start"});
    try {
      const response = await fetch(file.download_url, {cache:"no-store"});
      if (!response.ok) throw new Error("文章内容暂时无法读取");
      const raw = await response.text();
      const parsed = parseArticle(raw, file.name.replace(/\.md$/i,"").replace(/[-_]/g," "));
      contentNode.innerHTML = '<div class="article-meta">尤湖沿云笔记 · 公开文章' + (parsed.meta.date ? " · " + escapeHtml(parsed.meta.date) : "") + '</div><h1>' + escapeHtml(parsed.meta.title) + '</h1><div class="article-body">' + markdownToHtml(parsed.body) + '</div>';
      document.title = parsed.meta.title + "｜尤湖沿云笔记";
    } catch (_) {
      contentNode.innerHTML = '<p class="article-loading">文章读取失败，请刷新后重试。</p>';
    }
  }

  const backButton = $("backToArticles");
  if (backButton) backButton.addEventListener("click", () => {
    $("articleReader").hidden = true;
    $("articleList").hidden = false;
    history.pushState({}, "", location.pathname);
    document.title = "尤湖沿云笔记｜记录值得珍藏的日常";
    $("public-space").scrollIntoView({behavior:"smooth",block:"start"});
  });
  window.addEventListener("popstate", () => {
    const requested = new URLSearchParams(location.search).get("article");
    if (!requested) {
      $("articleReader").hidden = true;
      $("articleList").hidden = false;
      document.title = "尤湖沿云笔记｜记录值得珍藏的日常";
    }
  });
  loadArticles();


  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(notes));
      state.textContent = "已保存到本机";
      render();
    } catch (_) {
      state.textContent = "保存失败：请检查浏览器存储空间";
    }
  }

  function current() { return notes.find(note => note.id === activeId); }

  function save() {
    let note = current();
    if (!note) {
      note = {id:uid(),title:"",content:"",updated:Date.now()};
      notes.unshift(note);
      activeId = note.id;
    }
    note.title = title.value.trim();
    note.content = content.value;
    note.updated = Date.now();
    persist();
  }

  function schedule() {
    state.innerHTML = "<i></i> 正在保存…";
    clearTimeout(timer);
    timer = setTimeout(save, 700);
    $("wordCount").textContent = Array.from(content.value).length + " 字";
  }

  function render() {
    $("draftCount").textContent = notes.length + " 篇";
    if (!notes.length) {
      list.innerHTML = '<div class="empty-drafts">还没有草稿<br><small>写下第一篇，留住今天。</small></div>';
      return;
    }
    list.innerHTML = "";
    notes.slice().sort((a,b) => b.updated - a.updated).forEach(note => {
      const row = document.createElement("div");
      row.className = "draft-item";
      const info = document.createElement("div");
      info.className = "draft-info";
      const heading = document.createElement("strong");
      heading.textContent = note.title || "未命名草稿";
      const meta = document.createElement("small");
      meta.textContent = "最近修改：" + stamp(note.updated);
      info.append(heading, meta);

      const del = document.createElement("button");
      del.className = "delete-draft";
      del.type = "button";
      del.textContent = "删除";
      del.setAttribute("aria-label", "删除草稿");
      del.addEventListener("click", event => {
        event.stopPropagation();
        if (!confirm("确定删除这篇保存在当前设备的草稿吗？")) return;
        notes = notes.filter(item => item.id !== note.id);
        if (activeId === note.id) {
          activeId = null;
          title.value = "";
          content.value = "";
          $("wordCount").textContent = "0 字";
        }
        persist();
      });

      row.append(info, del);
      row.addEventListener("click", () => {
        clearTimeout(timer);
        activeId = note.id;
        title.value = note.title || "";
        content.value = note.content || "";
        $("wordCount").textContent = Array.from(content.value).length + " 字";
        state.innerHTML = "<i></i> 已载入本机草稿";
        $("writer-space").scrollIntoView({behavior:"smooth",block:"start"});
      });
      list.append(row);
    });
  }

  title.addEventListener("input", schedule);
  content.addEventListener("input", schedule);
  $("saveNote").addEventListener("click", () => { clearTimeout(timer); save(); });

  $("newNote").addEventListener("click", () => {
    clearTimeout(timer);
    if (title.value || content.value) save();
    activeId = null;
    title.value = "";
    content.value = "";
    $("wordCount").textContent = "0 字";
    state.innerHTML = "<i></i> 新草稿 · 本机自动保存已开启";
    title.focus();
  });

  render();
  if (notes.length) {
    const latest = notes.slice().sort((a,b) => b.updated - a.updated)[0];
    activeId = latest.id;
    title.value = latest.title || "";
    content.value = latest.content || "";
    $("wordCount").textContent = Array.from(content.value).length + " 字";
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
})();