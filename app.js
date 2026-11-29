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