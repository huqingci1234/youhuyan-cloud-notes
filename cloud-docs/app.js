(()=>{
"use strict";
const $=id=>document.getElementById(id), API=(window.YHY_API_BASE||"").replace(/\/$/,"");
const params=new URLSearchParams(location.search),shareToken=params.get("share"),captureText=params.get("capture");
let token=localStorage.getItem("yhy_session")||"",user=null,notes=[],activeNote=null,saveTimer=null,saving=Promise.resolve(),pendingCapture=captureText||"";
const show=(id,on)=>$(id).hidden=!on, say=(id,msg)=>$(id).textContent=msg;
const dateText=v=>new Date(Number(v)).toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
const api=async(path,options={})=>{
  const headers={...(options.body?{"content-type":"application/json"}:{}),...(options.headers||{})};
  if(token)headers.authorization="Bearer "+token;
  const res=await fetch(API+"/api"+path,{...options,headers});
  let data={};try{data=await res.json()}catch{}
  if(!res.ok)throw new Error(data.error||"请求失败，请重试。");
  return data;
};
const setView=id=>["authView","publicView","workspace","editorView","shareView"].forEach(x=>show(x,x===id));
const setBackendStatus=()=>say("topStatus",API?"云端服务已配置":"等待配置云端 API");
$("year").textContent=new Date().getFullYear();
function init(){
  setBackendStatus();
  if(shareToken){setView("shareView");loadShared();return;}
  if(token){api("/me").then(r=>{user=r.user;renderAuth();if(pendingCapture)openCollect(pendingCapture)}).catch(()=>{token="";localStorage.removeItem("yhy_session");renderAuth()});}
  else if(pendingCapture){setView("authView");say("authMessage","请先以管理员身份登录，随后会自动收集刚刚分享的网页。");}
  else renderAuth();
}
function renderAuth(){
  if(user){setView("workspace");say("userPhone",user.phone||"管理员");loadNotes();}
  else {setView("publicView");loadPublic();}
}
$("adminEntry").onclick=()=>{setView("authView");$("phone").focus()};
$("backPublic").onclick=()=>{setView("publicView");loadPublic()};
$("authForm").onsubmit=async e=>{
  e.preventDefault();const btn=$("authSubmit");btn.disabled=true;say("authMessage","正在登录…");
  try{const result=await api("/login",{method:"POST",body:JSON.stringify({phone:$("phone").value.trim(),password:$("password").value})});token=result.token;user=result.user;localStorage.setItem("yhy_session",token);renderAuth();if(pendingCapture)openCollect(pendingCapture);}
  catch(err){say("authMessage",err.message)}finally{btn.disabled=false;}
};
$("signOut").onclick=async()=>{try{await api("/logout",{method:"POST"})}catch{}token="";user=null;localStorage.removeItem("yhy_session");renderAuth()};
function noteCard(n,publicMode=false){
  const card=document.createElement("article");card.className="note-card";
  if(n.image_url){const img=document.createElement("img");img.className="note-image";img.src=n.image_url;img.alt="";img.loading="lazy";img.referrerPolicy="no-referrer";img.onerror=()=>img.remove();card.append(img);}
  const body=document.createElement("div");body.className="note-card-body";
  const title=document.createElement("h3");title.textContent=n.title||n.url||"未命名笔记";
  const desc=document.createElement("p");desc.textContent=(n.summary||n.description||n.content||"暂无摘要").slice(0,180);
  const url=document.createElement("a");url.className="note-url";url.href=n.url||"#";url.target="_blank";url.rel="noopener noreferrer";url.textContent=(n.url||"").replace(/^https?:\/\//,"").slice(0,90);url.onclick=e=>e.stopPropagation();
  const meta=document.createElement("small");meta.textContent="更新于 "+dateText(n.updated_at||n.created_at);
  const tags=document.createElement("div");tags.className="tag-list";(n.tags||[]).forEach(t=>{const s=document.createElement("span");s.textContent=t;tags.append(s)});
  body.append(title,desc,url,tags,meta);card.append(body);
  card.onclick=()=>publicMode?openPublicNote(n.id):openEditor(n);
  return card;
}
async function loadNotes(){
  try{const r=await api("/notes");notes=r.notes||[];renderNotes();}
  catch(e){say("topStatus","云端读取失败："+e.message);show("noteEmpty",true);}
}
function renderNotes(){
  const q=$("noteSearch").value.trim().toLowerCase(),grid=$("noteGrid");grid.innerHTML="";
  const rows=notes.filter(n=>!q||[n.title,n.description,n.content,n.url,(n.tags||[]).join(" ")].join(" ").toLowerCase().includes(q));
  rows.forEach(n=>grid.append(noteCard(n,false)));show("noteEmpty",rows.length===0);
}
$("noteSearchBtn").onclick=renderNotes;$("noteSearch").addEventListener("keydown",e=>{if(e.key==="Enter")renderNotes()});
async function loadPublic(){
  const q=$("publicSearch").value.trim(),grid=$("publicGrid");grid.innerHTML="";
  try{const r=await api("/public/notes"+(q?"?q="+encodeURIComponent(q):""));const rows=r.notes||[];rows.forEach(n=>grid.append(noteCard(n,true)));show("publicEmpty",rows.length===0);}
  catch(e){show("publicEmpty",true);$("publicEmpty").querySelector("p").textContent=API?"公开笔记读取失败："+e.message:"尚未配置云端 API 地址，前端页面已就绪，等待后端部署。";}
}
$("publicSearchBtn").onclick=loadPublic;$("publicSearch").addEventListener("keydown",e=>{if(e.key==="Enter")loadPublic()});
function openCollect(prefill=""){
  if(!user){pendingCapture=prefill;setView("authView");say("authMessage","请先以管理员身份登录，随后即可收集分享过来的网页。");return;}
  $("collectUrl").value=prefill||"";say("collectMessage","");show("collectDialog",true);$("collectUrl").focus();
}
$("newNote").onclick=()=>openCollect();$("firstNote").onclick=()=>openCollect();
$("closeCollect").onclick=()=>show("collectDialog",false);
$("collectDialog").addEventListener("click",e=>{if(e.target===$("collectDialog"))show("collectDialog",false)});
$("collectForm").onsubmit=async e=>{
  e.preventDefault();const btn=$("collectSubmit"),url=$("collectUrl").value.trim();btn.disabled=true;say("collectMessage","正在读取网页并保存到云端…");
  try{const r=await api("/notes",{method:"POST",body:JSON.stringify({url})});notes.unshift(r.note);renderNotes();show("collectDialog",false);openEditor(r.note);pendingCapture="";}
  catch(err){say("collectMessage","收集失败："+err.message);}
  finally{btn.disabled=false;}
};
function openEditor(n){
  activeNote=n;$("noteUrl").value=n.url||"";$("noteTitle").value=n.title||"";$("noteDescription").value=n.description||"";
  $("noteContent").value=n.content||"";$("noteSummary").value=n.summary||"";$("noteTags").value=(n.tags||[]).join(", ");$("notePublic").checked=!!n.is_public;
  say("charCount",Array.from($("noteContent").value).length+" 字");say("saveStatus","已同步");setView("editorView");window.scrollTo(0,0);
}
function editorPayload(){return {title:$("noteTitle").value.trim(),description:$("noteDescription").value,content:$("noteContent").value,summary:$("noteSummary").value,tags:$("noteTags").value,is_public:$("notePublic").checked};}
async function saveNote(){
  if(!activeNote)return;
  say("saveStatus","正在保存…");
  try{const r=await api("/notes/"+activeNote.id,{method:"PUT",body:JSON.stringify(editorPayload())});activeNote=r.note;const i=notes.findIndex(n=>n.id===activeNote.id);if(i>=0)notes[i]=activeNote;say("saveStatus","已保存到云端 · "+new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}));}
  catch(e){say("saveStatus","保存失败："+e.message);}
}
function scheduleSave(){say("charCount",Array.from($("noteContent").value).length+" 字");say("saveStatus","有未保存修改");clearTimeout(saveTimer);saveTimer=setTimeout(()=>{saving=saving.then(saveNote)},850);}
["noteTitle","noteDescription","noteContent","noteSummary","noteTags","notePublic"].forEach(id=>$(id).addEventListener(id==="notePublic"?"change":"input",scheduleSave));
$("saveNow").onclick=async()=>{clearTimeout(saveTimer);await saveNote()};
$("backHome").onclick=async()=>{clearTimeout(saveTimer);await saving;await saveNote();setView("workspace");renderNotes()};
$("deleteNote").onclick=async()=>{if(!activeNote||!confirm("确定删除这条笔记吗？删除后无法恢复。"))return;clearTimeout(saveTimer);try{await api("/notes/"+activeNote.id,{method:"DELETE"});notes=notes.filter(n=>n.id!==activeNote.id);activeNote=null;setView("workspace");renderNotes()}catch(e){alert("删除失败："+e.message)}};
$("shareBtn").onclick=async()=>{clearTimeout(saveTimer);await saveNote();try{const r=await api("/notes/"+activeNote.id+"/share",{method:"POST"});activeNote=r.note;const u=new URL(location.href);u.search="";u.searchParams.set("share",activeNote.share_token);$("shareUrl").value=u.toString();show("shareDialog",true)}catch(e){alert("生成分享链接失败："+e.message)}};
$("closeShare").onclick=()=>show("shareDialog",false);$("shareDialog").addEventListener("click",e=>{if(e.target===$("shareDialog"))show("shareDialog",false)});
$("copyShare").onclick=async()=>{try{await navigator.clipboard.writeText($("shareUrl").value);say("shareMessage","链接已复制。")}catch{$("shareUrl").select();say("shareMessage","请长按链接并复制。")}};
async function openPublicNote(id){
  try{const r=await api("/public/notes/"+id),n=r.note;setView("shareView");say("sharedTitle",n.title||"未命名笔记");say("sharedDescription",n.summary||n.description||"");$("sharedBody").textContent=n.content||"（暂无正文内容）";$("sharedSource").href=n.url||"#";say("sharedUpdated","最后更新："+dateText(n.updated_at));document.title=(n.title||"公开笔记")+"｜尤湖沿智能笔记";}
  catch(e){alert("读取笔记失败："+e.message);}
}
async function loadShared(){
  try{const r=await api("/share/"+shareToken),n=r.note;
    if(n){say("sharedTitle",n.title||"未命名笔记");say("sharedDescription",n.summary||n.description||"");$("sharedBody").textContent=n.content||"（暂无正文内容）";$("sharedSource").href=n.url||"#";say("sharedUpdated","最后更新："+dateText(n.updated_at));}
    else {const d=r.document;say("sharedTitle",d.title||"分享文档");say("sharedDescription","");$("sharedBody").textContent=d.body||"";$("sharedSource").hidden=true;say("sharedUpdated","最后更新："+dateText(d.updated_at));}
  }catch(e){say("sharedTitle","分享内容不存在");$("sharedBody").textContent=e.message;}
}
if(pendingCapture){try{history.replaceState(null,"",location.pathname+location.hash)}catch{}}
init();
})();