(()=>{
"use strict";
const $=id=>document.getElementById(id);
const cfgReady=window.YHY_SUPABASE_URL&&window.YHY_SUPABASE_ANON_KEY&&!window.YHY_SUPABASE_URL.startsWith("YOUR_")&&!window.YHY_SUPABASE_ANON_KEY.startsWith("YOUR_");
const params=new URLSearchParams(location.search),shareToken=params.get("share");
let supabase=null,user=null,docs=[],activeDoc=null,saveTimer=null,mode="login";
const show=(id,on)=>$(id).hidden=!on;
const say=(id,msg)=>$(id).textContent=msg;
const dateText=v=>new Date(v).toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
$("year").textContent=new Date().getFullYear();
function init(){
 if(shareToken){show("authView",false);show("shareView",true);loadShared();return}
 if(!cfgReady){say("authMessage","尚未配置云端数据库。请先按 cloud-docs/README.md 配置 Supabase。");return}
 if(!window.supabase){say("authMessage","网络暂时无法加载登录组件，请刷新重试。");return}
 supabase=window.supabase.createClient(window.YHY_SUPABASE_URL,window.YHY_SUPABASE_ANON_KEY);
 supabase.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;renderAuth()});
 supabase.auth.getSession().then(({data})=>{user=data.session?.user||null;renderAuth()});
}
function renderAuth(){show("authView",!user);show("workspace",!!user);show("editorView",false);if(user){say("userEmail",user.email||"已登录");loadDocs()}}
$("loginTab").onclick=()=>setMode("login");$("signupTab").onclick=()=>setMode("signup");
function setMode(m){mode=m;$("loginTab").classList.toggle("active",m==="login");$("signupTab").classList.toggle("active",m==="signup");say("authSubmit",m==="login"?"登录":"创建账号");say("authMessage",m==="login"?"登录后即可创建和管理自己的文档。":"注册后请按邮件提示完成验证，再回来登录。")}
$("authForm").onsubmit=async e=>{e.preventDefault();if(!cfgReady)return;const email=$("email").value.trim(),password=$("password").value;const btn=$("authSubmit");btn.disabled=true;say("authMessage","正在处理…");try{const result=mode==="login"?await supabase.auth.signInWithPassword({email,password}):await supabase.auth.signUp({email,password});if(result.error)throw result.error;say("authMessage",mode==="login"?"登录成功，正在打开文档…":"注册请求已提交。如开启邮箱验证，请先查收验证邮件。")}catch(err){say("authMessage",err.message||"操作失败，请重试。")}finally{btn.disabled=false}};
$("signOut").onclick=async()=>{await supabase.auth.signOut();user=null;renderAuth()};
$("newDoc").onclick=$("emptyCreate").onclick=async()=>{const {data,error}=await supabase.from("documents").insert({owner_id:user.id,title:"无标题文档",body:""}).select().single();if(error){alert("创建失败："+error.message);return}docs.unshift(data);openEditor(data)};
async function loadDocs(){const {data,error}=await supabase.from("documents").select("id,title,body,updated_at,share_token,is_shared").order("updated_at",{ascending:false});if(error){alert("读取文档失败："+error.message);return}docs=data||[];renderDocs()}
function renderDocs(){const grid=$("docGrid");grid.innerHTML="";show("emptyState",docs.length===0);docs.forEach(d=>{const card=document.createElement("button");card.className="doc-card";card.type="button";const icon=document.createElement("div");icon.className="doc-icon";icon.textContent="文";const h=document.createElement("h3");h.textContent=d.title||"无标题文档";const p=document.createElement("p");p.textContent=(d.body||"还没有内容，点击开始编辑。").slice(0,90);const small=document.createElement("small");small.textContent="最近修改："+dateText(d.updated_at);card.append(icon,h,p,small);card.onclick=()=>openEditor(d);grid.append(card)})}
function openEditor(d){activeDoc=d;$("docTitle").value=d.title||"";$("docBody").value=d.body||"";say("charCount",Array.from($("docBody").value).length+" 字");say("saveStatus","已同步");show("workspace",false);show("editorView",true);window.scrollTo(0,0)}
$("backHome").onclick=async()=>{clearTimeout(saveTimer);await saveDoc();show("editorView",false);show("workspace",true);await loadDocs()};
function scheduleSave(){say("saveStatus","正在保存…");say("charCount",Array.from($("docBody").value).length+" 字");clearTimeout(saveTimer);saveTimer=setTimeout(saveDoc,700)}
$("docTitle").addEventListener("input",scheduleSave);$("docBody").addEventListener("input",scheduleSave);
async function saveDoc(){if(!activeDoc)return;const title=$("docTitle").value.trim()||"无标题文档",body=$("docBody").value;const {data,error}=await supabase.from("documents").update({title,body,updated_at:new Date().toISOString()}).eq("id",activeDoc.id).select().single();if(error){say("saveStatus","保存失败");return}activeDoc=data;const i=docs.findIndex(d=>d.id===data.id);if(i>=0)docs[i]=data;say("saveStatus","已保存到云端 · "+new Date().toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"}))}
$("shareBtn").onclick=async()=>{clearTimeout(saveTimer);await saveDoc();let token=activeDoc.share_token;if(!token){token=crypto.randomUUID();const {data,error}=await supabase.from("documents").update({share_token:token,is_shared:true}).eq("id",activeDoc.id).select().single();if(error){alert("生成分享链接失败："+error.message);return}activeDoc=data}else if(!activeDoc.is_shared){const {data,error}=await supabase.from("documents").update({is_shared:true}).eq("id",activeDoc.id).select().single();if(error){alert(error.message);return}activeDoc=data}const url=new URL(location.href);url.search="";url.searchParams.set("share",token);$("shareUrl").value=url.toString();show("shareDialog",true)};
$("closeModal").onclick=()=>show("shareDialog",false);$("shareDialog").addEventListener("click",e=>{if(e.target===$("shareDialog"))show("shareDialog",false)});
$("copyShare").onclick=async()=>{try{await navigator.clipboard.writeText($("shareUrl").value);say("shareMessage","链接已复制，可以发送给别人查看。")}catch(_){$("shareUrl").select();say("shareMessage","请长按上方链接并复制。")}};
async function loadShared(){if(!cfgReady){say("sharedTitle","分享页面尚未配置");say("sharedBody","站点管理员需要先完成 Supabase 配置。");return}supabase=window.supabase.createClient(window.YHY_SUPABASE_URL,window.YHY_SUPABASE_ANON_KEY);const fetchOne=async()=>{const {data,error}=await supabase.from("documents").select("title,body,updated_at,is_shared").eq("share_token",shareToken).eq("is_shared",true).maybeSingle();if(error||!data){say("sharedTitle","文档不存在或分享已关闭");$("sharedBody").textContent="请确认分享链接是否完整，或联系文档所有者。";return}say("sharedTitle",data.title||"无标题文档");$("sharedBody").textContent=data.body||"（暂无正文）";say("sharedUpdated","最后更新："+dateText(data.updated_at));document.title=(data.title||"分享文档")+"｜尤湖沿云文档"};await fetchOne();setInterval(fetchOne,8000)}
init();
})();