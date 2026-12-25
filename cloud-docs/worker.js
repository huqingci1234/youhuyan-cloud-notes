const json = (data, status = 200) => new Response(JSON.stringify(data), {status, headers: {"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const enc = new TextEncoder();
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2,"0")).join("");
const unhex = s => new Uint8Array((s.match(/.{2}/g)||[]).map(x=>parseInt(x,16)));
const randomHex = n => { const b=new Uint8Array(n); crypto.getRandomValues(b); return hex(b); };
const hash = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:unhex(salt),iterations:210000,hash:"SHA-256"},key,256));
}
async function readJson(req) { try { return await req.json(); } catch { return {}; } }
const cleanText = (s, max=30000) => String(s || "").replace(/\u0000/g,"").slice(0,max);
function safeHttpUrl(raw) {
  let u;
  try { u = new URL(String(raw || "")); } catch { return null; }
  if (!["http:","https:"].includes(u.protocol) || u.username || u.password) return null;
  const h=u.hostname.toLowerCase().replace(/^\[|\]$/g,"");
  if (h==="localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h==="::1" ||
      /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) ||
      /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      /^(0|127|224|240)\./.test(h) || /^(fc|fd|fe80):/i.test(h)) return null;
  u.hash="";
  return u;
}
async function extractPage(rawUrl) {
  const target=safeHttpUrl(rawUrl);
  if(!target) throw new Error("链接必须是有效的公网 HTTP/HTTPS 地址。");
  let current=target,response=null;
  for(let hop=0;hop<6;hop++){
    response=await fetch(current.toString(),{
      headers:{"user-agent":"YouhuyanSmartNotes/1.0 (+https://github.com/huqingci1234/youhuyan-cloud-notes)","accept":"text/html,application/xhtml+xml"},
      redirect:"manual",
      signal:AbortSignal.timeout(15000)
    });
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get("location");
      if(!location)throw new Error("网页跳转地址无效。");
      const next=safeHttpUrl(new URL(location,current).toString());
      if(!next)throw new Error("网页跳转到了不允许访问的地址。");
      current=next;
      continue;
    }
    break;
  }
  if(!response || [301,302,303,307,308].includes(response.status))throw new Error("网页跳转次数过多。");
  const finalUrl=safeHttpUrl(current.toString());
  if(!finalUrl)throw new Error("网页跳转到了不允许访问的地址。");
  if(!response.ok) throw new Error("网页读取失败，HTTP "+response.status);
  const type=response.headers.get("content-type")||"";
  if(!type.toLowerCase().includes("text/html")) throw new Error("当前链接不是可提取的 HTML 网页。");
  const length=Number(response.headers.get("content-length")||0);
  if(length>5*1024*1024) throw new Error("网页内容过大，暂不支持自动提取。");
  let title="",ogTitle="",description="",imageUrl="",paragraph="",content=[];
  const absolute=(v)=>{try{const u=new URL(v,finalUrl);return ["http:","https:"].includes(u.protocol)?u.toString():""}catch{return ""}};
  const rewriter=new HTMLRewriter()
    .on("title",{text(t){title+=t.text;}})
    .on('meta[name="description"]',{element(e){description=e.getAttribute("content")||description;}})
    .on('meta[property="og:description"]',{element(e){description=e.getAttribute("content")||description;}})
    .on('meta[property="og:title"]',{element(e){ogTitle=e.getAttribute("content")||ogTitle;}})
    .on('meta[property="og:image"]',{element(e){imageUrl=absolute(e.getAttribute("content")||"");}})
    .on("p",{text(t){paragraph+=t.text;if(t.last){const p=paragraph.replace(/\s+/g," ").trim();if(p.length>30&&content.join("\n").length<24000)content.push(p);paragraph="";}}});
  await rewriter.transform(response).text();
  title=cleanText((ogTitle||title).replace(/\s+/g," ").trim()||finalUrl.hostname,300);
  description=cleanText(description.replace(/\s+/g," ").trim(),1200);
  return {url:finalUrl.toString(),title,description,image_url:imageUrl,content:cleanText(content.join("\n\n"),24000)};
}
function parseTags(value) {
  const arr=Array.isArray(value)?value:String(value||"").split(/[,，、\n]/);
  return [...new Set(arr.map(x=>cleanText(x,30).trim()).filter(Boolean))].slice(0,20);
}
function noteRow(row) {
  if(!row)return row;
  let tags=[];try{tags=JSON.parse(row.tags_json||"[]")}catch{}
  const {tags_json,...rest}=row;
  return {...rest,tags};
}
async function sessionUser(req, env) {
  const auth=req.headers.get("authorization")||"";
  if(!auth.startsWith("Bearer ")) return null;
  const token=auth.slice(7);
  if(token.length<32) return null;
  return await env.DB.prepare("SELECT users.id, users.phone FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires_at>?").bind(await hash(token),Date.now()).first();
}
async function issueSession(user, env) {
  const token=randomHex(32), expires=Date.now()+30*24*60*60*1000;
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token),user.id,expires).run();
  return {token,user:{id:user.id,phone:user.phone}};
}
async function handle(req, env) {
  const url=new URL(req.url), path=url.pathname, method=req.method;
  if(path==="/api/health" && method==="GET") return json({ok:true,service:"youhuyan-smart-notes",storage:"cloudflare-d1"});
  if(path==="/api/admin/initialize" && method==="POST") {
    const setupToken=req.headers.get("x-admin-setup-token")||"";
    if(!env.ADMIN_SETUP_TOKEN || setupToken.length<32 || setupToken!==env.ADMIN_SETUP_TOKEN) return json({error:"管理员初始化凭据无效。"},403);
    const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM users").first();
    if(Number(count?.total||0)>0) return json({error:"管理员已经初始化，不能重复创建。"},409);
    const phone=String(env.ADMIN_PHONE||"").trim();
    const b=await readJson(req), password=String(b.password||"");
    if(!/^\+?[0-9]{6,20}$/.test(phone)||password.length<8||password.length>200) return json({error:"管理员手机号或密码格式不正确。"},400);
    const id=crypto.randomUUID(), salt=randomHex(16), digest=await passwordHash(password,salt);
    await env.DB.prepare("INSERT INTO users(id,phone,password_salt,password_hash,created_at) VALUES(?,?,?,?,?)").bind(id,phone,salt,digest,Date.now()).run();
    return json({ok:true,message:"管理员账号初始化成功。"},201);
  }
  if(path==="/api/register" && method==="POST") return json({error:"本平台不开放普通用户注册。"},403);
  if(path==="/api/login" && method==="POST") {
    const b=await readJson(req), phone=String(b.phone||"").trim(), password=String(b.password||"");
    if(!env.ADMIN_PHONE || phone!==String(env.ADMIN_PHONE).trim()) return json({error:"手机号或密码不正确。"},401);
    const user=await env.DB.prepare("SELECT id,phone,password_salt,password_hash FROM users WHERE phone=?").bind(phone).first();
    if(!user) return json({error:"手机号或密码不正确。"},401);
    const digest=await passwordHash(password,user.password_salt);
    if(digest!==user.password_hash) return json({error:"手机号或密码不正确。"},401);
    return json(await issueSession(user,env));
  }
  const user=await sessionUser(req,env);
  if(path==="/api/me" && method==="GET") return user?json({user}):json({error:"请先登录。"},401);
  if(path==="/api/logout" && method==="POST") {
    const auth=req.headers.get("authorization")||"";
    if(auth.startsWith("Bearer ")) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await hash(auth.slice(7))).run();
    return json({ok:true});
  }

  if(path==="/api/notes/extract" && method==="POST") {
    if(!user)return json({error:"请先登录。"},401);
    const b=await readJson(req);
    try{return json({page:await extractPage(b.url)});}
    catch(e){return json({error:e.message||"网页提取失败。"},422);}
  }
  if(path==="/api/notes" && method==="GET") {
    if(!user)return json({error:"请先登录。"},401);
    const {results}=await env.DB.prepare("SELECT id,url,title,description,content,image_url,summary,tags_json,is_public,share_token,created_at,updated_at FROM notes WHERE owner_id=? ORDER BY updated_at DESC LIMIT 500").bind(user.id).all();
    return json({notes:(results||[]).map(noteRow)});
  }
  if(path==="/api/notes" && method==="POST") {
    if(!user)return json({error:"请先登录。"},401);
    const b=await readJson(req), rawUrl=safeHttpUrl(b.url);
    if(!rawUrl)return json({error:"请输入有效的 HTTP/HTTPS 网页链接。"},400);
    let page={url:rawUrl.toString(),title:cleanText(b.title,300),description:cleanText(b.description,1200),content:cleanText(b.content),image_url:cleanText(b.image_url,2000)};
    if(!page.title || !page.content) {try{const extracted=await extractPage(page.url);page={...extracted,...Object.fromEntries(Object.entries(page).filter(([k,v])=>v))};}catch(e){if(!page.title)return json({error:e.message||"网页提取失败。"},422);}}
    const id=crypto.randomUUID(),now=Date.now(),tags=parseTags(b.tags);
    await env.DB.prepare("INSERT INTO notes(id,owner_id,url,title,description,content,image_url,summary,tags_json,is_public,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id,user.id,page.url,page.title||page.url,page.description||"",page.content||"",page.image_url||"",cleanText(b.summary,3000),JSON.stringify(tags),b.is_public?1:0,now,now).run();
    const row=await env.DB.prepare("SELECT id,url,title,description,content,image_url,summary,tags_json,is_public,share_token,created_at,updated_at FROM notes WHERE id=?").bind(id).first();
    return json({note:noteRow(row)},201);
  }
  const noteMatch=path.match(/^\/api\/notes\/([0-9a-f-]+)$/i);
  const noteShareMatch=path.match(/^\/api\/notes\/([0-9a-f-]+)\/share$/i);
  if(noteMatch && method==="PUT") {
    if(!user)return json({error:"请先登录。"},401);
    const b=await readJson(req),now=Date.now(),tags=parseTags(b.tags);
    const result=await env.DB.prepare("UPDATE notes SET title=?,description=?,content=?,summary=?,tags_json=?,is_public=?,updated_at=? WHERE id=? AND owner_id=?")
      .bind(cleanText(b.title,300)||"未命名笔记",cleanText(b.description,1200),cleanText(b.content),cleanText(b.summary,3000),JSON.stringify(tags),b.is_public?1:0,now,noteMatch[1],user.id).run();
    if(!result.meta.changes)return json({error:"笔记不存在或无权编辑。"},404);
    const row=await env.DB.prepare("SELECT id,url,title,description,content,image_url,summary,tags_json,is_public,share_token,created_at,updated_at FROM notes WHERE id=? AND owner_id=?").bind(noteMatch[1],user.id).first();
    return json({note:noteRow(row)});
  }
  if(noteMatch && method==="DELETE") {
    if(!user)return json({error:"请先登录。"},401);
    const result=await env.DB.prepare("DELETE FROM notes WHERE id=? AND owner_id=?").bind(noteMatch[1],user.id).run();
    return result.meta.changes?json({ok:true}):json({error:"笔记不存在或无权删除。"},404);
  }
  if(noteShareMatch && method==="POST") {
    if(!user)return json({error:"请先登录。"},401);
    const token=randomHex(24);
    const result=await env.DB.prepare("UPDATE notes SET share_token=COALESCE(share_token,?) WHERE id=? AND owner_id=?").bind(token,noteShareMatch[1],user.id).run();
    if(!result.meta.changes)return json({error:"笔记不存在或无权分享。"},404);
    const row=await env.DB.prepare("SELECT id,url,title,description,content,image_url,summary,tags_json,is_public,share_token,created_at,updated_at FROM notes WHERE id=? AND owner_id=?").bind(noteShareMatch[1],user.id).first();
    return json({note:noteRow(row)});
  }
  if(path==="/api/public/notes" && method==="GET") {
    const q=cleanText(url.searchParams.get("q"),100).trim();
    const sql=q
      ?"SELECT id,url,title,description,image_url,summary,tags_json,created_at,updated_at FROM notes WHERE is_public=1 AND (title LIKE ? OR description LIKE ? OR content LIKE ? OR url LIKE ? OR tags_json LIKE ?) ORDER BY updated_at DESC LIMIT 100"
      :"SELECT id,url,title,description,image_url,summary,tags_json,created_at,updated_at FROM notes WHERE is_public=1 ORDER BY updated_at DESC LIMIT 100";
    const args=q?Array(5).fill("%"+q+"%"):[];
    const {results}=await env.DB.prepare(sql).bind(...args).all();
    return json({notes:(results||[]).map(noteRow)});
  }
  const publicNote=path.match(/^\/api\/public\/notes\/([0-9a-f-]+)$/i);
  if(publicNote && method==="GET") {
    const row=await env.DB.prepare("SELECT id,url,title,description,content,image_url,summary,tags_json,created_at,updated_at FROM notes WHERE id=? AND is_public=1").bind(publicNote[1]).first();
    return row?json({note:noteRow(row)}):json({error:"笔记不存在或尚未公开。"},404);
  }
  const sharedNote=path.match(/^\/api\/share\/([a-f0-9]{48})$/i);
  if(sharedNote && method==="GET") {
    const row=await env.DB.prepare("SELECT id,url,title,description,content,image_url,summary,tags_json,created_at,updated_at FROM notes WHERE share_token=?").bind(sharedNote[1]).first();
    if(row)return json({note:noteRow(row)});
    const doc=await env.DB.prepare("SELECT title,body,updated_at FROM documents WHERE share_token=? AND is_shared=1").bind(sharedNote[1]).first();
    return doc?json({document:doc}):json({error:"分享内容不存在。"},404);
  }

  // Legacy document routes remain available during migration.
  if(path==="/api/docs" && method==="GET") {
    if(!user)return json({error:"请先登录。"},401);
    const {results}=await env.DB.prepare("SELECT id,title,body,share_token,is_shared,created_at,updated_at FROM documents WHERE owner_id=? ORDER BY updated_at DESC").bind(user.id).all();
    return json({documents:results||[]});
  }
  if(path==="/api/docs" && method==="POST") {
    if(!user)return json({error:"请先登录。"},401);
    const b=await readJson(req),id=crypto.randomUUID(),now=Date.now(),title=cleanText(b.title,180)||"无标题文档",body=cleanText(b.body);
    await env.DB.prepare("INSERT INTO documents(id,owner_id,title,body,created_at,updated_at) VALUES(?,?,?,?,?,?)").bind(id,user.id,title,body,now,now).run();
    return json({document:{id,title,body,created_at:now,updated_at:now,share_token:null,is_shared:0}},201);
  }
  const docMatch=path.match(/^\/api\/docs\/([0-9a-f-]+)$/i);
  const shareDocMatch=path.match(/^\/api\/docs\/([0-9a-f-]+)\/share$/i);
  if(docMatch && method==="PUT") {
    if(!user)return json({error:"请先登录。"},401);
    const b=await readJson(req),now=Date.now();
    const result=await env.DB.prepare("UPDATE documents SET title=?,body=?,updated_at=? WHERE id=? AND owner_id=?").bind(cleanText(b.title,180)||"无标题文档",cleanText(b.body),now,docMatch[1],user.id).run();
    if(!result.meta.changes)return json({error:"文档不存在或无权编辑。"},404);
    const doc=await env.DB.prepare("SELECT id,title,body,share_token,is_shared,created_at,updated_at FROM documents WHERE id=? AND owner_id=?").bind(docMatch[1],user.id).first();
    return json({document:doc});
  }
  if(docMatch && method==="DELETE") {
    if(!user)return json({error:"请先登录。"},401);
    const result=await env.DB.prepare("DELETE FROM documents WHERE id=? AND owner_id=?").bind(docMatch[1],user.id).run();
    return result.meta.changes?json({ok:true}):json({error:"文档不存在或无权删除。"},404);
  }
  if(shareDocMatch && method==="POST") {
    if(!user)return json({error:"请先登录。"},401);
    const token=randomHex(24);
    const result=await env.DB.prepare("UPDATE documents SET share_token=COALESCE(share_token,?),is_shared=1 WHERE id=? AND owner_id=?").bind(token,shareDocMatch[1],user.id).run();
    if(!result.meta.changes)return json({error:"文档不存在或无权分享。"},404);
    const doc=await env.DB.prepare("SELECT id,title,body,share_token,is_shared,created_at,updated_at FROM documents WHERE id=? AND owner_id=?").bind(shareDocMatch[1],user.id).first();
    return json({document:doc});
  }
  return json({error:"未找到接口。"},404);
}
export default {
  async fetch(req,env) {
    const url=new URL(req.url);
    if(!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    const origin=req.headers.get("origin")||"";
    const allowed=new Set(["https://huqingci1234.github.io","http://localhost","https://localhost","capacitor://localhost"]);
    if(env.PUBLIC_SITE_ORIGIN) allowed.add(String(env.PUBLIC_SITE_ORIGIN).replace(/\/$/,""));
    const corsOrigin=allowed.has(origin)?origin:"";
    if(req.method==="OPTIONS") return new Response(null,{status:204,headers:{
      ...(corsOrigin?{"access-control-allow-origin":corsOrigin}:{}),
      "access-control-allow-methods":"GET,POST,PUT,DELETE,OPTIONS",
      "access-control-allow-headers":"content-type,authorization,x-admin-setup-token",
      "access-control-max-age":"86400","vary":"Origin"
    }});
    let response;
    try{response=await handle(req,env)}catch(e){response=json({error:"服务器暂时出错，请稍后重试。"},500)}
    const headers=new Headers(response.headers);
    if(corsOrigin)headers.set("access-control-allow-origin",corsOrigin);
    headers.set("vary","Origin");
    return new Response(response.body,{status:response.status,headers});
  }
};
