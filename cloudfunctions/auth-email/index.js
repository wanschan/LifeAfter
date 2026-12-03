/**
 * auth-email 云函数（CloudBase · HTTP 访问）
 * ------------------------------------------------------------
 * 作用：邮箱验证码登录。分两个动作：
 *   action = "send"   给邮箱发 6 位验证码（走 Brevo，也就是 Sendinblue）
 *   action = "verify" 校验验证码，用 CloudBase 的「自定义登录」签发 ticket
 *
 * 为什么不用 CloudBase 自带的邮箱登录：
 *   官方邮箱登录发的是「验证链接」、还得配模板和域名；这里直接用 Brevo 发纯文本
 *   6 位码，玩家输入即登录，节奏快，且 Brevo 发信已经在你账号上跑通。
 *
 * 验证码存哪：cloudbase 云数据库集合 `auth_codes`，文档 id = email 的小写哈希。
 *   字段：{ code, expireAt, try, createdAt }
 *   （不存内存：云函数是无状态、可能多实例，内存里记不住。）
 *
 * 环境变量（控制台 → 云函数 → 配置，别写进仓库）：
 *   BREVO_API_KEY   Brevo API Key（xkeysib-...）
 *   BREVO_SENDER    发件邮箱，必须在 Brevo 后台验证过
 *   TCB_SECRET_ID   腾讯云 SecretId（用于签自定义登录 ticket）
 *   TCB_SECRET_KEY  腾讯云 SecretKey
 *   TCB_ENV_ID      当前环境 ID（也用于 ticket 的 env 参数）
 *   CODE_TTL_MS     验证码有效期，默认 300000（5 分钟）
 *
 * 请求（POST JSON）：
 *   { action: "send",   email: "a@b.c" }
 *   { action: "verify", email: "a@b.c", code: "123456" }
 *
 * 响应：
 *   send   成功 -> { ok:true }
 *   verify 成功 -> { ok:true, ticket:"..." }
 *           失败 -> { ok:false, error:"..." }
 */
'use strict';

const https = require('https');
const crypto = require('crypto');
const { URL } = require('url');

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
    req.on('error', reject);
    req.setTimeout(15000, () => req.destroy(new Error('timeout')));
    if (body) req.write(body);
    req.end();
  });
}

/* ---------------- 腾讯云 API V3 签名（用于 GetCustomAuthTicket） ---------------- */
function sha256hex(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function hmac(key, s, enc) {
  return crypto.createHmac('sha256', key).update(s).digest(enc || undefined);
}

function tcbSignedRequest(secretId, secretKey, service, host, version, action, region, payload) {
  const ts = Math.floor(Date.now() / 1000);
  const date = new Date(ts * 1000).toISOString().slice(0, 10);
  const canonicalHeaders = 'content-type:application/json; charset=utf-8\nhost:' + host + '\nx-tc-action:' + action.toLowerCase() + '\n';
  const signedHeaders = 'content-type;host;x-tc-action';
  const hashedPayload = sha256hex(JSON.stringify(payload));
  const canonicalRequest = [
    'POST', '/', '',
    canonicalHeaders,
    signedHeaders,
    hashedPayload
  ].join('\n');
  const credentialScope = date + '/' + service + '/tc3_request';
  const stringToSign = [
    'TC3-HMAC-SHA256', ts, credentialScope, sha256hex(canonicalRequest)
  ].join('\n');
  const secretDate = hmac('TC3' + secretKey, date);
  const secretService = hmac(secretDate, service);
  const secretSigning = hmac(secretService, 'tc3_request');
  const signature = hmac(secretSigning, stringToSign, 'hex');
  const authorization =
    'TC3-HMAC-SHA256 Credential=' + secretId + '/' + credentialScope +
    ', SignedHeaders=' + signedHeaders + ', Signature=' + signature;

  return httpReq('POST', 'https://' + host, {
    'Content-Type': 'application/json; charset=utf-8',
    'Host': host,
    'X-TC-Action': action,
    'X-TC-Version': version,
    'X-TC-Timestamp': String(ts),
    'X-TC-Region': region || '',
    'Authorization': authorization
  }, payload);
}

/* ---------------- CloudBase 数据库读写（用云函数内置 tcb） ---------------- */
function db() {
  // CloudBase 云函数里注入的全局 tcb；没有就报错，说明没在云函数里跑
  if (typeof tcb === 'undefined' || !tcb.init) {
    throw new Error('no tcb runtime');
  }
  const app = tcb.init({ env: tcb.SYMBOL_CURRENT_ENV });
  return app.database();
}

function emailDocKey(email) {
  return crypto.createHash('sha256').update(String(email).toLowerCase()).digest('hex');
}

async function saveCode(email, code, ttlMs) {
  const d = db();
  const key = emailDocKey(email);
  const now = Date.now();
  const doc = {
    email: String(email).toLowerCase(),
    code: code,
    expireAt: now + ttlMs,
    try: 0,
    createdAt: now
  };
  // 集合不存在会抛错；部署文档要求先建 auth_codes 集合
  await d.collection('auth_codes').doc(key).set(doc);
}

async function checkCode(email, code) {
  const d = db();
  const key = emailDocKey(email);
  const r = await d.collection('auth_codes').doc(key).get();
  const data = (r && r.data) || (r && r.data && r.data[0]) || null;
  const rec = Array.isArray(r.data) ? r.data[0] : r.data;
  if (!rec || !rec.code) return { ok: false, error: 'CODE_NOT_FOUND', note: '先点「获取验证码」' };
  if (rec.expireAt < Date.now()) return { ok: false, error: 'CODE_EXPIRED', note: '验证码过期了，重新获取' };
  if (rec.try >= 5) return { ok: false, error: 'TOO_MANY', note: '尝试太多次，重新获取' };
  if (String(rec.code) !== String(code).trim()) {
    await d.collection('auth_codes').doc(key).update({ try: (rec.try || 0) + 1 });
    return { ok: false, error: 'CODE_MISMATCH', note: '验证码不对' };
  }
  // 用掉即删，避免重放
  await d.collection('auth_codes').doc(key).remove();
  return { ok: true };
}

/* ---------------- Brevo 发信 ---------------- */
async function sendViaBrevo(apiKey, sender, toEmail, code) {
  const payload = {
    sender: { email: sender },
    to: [{ email: toEmail }],
    subject: '【余烬纪】登录验证码 ' + code,
    textContent:
      '你的登录验证码是：' + code + '\n\n' +
      '5 分钟内有效。如果这不是你本人操作，请忽略这封邮件。\n' +
      '—— 余烬纪 OMEGA CHRONICLE'
  };
  await httpReq('POST', 'https://api.brevo.com/v3/smtp/email', {
    'api-key': apiKey
  }, payload);
}

/* ---------------- 自定义登录 ticket ---------------- */
async function getTicket(secretId, secretKey, envId, customUserId) {
  // 腾讯云 tcb GetCustomAuthTicket：用 customUserId 换一个 5 分钟有效的一次性 ticket
  const payload = {
    EnvId: envId,
    CustomUserId: customUserId,
    ExpireSecond: 300,
    UseDefault: true
  };
  const r = await tcbSignedRequest(
    secretId, secretKey,
    'tcb', 'tcb.tencentcloudapi.com', '2018-06-08',
    'GetCustomAuthTicket', '', payload
  );
  const resp = r && r.Response;
  if (!resp || !resp.Ticket) {
    throw new Error('ticket 失败: ' + JSON.stringify(resp || r).slice(0, 200));
  }
  return resp.Ticket;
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

  if (action !== 'send' && action !== 'verify') {
    return json(400, { ok: false, error: 'unknown action' });
  }
  if (!emailRe.test(email)) {
    return json(400, { ok: false, error: 'BAD_EMAIL', note: '邮箱格式不对' });
  }

  const envId = process.env.TCB_ENV_ID || '';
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

  // action === 'verify'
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

  const secretId = process.env.TCB_SECRET_ID || '';
  const secretKey = process.env.TCB_SECRET_KEY || '';
  if (!secretId || !secretKey || !envId) {
    return json(500, { ok: false, error: 'TICKET_NOT_CONFIGURED', note: 'TCB_SECRET_ID / TCB_SECRET_KEY / TCB_ENV_ID 未配置' });
  }
  try {
    // customUserId 用 email 哈希，保证同一邮箱永远映射到同一 uid
    const customUserId = 'mail_' + emailDocKey(email).slice(0, 24);
    const ticket = await getTicket(secretId, secretKey, envId, customUserId);
    return json(200, { ok: true, ticket: ticket, uid: customUserId });
  } catch (e) {
    return json(500, { ok: false, error: 'TICKET_FAILED', note: String(e && e.message || e).slice(0, 160) });
  }
};
