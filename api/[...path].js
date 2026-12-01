import crypto from "node:crypto";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 3 });
const send = (res, status, data) => res.status(status).setHeader("Cache-Control", "no-store").json(data);
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const random = n => crypto.randomBytes(n).toString("hex");
const passwordHash = (password, salt) => crypto.pbkdf2Sync(password, salt, 210000, 32, "sha256").toString("hex");
const body = req => req.body && typeof req.body === "object" ? req.body : {};
const dateCols = "EXTRACT(EPOCH FROM created_at)*1000 AS created_at, EXTRACT(EPOCH FROM updated_at)*1000 AS updated_at";
async function userFor(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  const q = await pool.query("SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>NOW()", [sha(auth.slice(7))]);
  return q.rows[0] || null;
}
async function session(user) {
  const token = random(32);
  await pool.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '30 days')", [sha(token), user.id]);
  return { token, user: { id: user.id, email: user.email } };
}
export default async function handler(req, res) {
  if (req.method === "OPTIONS") return res.status(204).end();
  if (!process.env.DATABASE_URL) return send(res, 503, { error: "数据库尚未连接，请先配置 Vercel 的 DATABASE_URL。" });
  const rawPath = new URL(req.url, "https://local.invalid").pathname;
  const path = rawPath.endsWith("/") ? rawPath.slice(0, -1) : rawPath;
  const parts = path.split("/");
  try {
    if (path === "/api/health" && req.method === "GET") {
      await pool.query("SELECT 1");
      return send(res, 200, { ok: true, service: "youhuyan-cloud-docs" });
    }
    if (path === "/api/register" && req.method === "POST") {
      const b=body(req), email=String(b.email||"").trim().toLowerCase(), password=String(b.password||"");
      const at=email.indexOf("@");
      if (at<1 || email.indexOf(".",at)<at+2 || email.includes(" ") || email.includes(String.fromCharCode(9)) || password.length<8 || password.length>200) return send(res,400,{error:"请输入有效邮箱，密码至少 8 位。"});
      if (!process.env.PUBLISHER_EMAIL) return send(res,503,{error:"作者邮箱尚未配置，请先完成 Vercel 环境变量设置。"});
      if (email!==process.env.PUBLISHER_EMAIL.trim().toLowerCase()) return send(res,403,{error:"此平台仅开放作者本人注册。"});
      const exists=await pool.query("SELECT id FROM users WHERE email=$1",[email]);
      if (exists.rowCount) return send(res,409,{error:"该邮箱已经注册，请直接登录。"});
      const id=crypto.randomUUID(),salt=random(16),digest=passwordHash(password,salt);
      await pool.query("INSERT INTO users(id,email,password_salt,password_hash) VALUES($1,$2,$3,$4)",[id,email,salt,digest]);
      return send(res,201,await session({id,email}));
    }
    if (path === "/api/login" && req.method === "POST") {
      const b=body(req),email=String(b.email||"").trim().toLowerCase(),password=String(b.password||"");
      if (!process.env.PUBLISHER_EMAIL || email!==process.env.PUBLISHER_EMAIL.trim().toLowerCase()) return send(res,401,{error:"邮箱或密码不正确。"});
      const q=await pool.query("SELECT id,email,password_salt,password_hash FROM users WHERE email=$1",[email]),u=q.rows[0];
      if (!u || passwordHash(password,u.password_salt)!==u.password_hash) return send(res,401,{error:"邮箱或密码不正确。"});
      return send(res,200,await session(u));
    }
    if (path === "/api/logout" && req.method === "POST") {
      const auth=req.headers.authorization||"";
      if (auth.startsWith("Bearer ")) await pool.query("DELETE FROM sessions WHERE token_hash=$1",[sha(auth.slice(7))]);
      return send(res,200,{ok:true});
    }
    const user=await userFor(req);
    if (path === "/api/me" && req.method === "GET") return user?send(res,200,{user}):send(res,401,{error:"请先登录。"});
    if (path === "/api/docs" && req.method === "GET") {
      if (!user) return send(res,401,{error:"请先登录。"});
      const q=await pool.query("SELECT id,title,body,share_token,is_shared,"+dateCols+" FROM documents WHERE owner_id=$1 ORDER BY updated_at DESC",[user.id]);
      return send(res,200,{documents:q.rows});
    }
    if (path === "/api/docs" && req.method === "POST") {
      if (!user) return send(res,401,{error:"请先登录。"});
      const b=body(req),id=crypto.randomUUID(),title=String(b.title||"无标题文档").slice(0,180),content=String(b.body||"");
      const q=await pool.query("INSERT INTO documents(id,owner_id,title,body) VALUES($1,$2,$3,$4) RETURNING id,title,body,share_token,is_shared,"+dateCols,[id,user.id,title,content]);
      return send(res,201,{document:q.rows[0]});
    }
    if (parts[1]==="api" && parts[2]==="share" && parts.length===4 && req.method==="GET") {
      const shareToken=parts[3];
      if (shareToken.length<10 || shareToken.length>128 || !Array.from(shareToken).every(c=>"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-".includes(c))) return send(res,404,{error:"文档不存在或分享已关闭。"});
      const q=await pool.query("SELECT title,body,EXTRACT(EPOCH FROM updated_at)*1000 AS updated_at FROM documents WHERE share_token=$1 AND is_shared=TRUE",[shareToken]);
      return q.rowCount?send(res,200,{document:q.rows[0]}):send(res,404,{error:"文档不存在或分享已关闭。"});
    }
    if (parts[1]==="api" && parts[2]==="docs" && parts.length===5 && parts[4]==="share" && req.method==="POST") {
      if (!user) return send(res,401,{error:"请先登录。"});
      const q=await pool.query("UPDATE documents SET share_token=COALESCE(share_token,$1),is_shared=TRUE WHERE id=$2 AND owner_id=$3 RETURNING id,title,body,share_token,is_shared,"+dateCols,[random(24),parts[3],user.id]);
      return q.rowCount?send(res,200,{document:q.rows[0]}):send(res,404,{error:"文档不存在或无权分享。"});
    }
    if (parts[1]==="api" && parts[2]==="docs" && parts.length===4 && req.method==="PUT") {
      if (!user) return send(res,401,{error:"请先登录。"});
      const b=body(req),title=String(b.title||"无标题文档").slice(0,180),content=String(b.body||"");
      const q=await pool.query("UPDATE documents SET title=$1,body=$2,updated_at=NOW() WHERE id=$3 AND owner_id=$4 RETURNING id,title,body,share_token,is_shared,"+dateCols,[title,content,parts[3],user.id]);
      return q.rowCount?send(res,200,{document:q.rows[0]}):send(res,404,{error:"文档不存在或无权编辑。"});
    }
    return send(res,404,{error:"未找到接口。"});
  } catch(e) {
    console.error("cloud-docs api error",e);
    return send(res,500,{error:"服务器暂时出错，请检查数据库连接后重试。"});
  }
}