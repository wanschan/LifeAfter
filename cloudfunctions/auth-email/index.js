/**
 * auth-email 云函数（CloudBase · HTTP 访问）
 * ------------------------------------------------------------
 * 作用：邮箱账号。两种登录方式 + 云存档代理。
 *   action = "send"     给邮箱发 6 位验证码（走 Brevo）
 *   action = "verify"   校验验证码，签发 HMAC token
 *   action = "setpwd"   校验验证码 + 设置登录密码，签发 token（注册 / 改密同一入口）
 *   action = "pwdlogin" 邮箱 + 密码直接登录，签发 token
 *   action = "save"     代理写云存档（token 校验）
 *   action = "load"     代理读云存档（token 校验）
 *
 * 关键：在 CloudBase 云函数运行时里，node-sdk 免密钥初始化——
 *   不需要腾讯云 SecretId / SecretKey，也不用开 CAM。
 *
 * 存储（复用 auth_codes 集合，ADMINONLY 权限，前端读不到）：
 *   验证码：文档 id = sha256(email)
 *           { email, code, expireAt, try, createdAt }
 *   密码：  文档 id = "pwd_" + sha256(email)
 *           { email, algo:'scrypt', salt, hash, try, lockedUntil, updatedAt }
 *
 * 环境变量（控制台 → 云函数 → 配置）：
 *   BREVO_API_KEY   Brevo API Key（xkeysib-...）
 *   BREVO_SENDER    发件邮箱（Brevo 后台验证过；未验证也能发但易进垃圾箱）
 *   CODE_TTL_MS     验证码有效期，默认 300000（5 分钟）
 *   AUTH_TOKEN_SECRET  可选，HMAC 密钥；不填则由私钥派生
 *
 * 请求（POST JSON）：
 *   { action: "send",     email: "a@b.c" }
 *   { action: "verify",   email: "a@b.c", code: "123456" }
 *   { action: "setpwd",   email: "a@b.c", code: "123456", password: "xxxxxx" }
 *   { action: "pwdlogin", email: "a@b.c", password: "xxxxxx" }
 *   { action: "save",     token: "...", scriptId: "valan-lower", state: {...} }
 *   { action: "load",     token: "...", scriptId: "valan-lower" }
 *
 * 响应：
 *   send   -> { ok:true }
 *   verify -> { ok:true, token, ticket, uid, hasPwd }
 *   setpwd -> { ok:true, token, uid }
 *   pwdlogin -> { ok:true, token, uid }
 *           -> { ok:false, error:"NO_PASSWORD", note:"..." }
 *   其余失败 -> { ok:false, error:"...", note:"..." }
 */
'use strict';

const https = require('https');
const crypto = require('crypto');
const { URL } = require('url');
const CloudBase = require('@cloudbase/node-sdk');

/* 初始化：官方文档要求 credentials 直接等于私钥 JSON 文件内容。
 * 私钥文件随函数包一起上传，require 即可，字段名为下划线
 * { env_id, private_key_id, private_key }。 */
let db = null;
let auth = null;
let cred = null;
try {
  cred = require('./tcb_custom_login.json');
} catch (e) {
  cred = null;
}
(function initSdk() {
  const opts = { env: CloudBase.SYMBOL_CURRENT_ENV };
  if (cred && cred.env_id && cred.private_key_id && cred.private_key) {
    opts.credentials = cred;
  }
  const app = CloudBase.init(opts);
  db = app.database();
  auth = app.auth();
})();

/* ---------------- 工具 ---------------- */
function json(statusCode, obj) {
  return {
    statusCode: statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS'
    },
    body: JSON.stringify(obj)
  };
}

function pickBody(event) {
  if (!event) return {};
  if (event.body) {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    try { return JSON.parse(raw); } catch (e) { return {}; }
  }
  return event;
}

function httpReq(method, urlStr, headers, payload) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const body = payload ? Buffer.from(JSON.stringify(payload), 'utf8') : null;
    const req = https.request({
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + (u.search || ''),
      method: method,
      /* api.brevo.com 同时有 AAAA 和 A 记录；SCF 运行时没有 IPv6 出站，
       * Node 18+ 默认 autoSelectFamily 会并发连 IPv6，全部失败时抛 AggregateError。
       * 强制 IPv4，绕开 IPv6。 */
      family: 4,
      headers: Object.assign({
        'Content-Type': 'application/json',
        'Content-Length': body ? body.length : 0
      }, headers || {})
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let parsed = null;
        try { parsed = JSON.parse(text); } catch (e) { parsed = text; }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error('HTTP ' + res.statusCode + ' ' + text.slice(0, 200)));
        } else {
          resolve(parsed);
        }
      });
    });
    req.on('error', function (e) {
      /* Node 18+ 的 autoSelectFamily / DNS 多地址失败会抛 AggregateError，
       * message 只有一个词。把内层每个 errno 展开，方便定位。 */
      const inner = e && e.errors && e.errors.length
        ? e.errors.map(function (x) {
            return String((x && (x.code || x.errno || x.message)) || x);
          }).join(' | ')
        : '';
      const head = String((e && (e.code || e.errno)) || (e && e.message) || e);
      reject(new Error('NETWORK ' + head + (inner ? ' [' + inner + ']' : '')));
    });
    req.setTimeout(15000, () => req.destroy(new Error('timeout')));
    if (body) req.write(body);
    req.end();
  });
}

function emailDocKey(email) {
  return crypto.createHash('sha256').update(String(email).toLowerCase()).digest('hex');
}

/* ---------------- 自签 token（绕开浏览器 SDK 的 CORS / 安全域名限制） ----------------
 * 环境是 PostgreSQL 底座 + supabase-like auth，custom 登录方式没开，
 * 浏览器 SDK 换登录态会被 CORS 拦。这里云函数签发一个 HMAC token，
 * 后续 save/load 都通过本 HTTP 网关代理，前端只需要一个 fetch。 */
const TOKEN_SECRET = process.env.AUTH_TOKEN_SECRET ||
  (cred && cred.private_key ? crypto.createHash('sha256').update(cred.private_key).digest('hex') : 'lifeafter-dev-secret');
const TOKEN_TTL_MS = 30 * 24 * 3600 * 1000;   // 30 天

function signToken(uid) {
  const exp = String(Date.now() + TOKEN_TTL_MS);
  const payload = uid + '.' + exp;
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function verifyToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const payload = parts[0] + '.' + parts[1];
    const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
    const a = Buffer.from(sig), b = Buffer.from(parts[2]);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    if (Number(parts[1]) < Date.now()) return null;
    return parts[0];
  } catch (e) {
    return null;
  }
}

/* ---------------- 密码（scrypt） ---------------- */
const PWD_PREFIX = 'pwd_';
const PWD_MIN = 6;
const PWD_MAX = 64;
const PWD_MAX_TRY = 8;
const PWD_LOCK_MS = 10 * 60 * 1000;

function uidOf(email) {
  return 'mail_' + emailDocKey(email).slice(0, 24);
}

function pwDocKey(email) {
  return PWD_PREFIX + emailDocKey(email);
}

function makeSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function hashPwd(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function sameHash(a, b) {
  try {
    const x = Buffer.from(String(a), 'hex');
    const y = Buffer.from(String(b), 'hex');
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  } catch (e) {
    return false;
  }
}

async function readPwd(email) {
  const r = await db.collection('auth_codes').doc(pwDocKey(email)).get();
  const rec = Array.isArray(r.data) ? r.data[0] : r.data;
  return rec && rec.hash ? rec : null;
}

/* ---------------- 验证码存取 ---------------- */
async function saveCode(email, code, ttlMs) {
  const key = emailDocKey(email);
  const now = Date.now();
  await db.collection('auth_codes').doc(key).set({
    email: String(email).toLowerCase(),
    code: code,
    expireAt: now + ttlMs,
    try: 0,
    createdAt: now
  });
}

async function checkCode(email, code) {
  const key = emailDocKey(email);
  const r = await db.collection('auth_codes').doc(key).get();
  const rec = Array.isArray(r.data) ? r.data[0] : r.data;
  if (!rec || !rec.code) return { ok: false, error: 'CODE_NOT_FOUND', note: '先点「获取验证码」' };
  if (rec.expireAt < Date.now()) return { ok: false, error: 'CODE_EXPIRED', note: '验证码过期了，重新获取' };
  if (rec.try >= 5) return { ok: false, error: 'TOO_MANY', note: '尝试太多次，重新获取' };
  if (String(rec.code) !== String(code).trim()) {
    await db.collection('auth_codes').doc(key).update({ try: (rec.try || 0) + 1 });
    return { ok: false, error: 'CODE_MISMATCH', note: '验证码不对' };
  }
  await db.collection('auth_codes').doc(key).remove();
  return { ok: true };
}

/* ---------------- Brevo 发信 ---------------- */
async function sendViaBrevo(apiKey, sender, toEmail, code) {
  await httpReq('POST', 'https://api.brevo.com/v3/smtp/email', {
    'api-key': apiKey
  }, {
    sender: { email: sender },
    to: [{ email: toEmail }],
    subject: '【余烬纪】登录验证码 ' + code,
    textContent:
      '你的登录验证码是：' + code + '\n\n' +
      '5 分钟内有效。如果这不是你本人操作，请忽略这封邮件。\n' +
      '—— 余烬纪 OMEGA CHRONICLE'
  });
}

/* ---------------- 主入口 ---------------- */
exports.main = async function (event) {
  const method = (event && (event.httpMethod ||
    (event.requestContext && event.requestContext.httpMethod))) || 'POST';
  if (method === 'OPTIONS') return json(200, { ok: true });

  const body = pickBody(event);
  const action = String(body.action || '').toLowerCase();
  const email = String(body.email || '').toLowerCase().trim();
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const ACTIONS = ['send', 'verify', 'setpwd', 'pwdlogin', 'save', 'load'];
  if (ACTIONS.indexOf(action) < 0) {
    return json(400, { ok: false, error: 'unknown action' });
  }

  /* ---- 云存档代理：前端只发一个 fetch 到本网关，绕开浏览器 SDK 的 CORS ---- */
  if (action === 'save') {
    const uid = verifyToken(body.token);
    if (!uid) return json(401, { ok: false, error: 'BAD_TOKEN', note: '登录过期，请重新登录' });
    const scriptId = String(body.scriptId || '').slice(0, 80);
    if (!scriptId) return json(400, { ok: false, error: 'BAD_SCRIPT' });
    try {
      await db.collection('drama_saves').doc(uid + ':' + scriptId).set({
        uid: uid, scriptId: scriptId, state: body.state || null, updatedAt: Date.now()
      });
      return json(200, { ok: true });
    } catch (e) {
      return json(500, { ok: false, error: 'SAVE_FAILED', note: String(e && e.message || e).slice(0, 160) });
    }
  }
  if (action === 'load') {
    const uid = verifyToken(body.token);
    if (!uid) return json(401, { ok: false, error: 'BAD_TOKEN', note: '登录过期，请重新登录' });
    const scriptId = String(body.scriptId || '').slice(0, 80);
    if (!scriptId) return json(400, { ok: false, error: 'BAD_SCRIPT' });
    try {
      const r = await db.collection('drama_saves').doc(uid + ':' + scriptId).get();
      const rec = Array.isArray(r.data) ? r.data[0] : r.data;
      return json(200, { ok: true, state: (rec && rec.state) || null });
    } catch (e) {
      return json(500, { ok: false, error: 'LOAD_FAILED', note: String(e && e.message || e).slice(0, 160) });
    }
  }

  if (!emailRe.test(email)) {
    return json(400, { ok: false, error: 'BAD_EMAIL', note: '邮箱格式不对' });
  }

  const ttlMs = parseInt(process.env.CODE_TTL_MS || '300000', 10);

  if (action === 'send') {
    const apiKey = process.env.BREVO_API_KEY || '';
    const sender = process.env.BREVO_SENDER || '';
    if (!apiKey || !sender) {
      return json(500, { ok: false, error: 'SEND_NOT_CONFIGURED', note: 'BREVO_API_KEY / BREVO_SENDER 未配置' });
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    try {
      await sendViaBrevo(apiKey, sender, email, code);
    } catch (e) {
      return json(502, { ok: false, error: 'SEND_FAILED', note: String(e && e.message || e).slice(0, 160) });
    }
    try {
      await saveCode(email, code, ttlMs);
    } catch (e) {
      return json(500, { ok: false, error: 'STORE_FAILED', note: String(e && e.message || e).slice(0, 160) });
    }
    return json(200, { ok: true });
  }

  /* ---- 密码登录：不走验证码，不需要 Brevo ---- */
  if (action === 'pwdlogin') {
    const password = String(body.password || '');
    if (password.length < PWD_MIN || password.length > PWD_MAX) {
      return json(400, { ok: false, error: 'BAD_PASSWORD', note: '密码长度 6~64 位' });
    }
    let rec = null;
    try {
      rec = await readPwd(email);
    } catch (e) {
      return json(500, { ok: false, error: 'STORE_FAILED', note: String(e && e.message || e).slice(0, 160) });
    }
    if (!rec) {
      return json(200, {
        ok: false, error: 'NO_PASSWORD',
        note: '这个邮箱还没设密码：用验证码登录一次，顺手设个密码'
      });
    }
    if (rec.lockedUntil && rec.lockedUntil > Date.now()) {
      const min = Math.ceil((rec.lockedUntil - Date.now()) / 60000);
      return json(200, { ok: false, error: 'LOCKED', note: '密码错太多次，' + min + ' 分钟后再试' });
    }
    if (!sameHash(hashPwd(password, rec.salt), rec.hash)) {
      const tries = (rec.try || 0) + 1;
      const patch = { try: tries };
      if (tries >= PWD_MAX_TRY) { patch.lockedUntil = Date.now() + PWD_LOCK_MS; patch.try = 0; }
      try { await db.collection('auth_codes').doc(pwDocKey(email)).update(patch); } catch (e) {}
      return json(200, { ok: false, error: 'PWD_MISMATCH', note: '密码不对' });
    }
    if (rec.try) {
      try { await db.collection('auth_codes').doc(pwDocKey(email)).update({ try: 0, lockedUntil: 0 }); } catch (e) {}
    }
    return json(200, { ok: true, token: signToken(uidOf(email)), uid: uidOf(email) });
  }

  // 需要验证码的两种：verify / setpwd
  // setpwd 先校验密码格式，再消费验证码——格式不对不该把码吃掉
  if (action === 'setpwd') {
    const pw = String(body.password || '');
    if (pw.length < PWD_MIN || pw.length > PWD_MAX) {
      return json(400, { ok: false, error: 'BAD_PASSWORD', note: '密码长度 6~64 位' });
    }
  }

  const code = String(body.code || '').trim();
  if (!/^\d{6}$/.test(code)) {
    return json(400, { ok: false, error: 'BAD_CODE', note: '验证码是 6 位数字' });
  }
  let chk;
  try {
    chk = await checkCode(email, code);
  } catch (e) {
    return json(500, { ok: false, error: 'STORE_FAILED', note: String(e && e.message || e).slice(0, 160) });
  }
  if (!chk.ok) {
    return json(200, { ok: false, error: chk.error, note: chk.note });
  }

  /* ---- 验证码 + 新密码：注册 / 改密（验证码已消费，防重放） ---- */
  if (action === 'setpwd') {
    const password = String(body.password || '');
    if (password.length < PWD_MIN || password.length > PWD_MAX) {
      return json(400, { ok: false, error: 'BAD_PASSWORD', note: '密码长度 6~64 位' });
    }
    const salt = makeSalt();
    try {
      await db.collection('auth_codes').doc(pwDocKey(email)).set({
        email: email,
        algo: 'scrypt',
        salt: salt,
        hash: hashPwd(password, salt),
        try: 0,
        lockedUntil: 0,
        updatedAt: Date.now()
      });
    } catch (e) {
      return json(500, { ok: false, error: 'STORE_FAILED', note: String(e && e.message || e).slice(0, 160) });
    }
    return json(200, { ok: true, token: signToken(uidOf(email)), uid: uidOf(email) });
  }

  // action === 'verify'
  // customUserId 用邮箱哈希前 24 位：同一邮箱永远映射同一 uid
  const customUserId = uidOf(email);
  /* 自签 token 是主通道：浏览器 SDK 在 PG 环境下换登录态要过 CORS 安全域名，
   * 当前套餐加不了安全域名，所以前端直接用这个 token + 云函数代理读写存档。
   * ticket 仍保留返回，方便以后安全域名放开后切回官方登录态。 */
  const token = signToken(customUserId);
  let ticket = null;
  try {
    ticket = await auth.createTicket(customUserId, { useDefault: true });
  } catch (e) {
    ticket = null;
  }
  let hasPwd = false;
  try { hasPwd = !!(await readPwd(email)); } catch (e) { hasPwd = false; }
  return json(200, { ok: true, token: token, ticket: ticket, uid: customUserId, hasPwd: hasPwd });
};
