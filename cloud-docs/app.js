(()=>{
"use strict";
const $=id=>document.getElementById(id), API=(window.YHY_API_BASE||"").replace(/\/$/,"");
const params=new URLSearchParams(location.search),shareToken=params.get("share");
let token=localStorage.getItem("yhy_session")||"",user=null,docs=[],activeDoc=null,saveTimer=null,mode="login",saving=Promise.resolve();
const show=(id,on)=>$(id).hidden=!on, say=(id,msg)=>$(id).textContent=msg;
const dateText=v=>new Date(Number(v)).toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
const api=async(path,options={})=>{const headers={"content-type":"application/json",...(options.headers||{})};if(token)headers.authorization="Bearer "+token;const res=await fetch(API+"/api"+path,{...options,headers});let data={};try{data=await res.json()}catch{}if(!res.ok)throw new Error(data.error||"请求失败，请重试。");return data};
$("year").textContent=new Date().getFullYear();
function init(){if(shareToken){show("authView",false);show("shareView",true);loadShared();return}if(token){api("/me").then(r=>{user=r.user;renderAuth()}).catch(()=>{token="";localStorage.removeItem("yhy_session");renderAuth()})}else renderAuth()}
$("loginTab").onclick=()=>setMode("login");$("signupTab").onclick=()=>setMode("signup");
function setMode(m){mode=m;$("loginTab").classList.toggle("active",m==="login");$("signupTab").classList.toggle("active",m==="signup");say("authSubmit",m==="login"?"登录":"创建账号");say("authMessage",m==="login"?"登录后即可创建和管理自己的文档。":"注册账号后即可开始使用，密码至少 8 位。");$("password").minLength=8}
$("authForm").onsubmit=async e=>{e.preventDefault();const btn=$("authSubmit");btn.disabled=true;say("authMessage","正在处理…");try{const result=await api(mode==="login"?"/login":"/register",{method:"POST",body:JSON.stringify({email:$("email").value.trim(),password:$("password").value})});token=result.token;user=result.user;localStorage.setItem("yhy_session",token);renderAuth()}catch(err){say("authMessage",err.message)}finally{btn.disabled=false}};
function renderAuth(){show("authView",!user);show("workspace",!!user);show("editorView",false);if(user){say("userEmail",user.email);loadDocs()}}
$("exportBackup").onclick=async()=>{
  const btn=$("exportBackup");btn.disabled=true;btn.textContent="正在准备…";
  try{
    const r=await api("/docs");
    const payload={format:"youhuyan-cloud-docs-backup-v1",exported_at:new Date().toISOString(),documents:r.documents||[]};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="尤湖沿云文档备份-"+new Date().toISOString().slice(0,10)+".json";
    document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
    alert("备份文件已生成，请妥善保存到手机或电脑。");
  }catch(e){alert("备份导出失败："+e.message)}
  finally{btn.disabled=false;btn.textContent="导出备份"}
};
$("signOut").onclick=async()=>{try{await api("/logout",{method:"POST"})}catch{}token="";user=null;localStorage.removeItem("yhy_session");renderAuth()};
$("newDoc").onclick=$("emptyCreate").onclick=async()=>{try{const r=await api("/docs",{method:"POST",body:JSON.stringify({title:"无标题文档",body:""})});docs.unshift(r.document);openEditor(r.document)}catch(e){alert("创建失败："+e.message)}};
async function loadDocs(){try{const r=await api("/docs");docs=r.documents||[];renderDocs()}catch(e){alert("读取文档失败："+e.message)}}
function renderDocs(){const grid=$("docGrid");grid.innerHTML="";show("emptyState",docs.length===0);docs.forEach(d=>{const card=document.createElement("button");card.className="doc-card";card.type="button";const icon=document.createElement("div");icon.className="doc-icon";icon.textContent="文";const h=document.createElement("h3");h.textContent=d.title||"无标题文档";const p=document.createElement("p");p.textContent=(d.body||"还没有内容，点击开始编辑。").slice(0,90);const small=document.createElement("small");small.textContent="最近修改："+dateText(d.updated_at);card.append(icon,h,p,small);card.onclick=()=>openEditor(d);grid.append(card)})}
function openEditor(d){
  activeDoc=d;
  let title=d.title||"",body=d.body||"";
  try{
    const pending=JSON.parse(localStorage.getItem("yhy_pending_"+d.id)||"null");
    if(pending && Number(pending.updated_at||0)>Number(d.updated_at||0)){
      if(confirm("发现这篇文档有一份尚未确认同步的本机暂存内容，是否恢复？")){
        title=pending.title||"";body=pending.body||"";
      }else{localStorage.removeItem("yhy_pending_"+d.id)}
    }
  }catch{}
  $("docTitle").value=title;$("docBody").value=body;
  say("charCount",Array.from(body).length+" 字");
  say("saveStatus",title!== (d.title||"") || body!==(d.body||"") ? "已恢复本机暂存，等待同步" : "已同步");
  show("workspace",false);show("editorView",true);window.scrollTo(0,0);
  if(title!==(d.title||"") || body!==(d.body||""))scheduleSave();
}
$("backHome").onclick=async()=>{clearTimeout(saveTimer);await saving;const ok=await saveDoc();if(!ok){alert("云端保存失败，文档仍保留在本机暂存中。请检查网络后重试，不要关闭页面。");return}show("editorView",false);show("workspace",true);await loadDocs()};
function scheduleSave(){
  say("saveStatus","正在同步…");
  say("charCount",Array.from($("docBody").value).length+" 字");
  try{localStorage.setItem("yhy_pending_"+activeDoc.id,JSON.stringify({title:$("docTitle").value,body:$("docBody").value,updated_at:Date.now()}));say("saveStatus","本机已暂存 · 正在同步云端")}
  catch{say("saveStatus","本机暂存失败，请勿关闭页面")}
  clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saving=saving.then(saveDoc)},700)
}
$("docTitle").addEventListener("input",scheduleSave);$("docBody").addEventListener("input",scheduleSave);
async function saveDoc(){
  if(!activeDoc)return true;
  const id=activeDoc.id,title=$("docTitle").value.trim()||"无标题文档",body=$("docBody").value;
  try{
    const r=await api("/docs/"+id,{method:"PUT",body:JSON.stringify({title,body})});
    if(activeDoc&&activeDoc.id===id)activeDoc=r.document;
    const i=docs.findIndex(d=>d.id===id);if(i>=0)docs[i]=r.document;
    try{
      const pending=JSON.parse(localStorage.getItem("yhy_pending_"+id)||"null");
      if(pending && String(pending.title||"").trim()===title && pending.body===body)localStorage.removeItem("yhy_pending_"+id);
    }catch{}
    say("saveStatus","已保存到云端 · "+new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}));
    return true;
  }catch(e){say("saveStatus","云端保存失败 · 本机暂存未删除");return false}
}

let selectedVersion=null;
$("historyBtn").onclick=async()=>{await openHistory()};
$("closeHistory").onclick=()=>show("historyDialog",false);
$("historyDialog").addEventListener("click",e=>{if(e.target===$("historyDialog"))show("historyDialog",false)});
async function openHistory(){
  if(!activeDoc)return;
  show("historyDialog",true);
  $("historyList").textContent="正在读取历史版本…";
  $("historyPreview").textContent="选择一个版本查看内容。";
  $("restoreVersion").disabled=true;
  selectedVersion=null;
  try{
    const r=await api("/docs/"+activeDoc.id+"/versions");
    const host=$("historyList");host.innerHTML="";
    if(!r.versions.length){host.textContent="还没有历史版本。每次保存内容发生变化时，系统会自动保留上一版。";return}
    r.versions.forEach(v=>{
      const btn=document.createElement("button");btn.type="button";btn.className="history-item";
      const title=document.createElement("strong");title.textContent=v.title||"无标题文档";
      const time=document.createElement("small");time.textContent=dateText(v.created_at);
      btn.append(title,time);
      btn.onclick=async()=>{
        try{
          const result=await api("/docs/"+activeDoc.id+"/versions/"+v.id);
          selectedVersion=v.id;
          $("historyPreview").textContent=result.version.body||"（此版本正文为空）";
          $("historyPreviewTitle").textContent=result.version.title||"无标题文档";
          $("restoreVersion").disabled=false;
          host.querySelectorAll(".history-item").forEach(n=>n.classList.remove("selected"));
          btn.classList.add("selected");
        }catch(e){$("historyPreview").textContent="读取版本失败："+e.message}
      };
      host.append(btn);
    });
  }catch(e){$("historyList").textContent="读取历史版本失败："+e.message}
}
$("restoreVersion").onclick=async()=>{
  if(!activeDoc||!selectedVersion)return;
  if(!confirm("恢复此版本？当前内容会先自动存为一个历史版本。"))return;
  const btn=$("restoreVersion");btn.disabled=true;
  try{
    const r=await api("/docs/"+activeDoc.id+"/restore/"+selectedVersion,{method:"POST"});
    activeDoc=r.document;
    try{localStorage.removeItem("yhy_pending_"+activeDoc.id)}catch{}
    $("docTitle").value=activeDoc.title||"";
    $("docBody").value=activeDoc.body||"";
    say("charCount",Array.from($("docBody").value).length+" 字");
    say("saveStatus","已恢复并保存到云端");
    show("historyDialog",false);
  }catch(e){alert("恢复失败："+e.message);btn.disabled=false}
};
$("shareBtn").onclick=async()=>{clearTimeout(saveTimer);await saving;const ok=await saveDoc();if(!ok){alert("文档尚未成功保存到云端，暂时不能生成分享链接。请检查网络后重试。");return}try{const r=await api("/docs/"+activeDoc.id+"/share",{method:"POST"});activeDoc=r.document;const url=new URL(location.href);url.search="";url.searchParams.set("share",activeDoc.share_token);$("shareUrl").value=url.toString();show("shareDialog",true)}catch(e){alert("生成分享链接失败："+e.message)}};
$("closeModal").onclick=()=>show("shareDialog",false);$("shareDialog").addEventListener("click",e=>{if(e.target===$("shareDialog"))show("shareDialog",false)});
$("copyShare").onclick=async()=>{try{await navigator.clipboard.writeText($("shareUrl").value);say("shareMessage","链接已复制，可以发送给别人查看。")}catch{$("shareUrl").select();say("shareMessage","请长按上方链接并复制。")}};
async function loadShared(){const fetchOne=async()=>{try{const r=await api("/share/"+shareToken);const row=r.document;say("sharedTitle",row.title||"无标题文档");$("sharedBody").textContent=row.body||"（暂无正文）";say("sharedUpdated","最后更新："+dateText(row.updated_at));document.title=(row.title||"分享文档")+"｜尤湖沿云文档"}catch(e){say("sharedTitle","文档不存在或分享已关闭");$("sharedBody").textContent="请确认分享链接是否完整，或联系文档所有者。"}};await fetchOne();setInterval(fetchOne,8000)}
init();
})();