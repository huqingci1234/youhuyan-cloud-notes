import { readFileSync } from "node:fs";
import { createPublicKey, verify as verifySignature } from "node:crypto";
const API=(process.env.DATA_API_URL||"").replace(/\/+$/,""), UID=process.env.ADMIN_USER_ID||"", PHONE=process.env.ADMIN_PHONE||"", PEM=process.env.JWT_PRIVATE_KEY||"";
const enc=new TextEncoder(), json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const b64u=b=>Buffer.from(b).toString("base64url"), hex=b=>Buffer.from(b).toString("hex"), rand=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const sha=async s=>hex(await crypto.subtle.digest("SHA-256",enc.encode(s))), clean=(s,n=30000)=>String(s??"").replace(/\u0000/g,"").slice(0,n);
const tagList=v=>[...new Set((Array.isArray(v)?v:String(v||"").split(/[,，、\n]/)).map(x=>clean(x,30).trim()).filter(Boolean))].slice(0,20);
const JWT=process.env.DATA_API_JWT||"";
async function jwt(){if(!JWT)throw new Error("Data API JWT is not configured");return JWT;}
async function db(path,method="GET",body,prefer=""){
 const headers={authorization:"Bearer "+await jwt(),accept:"application/json","accept-profile":"public","content-profile":"public"};
 if(body!==undefined)headers["content-type"]="application/json";if(prefer)headers.prefer=prefer;
 const r=await fetch(API+"/"+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const t=await r.text();let d=null;try{d=t?JSON.parse(t):null}catch{d=t}
 if(!r.ok)throw new Error("Neon Data API "+r.status+": "+(d?.message||d?.details||"request failed"));return d;
}
const one=async p=>(await db(p))?.[0]||null;
async function pwHash(p,s){const k=await crypto.subtle.importKey("raw",enc.encode(p),"PBKDF2",false,["deriveBits"]),salt=Uint8Array.from((s.match(/.{2}/g)||[]).map(x=>parseInt(x,16)));return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:210000,hash:"SHA-256"},k,256));}
function note(r){if(!r)return r;let t=r.tags_json;if(typeof t==="string"){try{t=JSON.parse(t)}catch{t=[]}}return {...r,tags:Array.isArray(t)?t:[]};}
async function user(req){const a=req.headers.get("authorization")||"";if(!a.startsWith("Bearer "))return null;const t=a.slice(7);if(t.length<32||t.length>256)return null;const s=await one("sessions?select=user_id&token_hash=eq."+encodeURIComponent(await sha(t))+"&user_id=eq."+encodeURIComponent(UID)+"&expires_at=gt."+Date.now()+"&limit=1");return s?{id:s.user_id,phone:PHONE}:null;}
async function session(){const t=rand(32);await db("sessions","POST",{token_hash:await sha(t),user_id:UID,expires_at:Date.now()+2592000000},"return=minimal");return {token:t,user:{id:UID,phone:PHONE}};}
function safe(raw){try{const u=new URL(String(raw||"")),h=u.hostname.toLowerCase().replace(/^\[|\]$/g,"");if(!["http:","https:"].includes(u.protocol)||u.username||u.password||h==="localhost"||h.endsWith(".local")||h.endsWith(".localhost")||h==="::1"||/^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)||/^(fc|fd|fe80):/i.test(h))return null;u.hash="";return u}catch{return null}}
const decode=s=>String(s||"").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'");
async function extract(raw){
 let u=safe(raw);if(!u)throw Error("请输入有效的公网 HTTP/HTTPS 网页链接。");let r;
 for(let i=0;i<6;i++){r=await fetch(u,{redirect:"manual",headers:{accept:"text/html,application/xhtml+xml","user-agent":"YouhuyanSmartNotes/1.2"},signal:AbortSignal.timeout(15000)});if(![301,302,303,307,308].includes(r.status))break;const l=r.headers.get("location");u=l?safe(new URL(l,u).toString()):null;if(!u)throw Error("网页跳转到了不允许访问的地址。");}
 if(!r||[301,302,303,307,308].includes(r.status))throw Error("网页跳转次数过多。");if(!r.ok)throw Error("网页读取失败，HTTP "+r.status);if(!(r.headers.get("content-type")||"").includes("text/html"))throw Error("当前链接不是 HTML 网页。");if(Number(r.headers.get("content-length")||0)>5242880)throw Error("网页内容超过 5 MB。");
 const rd=r.body.getReader(),parts=[];let size=0;while(true){const x=await rd.read();if(x.done)break;size+=x.value.length;if(size>5242880){await rd.cancel();throw Error("网页内容超过 5 MB。")}parts.push(x.value)}const all=new Uint8Array(size);let off=0;for(const p of parts){all.set(p,off);off+=p.length}const html=new TextDecoder().decode(all);
 const metas={};for(const m of html.matchAll(/<meta\b[^>]*>/gi)){const tag=m[0],name=(tag.match(/\b(?:property|name)=["']([^"']+)["']/i)||[])[1],val=(tag.match(/\bcontent=["']([^"']*)["']/i)||[])[1];if(name&&val)metas[name.toLowerCase()]=decode(val)}
 const title=decode(metas["og:title"]||(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||"").replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim();
 let image="";try{if(metas["og:image"])image=new URL(metas["og:image"],u).toString()}catch{}
 const rawText=html.replace(/<(script|style|noscript|svg|nav|footer|header|aside)[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<\/p\s*>|<br\s*\/?>/gi,"\n").replace(/<[^>]+>/g," ");
 const content=decode(rawText).replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").split(/\n+/).map(x=>x.replace(/\s+/g," ").trim()).filter(x=>x.length>30).slice(0,300).join("\n\n").slice(0,24000);
 return {url:u.toString(),title:clean(title||u.hostname,300),description:clean(metas["og:description"]||metas.description||"",1200),image_url:image,content};
}
async function verifyGitHubActionsToken(req){
 const auth=req.headers.get("authorization")||"";
 if(!auth.startsWith("Bearer "))return false;
 const token=auth.slice(7),parts=token.split(".");
 if(parts.length!==3)return false;
 let header,claims;
 try{header=JSON.parse(Buffer.from(parts[0],"base64url").toString());claims=JSON.parse(Buffer.from(parts[1],"base64url").toString())}catch{return false}
 if(header.alg!=="RS256"||!header.kid)return false;
 const now=Math.floor(Date.now()/1000);
 if(claims.iss!=="https://token.actions.githubusercontent.com"||!(Array.isArray(claims.aud)?claims.aud.includes("youhuyan-android-signing"):claims.aud==="youhuyan-android-signing")||claims.repository!=="huqingci1234/youhuyan-cloud-notes"||claims.ref!=="refs/heads/feature/smart-notes-v2"||claims.workflow_ref!=="huqingci1234/youhuyan-cloud-notes/.github/workflows/build-android.yml@refs/heads/feature/smart-notes-v2"||!Number.isFinite(claims.exp)||claims.exp<now||!Number.isFinite(claims.iat)||claims.iat>now+30)return false;
 const response=await fetch("https://token.actions.githubusercontent.com/.well-known/jwks",{signal:AbortSignal.timeout(10000)});
 if(!response.ok)return false;
 const jwks=await response.json(),jwk=jwks.keys?.find(k=>k.kid===header.kid&&k.kty==="RSA");
 if(!jwk)return false;
 try{return verifySignature("RSA-SHA256",Buffer.from(parts[0]+"."+parts[1]),createPublicKey({key:jwk,format:"jwk"}),Buffer.from(parts[2],"base64url"))}catch{return false}
}
async function handle(req){
 const u=new URL(req.url),p=u.pathname,m=req.method;
 if(p==="/api/internal/android-signing"&&m==="GET"){
  if(!await verifyGitHubActionsToken(req))return json({error:"Unauthorized"},401);
  const values={keystore_base64:process.env.ANDROID_KEYSTORE_BASE64||"",store_password:process.env.ANDROID_STORE_PASSWORD||"",key_password:process.env.ANDROID_KEY_PASSWORD||""};
  if(Object.values(values).some(v=>!v))return json({error:"Signing credentials unavailable"},503);
  return json(values,200);
 }
 if(p==="/api/health"&&m==="GET")return json({ok:true,service:"youhuyan-smart-notes",storage:"neon-postgresql"});
 if(p==="/api/register"&&m==="POST")return json({error:"本平台不开放普通用户注册。"},403);
 if(p==="/api/admin/initialize"&&m==="POST")return json({error:"管理员账号已完成安全初始化。"},409);
 if(p==="/api/login"&&m==="POST"){const b=await req.json().catch(()=>({}));if(String(b.phone||"").trim()!==PHONE||!UID)return json({error:"手机号或密码不正确。"},401);const r=await one("users?select=password_salt,password_hash&id=eq."+encodeURIComponent(UID)+"&limit=1");if(!r)return json({error:"管理员账号尚未初始化。"},503);if(await pwHash(String(b.password||""),r.password_salt)!==r.password_hash)return json({error:"手机号或密码不正确。"},401);return json(await session());}
 if(p==="/api/public/stats"&&m==="GET"){const value=await db("rpc/increment_site_views","POST",{});const views=typeof value==="number"?value:Number(value?.increment_site_views??value?.[0]?.increment_site_views??0);return json({views});}
 if(p==="/api/public/notes"&&m==="GET"){const q=clean(u.searchParams.get("q"),100).toLowerCase();let rows=await db("notes?select=id,url,title,description,image_url,summary,tags_json,created_at,updated_at&is_public=eq.true&order=updated_at.desc&limit=100");if(q)rows=rows.filter(n=>[n.title,n.description,n.summary,n.url,JSON.stringify(n.tags_json)].join(" ").toLowerCase().includes(q));return json({notes:rows.map(note)});}
 const me=await user(req);
 if(p==="/api/me"&&m==="GET")return me?json({user:me}):json({error:"请先登录。"},401);
 if(p==="/api/logout"&&m==="POST"){const a=req.headers.get("authorization")||"";if(a.startsWith("Bearer "))await db("sessions?token_hash=eq."+encodeURIComponent(await sha(a.slice(7))),"DELETE");return json({ok:true});}
 if(p==="/api/notes/extract"&&m==="POST"){if(!me)return json({error:"请先登录。"},401);const b=await req.json().catch(()=>({}));try{return json({page:await extract(b.url)})}catch(e){return json({error:e.message},422)}}
 if(p==="/api/notes"&&m==="GET"){if(!me)return json({error:"请先登录。"},401);const rows=await db("notes?select=id,url,title,description,content,image_url,summary,tags_json,is_public,share_token,created_at,updated_at&order=updated_at.desc&limit=500");return json({notes:rows.map(note)});}
 if(p==="/api/notes"&&m==="POST"){if(!me)return json({error:"请先登录。"},401);const b=await req.json().catch(()=>({})),url=safe(b.url);if(!url)return json({error:"请输入有效的 HTTP/HTTPS 网页链接。"},400);let page={url:url.toString(),title:clean(b.title,300),description:clean(b.description,1200),content:clean(b.content),image_url:clean(b.image_url,2000)};if(!page.title||!page.content){try{page={...await extract(page.url),...Object.fromEntries(Object.entries(page).filter(([,v])=>v))}}catch(e){if(!page.title)return json({error:e.message},422)}}const now=Date.now(),rows=await db("notes?select=*","POST",{id:crypto.randomUUID(),owner_id:me.id,url:page.url,title:page.title||page.url,description:page.description||"",content:page.content||"",image_url:page.image_url||"",summary:clean(b.summary,3000),tags_json:tagList(b.tags),is_public:!!b.is_public,created_at:now,updated_at:now},"return=representation");return json({note:note(rows[0])},201);}
 const nm=p.match(/^\/api\/notes\/([0-9a-f-]+)$/i),sm=p.match(/^\/api\/notes\/([0-9a-f-]+)\/share$/i);
 if(nm&&m==="PUT"){if(!me)return json({error:"请先登录。"},401);const b=await req.json().catch(()=>({})),rows=await db("notes?id=eq."+encodeURIComponent(nm[1])+"&select=*","PATCH",{title:clean(b.title,300)||"未命名笔记",description:clean(b.description,1200),content:clean(b.content),summary:clean(b.summary,3000),tags_json:tagList(b.tags),is_public:!!b.is_public,updated_at:Date.now()},"return=representation");return rows.length?json({note:note(rows[0])}):json({error:"笔记不存在或无权编辑。"},404);}
 if(nm&&m==="DELETE"){if(!me)return json({error:"请先登录。"},401);const rows=await db("notes?id=eq."+encodeURIComponent(nm[1])+"&select=id","DELETE",undefined,"return=representation");return rows.length?json({ok:true}):json({error:"笔记不存在或无权删除。"},404);}
 if(sm&&m==="POST"){if(!me)return json({error:"请先登录。"},401);const old=await one("notes?select=share_token&id=eq."+encodeURIComponent(sm[1])+"&limit=1");if(!old)return json({error:"笔记不存在或无权分享。"},404);const t=old.share_token||rand(24);if(!old.share_token)await db("notes?id=eq."+encodeURIComponent(sm[1]),"PATCH",{share_token:t,updated_at:Date.now()});return json({note:note(await one("notes?select=*&id=eq."+encodeURIComponent(sm[1])+"&limit=1"))});}
 const pub=p.match(/^\/api\/public\/notes\/([0-9a-f-]+)$/i);if(pub&&m==="GET"){const r=await one("notes?select=id,url,title,description,content,image_url,summary,tags_json,created_at,updated_at&id=eq."+encodeURIComponent(pub[1])+"&is_public=eq.true&limit=1");return r?json({note:note(r)}):json({error:"笔记不存在或尚未公开。"},404);}
 const sh=p.match(/^\/api\/share\/([a-f0-9]{48})$/i);if(sh&&m==="GET"){const r=await one("notes?select=id,url,title,description,content,image_url,summary,tags_json,created_at,updated_at&share_token=eq."+sh[1]+"&limit=1");return r?json({note:note(r)}):json({error:"分享内容不存在。"},404);}
 return json({error:"未找到接口。"},404);
}
const ASSETS={"/": ["site/index.html","text/html; charset=utf-8"],"/index.html":["site/index.html","text/html; charset=utf-8"],"/app.js":["site/app.js","text/javascript; charset=utf-8"],"/styles.css":["site/styles.css","text/css; charset=utf-8"],"/config.js":["site/config.js","text/javascript; charset=utf-8"],"/LICENSE":["site/LICENSE","text/plain; charset=utf-8"]};
export default {async fetch(req){const u=new URL(req.url);if(req.method==="GET"&&ASSETS[u.pathname]){try{return new Response(readFileSync(new URL("./"+ASSETS[u.pathname][0],import.meta.url)),{headers:{"content-type":ASSETS[u.pathname][1],"cache-control":"public, max-age=300"}})}catch{return new Response("Not found",{status:404})}}const o=req.headers.get("origin")||"",ok=["https://huqingci1234.github.io","http://localhost","https://localhost","capacitor://localhost"].includes(o),h=ok?{"access-control-allow-origin":o,"access-control-allow-methods":"GET,POST,PUT,DELETE,OPTIONS","access-control-allow-headers":"content-type,authorization","access-control-max-age":"86400","vary":"Origin"}:{"vary":"Origin"};if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});let r;try{r=await handle(req)}catch(e){console.error("backend error",e?.message||String(e));r=json({error:"服务器暂时出错，请稍后重试。"},500)}const headers=new Headers(r.headers);for(const [k,v] of Object.entries(h))headers.set(k,v);return new Response(r.body,{status:r.status,headers});}};
