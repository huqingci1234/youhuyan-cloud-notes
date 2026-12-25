(()=>{
"use strict";
const $=id=>document.getElementById(id), API=(window.YHY_API_BASE||"").replace(/\/$/,"");
let token=localStorage.getItem("yhy_session")||"",user=null,items=[],editing=null;
const api=async(path,options={})=>{
 const headers={...(options.body?{"content-type":"application/json"}:{}),...(options.headers||{})};
 if(token)headers.authorization="Bearer "+token;
 const res=await fetch(API+"/api"+path,{...options,headers});
 let data={};try{data=await res.json()}catch{}
 if(!res.ok)throw new Error(data.error||"请求失败，请重试。");return data;
};
const show=(id,on)=>$(id).hidden=!on,say=(id,msg)=>$(id).textContent=msg;
const clean=s=>String(s||"").replace(/\u0000/g," ").replace(/[ \t]+/g," ").trim();
const esc=s=>String(s||"");
function platformDetect(text){
 const t=String(text||"").toLowerCase(),out=[];
 const rules=[
  ["Android TV",/\bandroid\s*(tv|电视)|安卓\s*(tv|电视)|tvbox|androidtv/],
  ["Android",/\bandroid\b|安卓|apk|arm64|armeabi/],
  ["Windows",/\bwindows\b|\bwin(?:10|11|7|8)\b|\.exe\b|\.msi\b/],
  ["macOS",/\bmacos\b|\bmac os\b|\bosx\b|\.dmg\b/],
  ["iOS",/\bios\b|\biphone\b|\bipad\b|ipa\b/],
  ["Linux",/\blinux\b|\bubuntu\b|\bdebian\b|\.appimage\b/],
  ["Web",/\bweb\b|\b网页\b|\bbrowser\b|\b浏览器\b/]
 ];
 for(const [name,re] of rules)if(re.test(t))out.push(name);
 return out.length?out:["待确认"];
}
function normalizeTitle(value){
 return clean(value).replace(/^(更新|资源分享|软件分享|软件更新|版本更新)[：:\-\s]*/i,"").replace(/\s*[-|｜]\s*(官方|最新版|下载地址).*$/i,"").slice(0,300);
}
function extractUpdate(raw,title){
 const lines=String(raw||"").replace(/\r/g,"").split("\n").map(x=>clean(x.replace(/^[-*•·\d.、]+\s*/,""))).filter(Boolean);
 const keys=/更新内容|更新日志|更新说明|版本更新|本次更新|修复|新增|优化|改进|支持|移除|适配|升级|变更|changelog|what.?s new|release notes/i;
 let start=lines.findIndex(x=>keys.test(x));
 let picked=start>=0?lines.slice(start+1):lines.filter(x=>x!==title);
 picked=picked.filter(x=>!/^https?:\/\//i.test(x)&&!/^版本[:：]?\s*\d/i.test(x)&&x.length>2);
 const result=picked.join("\n").trim();
 return (result||lines.filter(x=>x!==title).slice(0,12).join("\n")||"请补充本次更新内容。").slice(0,8000);
}
function parseRaw(raw){
 const lines=String(raw||"").replace(/\r/g,"").split("\n").map(clean).filter(Boolean);
 const title=normalizeTitle(lines.find(x=>x.length>2&&!/^https?:\/\//i.test(x)&&!/^(更新内容|更新日志|更新说明|支持平台|支持端)/i.test(x))||"");
 const platforms=platformDetect(raw);
 return {title,platforms,content:extractUpdate(raw,title)};
}
function platformsFromValue(v){return [...new Set(String(v||"").split(/[,，、;；|｜\n]+/).map(clean).filter(Boolean))].slice(0,12)}
function displayPlatforms(v){
 const list=Array.isArray(v)?v:platformsFromValue(v);
 return list.length?list:["待确认"];
}
function platformClass(v){const s=String(v).toLowerCase();if(s.includes("android"))return "android";if(s.includes("windows"))return "windows";if(s.includes("ios"))return "ios";if(s.includes("mac"))return "mac";if(s.includes("linux"))return "linux";return "web"}
function createReleaseCard(n,admin=false){
 const card=document.createElement("article");card.className="release-card";
 const head=document.createElement("div");head.className="release-main";
 const title=document.createElement("h3");title.textContent=n.title||"未命名资源";
 const pTitle=document.createElement("div");pTitle.className="field-label";pTitle.textContent="标题";
 head.append(pTitle,title);
 const platformBox=document.createElement("div");platformBox.className="release-field";
 const pLabel=document.createElement("div");pLabel.className="field-label";pLabel.textContent="支持端";
 const tags=document.createElement("div");tags.className="platform-tags";
 displayPlatforms(n.tags||[]).forEach(v=>{const tag=document.createElement("span");tag.className="platform-tag "+platformClass(v);tag.textContent=v;tags.append(tag)});
 platformBox.append(pLabel,tags);
 const update=document.createElement("div");update.className="release-field update-field";
 const uLabel=document.createElement("div");uLabel.className="field-label";uLabel.textContent="更新内容";
 const body=document.createElement("p");body.className="update-text";body.textContent=n.summary||n.description||n.content||"暂无更新说明";
 update.append(uLabel,body);
 card.append(head,platformBox,update);
 if(admin){
  const actions=document.createElement("div");actions.className="card-actions";
  const edit=document.createElement("button");edit.className="btn btn-soft";edit.textContent="编辑";edit.onclick=()=>loadEditor(n);
  const del=document.createElement("button");del.className="btn btn-danger";del.textContent="删除";del.onclick=()=>deleteItem(n);
  actions.append(edit,del);card.append(actions);
 }
 return card;
}
function renderList(list,container,admin=false){
 container.innerHTML="";
 list.forEach(n=>container.append(createReleaseCard(n,admin)));
}
async function loadPublic(){
 const q=$("publicSearch").value.trim();
 try{
  const r=await api("/public/notes"+(q?"?q="+encodeURIComponent(q):""));
  const rows=(r.notes||[]).filter(n=>!q||[n.title,n.summary,n.description,JSON.stringify(n.tags||[])].join(" ").toLowerCase().includes(q.toLowerCase()));
  items=rows;renderList(rows,$("publicList"));show("publicEmpty",rows.length===0);
 }catch(e){say("serviceStatus","资源读取失败");show("publicEmpty",true);say("publicEmpty",e.message)}
}
async function loadAdmin(){
 try{
  const r=await api("/notes");items=r.notes||[];renderList(items,$("adminList"),true);
  say("itemCount",items.length+" 条");show("adminEmpty",items.length===0);
 }catch(e){say("serviceStatus","云端读取失败");}
}
function switchView(view){
 show("publicView",view==="public");show("authView",view==="auth");show("adminView",view==="admin");
 show("adminEntry",view!=="admin"&&!user);show("logout",view==="admin"&&!!user);
}
function openBlank(){
 editing=null;$("releaseForm").reset();$("formHeading").textContent="发布新资源";$("publishBtn").textContent="发布资源";say("saveState","未发布");say("formMessage","");
 $("releaseForm").scrollIntoView({behavior:"smooth",block:"start"});
}
function loadEditor(n){
 editing=n;$("formHeading").textContent="编辑资源";$("publishBtn").textContent="保存修改";
 $("sourceUrl").value=n.url||"";$("rawInput").value="";
 $("releaseTitle").value=n.title||"";$("releasePlatforms").value=(n.tags||[]).join("、");
 $("releaseContent").value=n.summary||n.description||n.content||"";
 say("saveState","编辑中");say("formMessage","");$("releaseForm").scrollIntoView({behavior:"smooth",block:"start"});
}
async function deleteItem(n){
 if(!confirm("确定删除这条资源吗？"))return;
 try{await api("/notes/"+n.id,{method:"DELETE"});await loadAdmin();say("serviceStatus","已删除");}
 catch(e){alert("删除失败："+e.message)}
}
$("adminEntry").onclick=()=>switchView("auth");
$("backPublic").onclick=()=>{switchView("public");loadPublic()};
$("loginForm").onsubmit=async e=>{
 e.preventDefault();$("loginBtn").disabled=true;say("loginMessage","正在登录…");
 try{
  const r=await api("/login",{method:"POST",body:JSON.stringify({phone:$("phone").value.trim(),password:$("password").value})});
  token=r.token;user=r.user;localStorage.setItem("yhy_session",token);switchView("admin");say("serviceStatus","管理员已登录");loadAdmin();
 }catch(err){say("loginMessage",err.message)}
 finally{$("loginBtn").disabled=false}
};
$("logout").onclick=async()=>{try{await api("/logout",{method:"POST"})}catch{}token="";user=null;localStorage.removeItem("yhy_session");switchView("public");loadPublic()};
$("publicSearchBtn").onclick=loadPublic;$("publicSearch").addEventListener("keydown",e=>{if(e.key==="Enter")loadPublic()});
$("newRelease").onclick=openBlank;$("cancelEdit").onclick=openBlank;
$("autoIdentify").onclick=async()=>{
 const raw=$("rawInput").value.trim(),url=$("sourceUrl").value.trim(),btn=$("autoIdentify");
 if(!raw&&!url){say("formMessage","请先粘贴原始内容或填写网页链接。");return}
 btn.disabled=true;say("formMessage","正在识别标题、平台和更新内容…");
 try{
  let source=raw;
  if(url){
   const r=await api("/notes/extract",{method:"POST",body:JSON.stringify({url})});
   const page=r.page;source=[page.title,page.description,page.content].filter(Boolean).join("\n");
   if(!$("releaseTitle").value.trim())$("releaseTitle").value=normalizeTitle(page.title);
  }
  const parsed=parseRaw(source);
  if(!$("releaseTitle").value.trim()&&parsed.title)$("releaseTitle").value=parsed.title;
  if(!$("releasePlatforms").value.trim())$("releasePlatforms").value=parsed.platforms.join("、");
  if(!$("releaseContent").value.trim())$("releaseContent").value=parsed.content;
  say("formMessage","识别完成，请检查三项内容后发布。");
 }catch(e){say("formMessage","识别失败："+e.message)}
 finally{btn.disabled=false}
};
$("releaseForm").onsubmit=async e=>{
 e.preventDefault();
 const title=normalizeTitle($("releaseTitle").value),platforms=platformsFromValue($("releasePlatforms").value),content=clean($("releaseContent").value);
 if(!title||!platforms.length||!content){say("formMessage","标题、支持端和更新内容都需要填写。");return}
 const btn=$("publishBtn");btn.disabled=true;say("saveState","正在保存…");say("formMessage","正在保存到云端…");
 try{
  const url=$("sourceUrl").value.trim()||("https://manual.youhuyan.invalid/resource/"+(editing?.id||crypto.randomUUID()));
  const payload={url,title,description:"",content,summary:content,tags:platforms,is_public:true};
  if(editing)await api("/notes/"+editing.id,{method:"PUT",body:JSON.stringify(payload)});
  else await api("/notes",{method:"POST",body:JSON.stringify(payload)});
  say("saveState","已同步到云端");say("formMessage","发布成功，已按更新时间自动排序。");
  await loadAdmin();openBlank();
 }catch(err){say("saveState","保存失败");say("formMessage","保存失败："+err.message)}
 finally{btn.disabled=false}
};
$("year").textContent=new Date().getFullYear();
async function init(){
 if(!API)say("serviceStatus","等待配置云端 API");
 try{
  if(token){const r=await api("/me");user=r.user;switchView("admin");say("serviceStatus","云端后台已连接");await loadAdmin();return}
 }catch{token="";localStorage.removeItem("yhy_session")}
 switchView("public");await loadPublic();
}
init();
})();