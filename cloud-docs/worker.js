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
async function sessionUser(req, env) {
  const auth=req.headers.get("authorization")||"";
  if(!auth.startsWith("Bearer ")) return null;
  const token=auth.slice(7);
  if(token.length<32) return null;
  const row=await env.DB.prepare("SELECT users.id, users.email FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires_at>?").bind(await hash(token),Date.now()).first();
  return row||null;
}
async function issueSession(user, env) {
  const token=randomHex(32), expires=Date.now()+30*24*60*60*1000;
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token),user.id,expires).run();
  return {token,user:{id:user.id,email:user.email}};
}
async function handle(req, env) {
  const url=new URL(req.url), path=url.pathname, method=req.method;
  if(path==="/api/health" && method==="GET") return json({ok:true,service:"youhuyan-cloud-docs"});
  if(path==="/api/register" && method==="POST") {
    const b=await readJson(req), email=String(b.email||"").trim().toLowerCase(), password=String(b.password||"");
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||password.length>200) return json({error:"请输入有效邮箱，密码至少 8 位。"},400);
    if(!env.PUBLISHER_EMAIL) return json({error:"作者账号尚未配置，请先完成后端作者邮箱设置。"},503);
    if(email!==String(env.PUBLISHER_EMAIL).trim().toLowerCase()) return json({error:"此平台仅开放作者本人注册。"},403);
    const exists=await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();
    if(exists) return json({error:"该邮箱已经注册，请直接登录。"},409);
    const id=crypto.randomUUID(), salt=randomHex(16), digest=await passwordHash(password,salt);
    await env.DB.prepare("INSERT INTO users(id,email,password_salt,password_hash,created_at) VALUES(?,?,?,?,?)").bind(id,email,salt,digest,Date.now()).run();
    return json(await issueSession({id,email},env),201);
  }
  if(path==="/api/login" && method==="POST") {
    const b=await readJson(req), email=String(b.email||"").trim().toLowerCase(), password=String(b.password||"");
    if(!env.PUBLISHER_EMAIL || email!==String(env.PUBLISHER_EMAIL).trim().toLowerCase()) return json({error:"邮箱或密码不正确。"},401);
    const user=await env.DB.prepare("SELECT id,email,password_salt,password_hash FROM users WHERE email=?").bind(email).first();
    if(!user) return json({error:"邮箱或密码不正确。"},401);
    const digest=await passwordHash(password,user.password_salt);
    if(digest!==user.password_hash) return json({error:"邮箱或密码不正确。"},401);
    return json(await issueSession(user,env));
  }
  const user=await sessionUser(req,env);
  if(path==="/api/me" && method==="GET") return user?json({user}):json({error:"请先登录。"},401);
  if(path==="/api/logout" && method==="POST") {
    const auth=req.headers.get("authorization")||"";
    if(auth.startsWith("Bearer ")) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await hash(auth.slice(7))).run();
    return json({ok:true});
  }
  if(path==="/api/docs" && method==="GET") {
    if(!user) return json({error:"请先登录。"},401);
    const {results}=await env.DB.prepare("SELECT id,title,body,share_token,is_shared,created_at,updated_at FROM documents WHERE owner_id=? ORDER BY updated_at DESC").bind(user.id).all();
    return json({documents:results||[]});
  }
  if(path==="/api/docs" && method==="POST") {
    if(!user) return json({error:"请先登录。"},401);
    const b=await readJson(req), id=crypto.randomUUID(), now=Date.now();
    await env.DB.prepare("INSERT INTO documents(id,owner_id,title,body,created_at,updated_at) VALUES(?,?,?,?,?,?)").bind(id,user.id,String(b.title||"无标题文档").slice(0,180),String(b.body||""),now,now).run();
    return json({document:{id,title:String(b.title||"无标题文档"),body:String(b.body||""),created_at:now,updated_at:now,share_token:null,is_shared:0}},201);
  }
  const docMatch=path.match(/^\/api\/docs\/([0-9a-f-]+)$/i);
  const shareDocMatch=path.match(/^\/api\/docs\/([0-9a-f-]+)\/share$/i);
  if(docMatch && method==="PUT") {
    if(!user) return json({error:"请先登录。"},401);
    const b=await readJson(req), now=Date.now();
    const result=await env.DB.prepare("UPDATE documents SET title=?,body=?,updated_at=? WHERE id=? AND owner_id=?").bind(String(b.title||"无标题文档").slice(0,180),String(b.body||""),now,docMatch[1],user.id).run();
    if(!result.meta.changes) return json({error:"文档不存在或无权编辑。"},404);
    const doc=await env.DB.prepare("SELECT id,title,body,share_token,is_shared,created_at,updated_at FROM documents WHERE id=? AND owner_id=?").bind(docMatch[1],user.id).first();
    return json({document:doc});
  }
  if(shareDocMatch && method==="POST") {
    if(!user) return json({error:"请先登录。"},401);
    const token=randomHex(24);
    const result=await env.DB.prepare("UPDATE documents SET share_token=COALESCE(share_token,?),is_shared=1,updated_at=updated_at WHERE id=? AND owner_id=?").bind(token,shareDocMatch[1],user.id).run();
    if(!result.meta.changes) return json({error:"文档不存在或无权分享。"},404);
    const doc=await env.DB.prepare("SELECT id,title,body,share_token,is_shared,created_at,updated_at FROM documents WHERE id=? AND owner_id=?").bind(shareDocMatch[1],user.id).first();
    return json({document:doc});
  }
  const sharedMatch=path.match(/^\/api\/share\/([a-f0-9]{48})$/i);
  if(sharedMatch && method==="GET") {
    const doc=await env.DB.prepare("SELECT title,body,updated_at FROM documents WHERE share_token=? AND is_shared=1").bind(sharedMatch[1]).first();
    return doc?json({document:doc}):json({error:"文档不存在或分享已关闭。"},404);
  }
  if(path==="/api/publish" && method==="POST") {
    if(!user) return json({error:"请先登录。"},401);
    if(!env.GITHUB_TOKEN || !env.PUBLISHER_EMAIL) return json({error:"发布服务尚未配置，请联系管理员完成 Cloudflare 密钥设置。"},503);
    if(user.email.toLowerCase()!==String(env.PUBLISHER_EMAIL).toLowerCase()) return json({error:"当前账号没有发布权限。"},403);
    const b=await readJson(req), title=String(b.title||"").trim().slice(0,180), body=String(b.body||"");
    if(!title || !body.trim()) return json({error:"标题和正文不能为空。"},400);
    if(body.length>500000) return json({error:"文章内容过长，请适当缩短。"},413);
    const now=new Date(), date=now.toISOString().slice(0,10), stamp=now.toISOString().replace(/[-:TZ.]/g,"").slice(0,14);
    const slug=title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g,"-").replace(/^-|-$/g,"").slice(0,60)||"article";
    const filename=date+"-"+stamp+"-"+slug+".md";
    const markdown="---\ntitle: "+JSON.stringify(title)+"\ndate: "+date+"\n---\n\n"+body+"\n";
    const bytes=enc.encode(markdown);let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
    const gh=await fetch("https://api.github.com/repos/huqingci1234/youhuyan-cloud-notes/contents/articles/"+encodeURIComponent(filename),{
      method:"PUT",headers:{authorization:"Bearer "+env.GITHUB_TOKEN,"accept":"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"youhuyan-cloud-docs"},
      body:JSON.stringify({message:"Publish article: "+title,content:btoa(binary),branch:"main"})
    });
    const result=await gh.json();
    if(!gh.ok) return json({error:result.message||"GitHub 提交失败，请稍后重试。"},502);
    const githubUrl="https://github.com/huqingci1234/youhuyan-cloud-notes/blob/main/articles/"+encodeURIComponent(filename);
    const publicUrl=env.PUBLIC_SITE_URL?String(env.PUBLIC_SITE_URL).replace(/\/$/,"")+"/?article="+encodeURIComponent(filename):"";
    return json({ok:true,filename,github_url:githubUrl,public_url:publicUrl||githubUrl,commit_url:result.commit?.html_url||githubUrl},201);
  }
  return json({error:"未找到接口。"},404);
}
export default {
  async fetch(req,env,ctx) {
    const url=new URL(req.url);
    if(url.pathname.startsWith("/api/")) {
      const origin=req.headers.get("origin")||"";
      const allowed=["http://localhost","https://localhost","capacitor://localhost",url.origin];
      if(req.method==="OPTIONS") return new Response(null,{status:204,headers:{"access-control-allow-origin":allowed.includes(origin)?origin:url.origin,"access-control-allow-methods":"GET,POST,PUT,OPTIONS","access-control-allow-headers":"content-type,authorization","access-control-max-age":"86400","vary":"Origin"}});
      let response;
      try { response=await handle(req,env); } catch(e) { response=json({error:"服务器暂时出错，请稍后重试。"},500); }
      if(allowed.includes(origin)) {
        const headers=new Headers(response.headers);
        headers.set("access-control-allow-origin",origin);
        headers.set("vary","Origin");
        return new Response(response.body,{status:response.status,headers});
      }
      return response;
    }
    return env.ASSETS.fetch(req);
  }
};