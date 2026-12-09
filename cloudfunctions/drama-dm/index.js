/**
 * 剧本杀 DM 云函数（CloudBase · HTTP 访问）
 * ------------------------------------------------------------
 * 三种模式，判定全部留在前端脚本骨架里，模型只负责「说话」：
 *
 *   mode = "rewrite"  把已经判定好的 action.say 换个说法（默认，兼容旧调用）
 *   mode = "chat"     玩家自由发言没命中规则时，以某个 NPC 的身份回应
 *   mode = "hint"     玩家卡住时给方向提示（只指路，不给答案）
 *
 * 硬约束（写进 system prompt，前端还有一层过滤）：
 *   - 不许说破凶手、不许暗示「就是他」、不许给结局
 *   - 不许编造新线索 / 人名 / 地点 / 物证
 *   - 一次只让一个人说话
 *
 * 请求（POST JSON）：
 *   {
 *     mode: 'rewrite' | 'chat' | 'hint',
 *     scriptId: 'valan-lower',
 *     actId: 'A2',
 *     actName: '第二幕',
 *     place: '西下城区 · 四方街',
 *     text: '你说，那晚谁去过水塔',        // 玩家原话
 *     action: { who:'narrator', say:'……' },  // rewrite 模式用
 *     hint: ['问老赫', '问玛尔塔'],          // 本幕可做的事，hint 模式用
 *     npcs: { narrator:{name:'旁白'}, yilai:{name:'伊莱',role:'…'} },
 *     got: ['C01','C02']                    // 已拿到的线索 id
 *   }
 *
 * 响应（JSON）：
 *   { ok:true, say:'……', who:'laohe', source:'llm' | 'fallback', note?:'…' }
 *
 * 环境变量（云函数配置页，或同目录 llm_key.json，后者不进公开仓库）：
 *   LLM_BASE   https://api.deepseek.com
 *   LLM_KEY    sk-xxxx
 *   LLM_MODEL  deepseek-chat
 *   LLM_TIMEOUT_MS  20000
 */
'use strict';

const https = require('https');
const { URL } = require('url');

const MAX_SAY = 420;

/* ---------------- 基础工具 ---------------- */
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

function postJson(urlStr, headers, payload, timeoutMs) {
  return new Promise(function (resolve, reject) {
    const u = new URL(urlStr);
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    const req = https.request({
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + (u.search || ''),
      method: 'POST',
      /* api.deepseek.com 同时有 AAAA/A；SCF 运行时没有 IPv6 出站，
       * Node 20 默认 autoSelectFamily 并发连 IPv6 会抛 AggregateError。 */
      family: 4,
      headers: Object.assign({
        'Content-Type': 'application/json',
        'Content-Length': body.length
      }, headers || {})
    }, function (res) {
      const chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () {
        const text = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new Error('LLM HTTP ' + res.statusCode + ' ' + text.slice(0, 200)));
        }
        try { resolve(JSON.parse(text)); }
        catch (e) { reject(new Error('LLM 返回不是 JSON: ' + text.slice(0, 120))); }
      });
    });
    req.on('error', function (e) {
      const inner = e && e.errors && e.errors.length
        ? e.errors.map(function (x) {
            return String((x && (x.code || x.errno || x.message)) || x);
          }).join(' | ')
        : '';
      const head = String((e && (e.code || e.errno)) || (e && e.message) || e);
      reject(new Error('NETWORK ' + head + (inner ? ' [' + inner + ']' : '')));
    });
    req.setTimeout(timeoutMs, function () { req.destroy(new Error('LLM timeout')); });
    req.write(body);
    req.end();
  });
}

function cleanSay(s, fallback) {
  if (typeof s !== 'string') return fallback;
  let t = s.replace(/\r/g, '').replace(/^\s+|\s+$/g, '');
  t = t.replace(/^(旁白|DM|主持人)\s*[：:]\s*/, '');
  t = t.replace(/\n{2,}/g, '\n');
  if (!t) return fallback;
  if (t.length > MAX_SAY) t = t.slice(0, MAX_SAY) + '…';
  return t;
}

/* ---------------- 配置：环境变量优先，其次同目录 llm_key.json ---------------- */
function llmConfig() {
  let f = {};
  try { f = require('./llm_key.json'); } catch (e) { f = {}; }
  return {
    base: String(process.env.LLM_BASE || f.base || 'https://api.deepseek.com').replace(/\/+$/, ''),
    key: String(process.env.LLM_KEY || f.key || ''),
    model: String(process.env.LLM_MODEL || f.model || 'deepseek-chat'),
    timeout: parseInt(process.env.LLM_TIMEOUT_MS || String(f.timeout || 20000), 10)
  };
}

async function chatCompletion(cfg, system, user, opts) {
  if (!cfg.key) throw new Error('LLM_KEY 未配置');
  const body = {
    model: cfg.model,
    temperature: opts.temperature,
    max_tokens: opts.maxTokens,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ]
  };
  const r = await postJson(cfg.base + '/chat/completions', {
    'Authorization': 'Bearer ' + cfg.key
  }, body, cfg.timeout);
  const txt = r && r.choices && r.choices[0] && r.choices[0].message
    ? r.choices[0].message.content
    : '';
  if (!txt) throw new Error('LLM 空返回');
  return txt;
}

/* ---------------- 人物 / 线索拼装 ---------------- */
function castLines(npcs) {
  const out = [];
  Object.keys(npcs || {}).forEach(function (k) {
    if (k === 'narrator') return;
    const n = npcs[k];
    if (n && n.name) out.push('- ' + n.name + (n.role ? '（' + n.role + '）' : ''));
  });
  return out.join('\n');
}

function pickTarget(text, npcs) {
  let hit = null;
  const s = String(text || '');
  Object.keys(npcs || {}).forEach(function (k) {
    if (k === 'narrator') return;
    const n = npcs[k];
    if (n && n.name && s.indexOf(n.name) >= 0) hit = k;
  });
  return hit;
}

/* ---------------- 三个 system prompt ---------------- */
function sysRewrite(speaker) {
  return [
    '你是一个末世文字冒险的 DM（主持人），语气冷、克制、具体，短句为主。',
    '你只会收到一条已经判定好的「原始叙述」，你的唯一任务是把它换一种说法重写。',
    '硬规则：',
    '1. 不得新增任何人物、地点、线索、数字、因果结论；不得改变谁说了什么。',
    '2. 不得透露凶手、结局、后续剧情；不得评价玩家的推理。',
    '3. 保留原叙述里的全部关键信息（物品、方位、动作结果）。',
    '4. 长度不超过原文的 1.6 倍，不加标题、不加引号包裹、不写「旁白：」。',
    '5. 只输出重写后的正文，不要任何解释。',
    '本次的说话人是：' + speaker + '。'
  ].join('\n');
}

function sysChat(p) {
  return [
    '你在一场蒸汽时代、低魔的硬推理剧本杀里扮演 NPC，玩家是受雇的侦探。',
    '当前幕：' + (p.actName || '') + '；地点：' + (p.place || '') + '。',
    '在场人物：',
    castLines(p.npcs),
    '玩家已经掌握的线索：' + (p.got && p.got.length ? p.got.join('、') : '暂时没有'),
    '',
    '硬规则（违反即失败）：',
    '1. 绝对不能说破凶手是谁，也不能暗示「就是他 / 就是她」。被追问就含糊、转移话题、或说「我什么都不知道」。',
    '2. 不编造任何新的线索、人名、地名、物证、数字。只能基于已知线索和角色常识回应。',
    '3. 一次只让一个人说话，2~4 句，口语化，符合身份；不要写「XX 说：」这种标签，直接给台词或旁白。',
    '4. 如果这个角色不可能知道玩家问的事，就说不知道，不要硬编。',
    '5. 不评价玩家推理对错，不说「再想想」这类跳出角色的话。',
    '6. 不要输出 Markdown、列表、标题、括号说明。'
  ].join('\n');
}

function sysHint(p) {
  return [
    '你是剧本杀的 DM。玩家卡住了，需要一句方向提示。',
    '当前幕：' + (p.actName || '') + '；地点：' + (p.place || '') + '。',
    '本幕能做的事：' + ((p.hint && p.hint.length) ? p.hint.join(' / ') : '四处查看、找人问话'),
    '玩家已拿线索：' + (p.got && p.got.length ? p.got.join('、') : '暂时没有'),
    '',
    '规则：',
    '1. 只指「去看什么 / 问谁」，绝不给答案，绝不提凶手，绝不提前揭示结局。',
    '2. 1~2 句，口语，像旁白在耳边提醒。',
    '3. 不输出 Markdown、列表、标题。'
  ].join('\n');
}

/* ---------------- 主入口 ---------------- */
exports.main = async function (event) {
  const method = (event && (event.httpMethod ||
    (event.requestContext && event.requestContext.httpMethod))) || 'POST';
  if (method === 'OPTIONS') return json(200, { ok: true });

  const body = pickBody(event);
  const mode = String(body.mode || 'rewrite').toLowerCase();

  const payload = {
    scriptId: String(body.scriptId || '').slice(0, 40),
    actId: String(body.actId || '').slice(0, 12),
    actName: String(body.actName || '').slice(0, 24),
    place: String(body.place || '').slice(0, 40),
    text: String(body.text || '').slice(0, 120),
    hint: Array.isArray(body.hint) ? body.hint.slice(0, 6).map(function (x) { return String(x).slice(0, 20); }) : [],
    npcs: (body.npcs && typeof body.npcs === 'object') ? body.npcs : {},
    got: Array.isArray(body.got) ? body.got.slice(0, 30).map(function (x) { return String(x).slice(0, 8); }) : [],
    action: body.action && typeof body.action === 'object' ? {
      who: String(body.action.who || 'narrator').slice(0, 20),
      say: String(body.action.say || '').slice(0, 600)
    } : null
  };

  let cfg;
  try { cfg = llmConfig(); } catch (e) { cfg = null; }

  /* ---------- hint：只给方向 ---------- */
  if (mode === 'hint') {
    const fallback = payload.hint.length
      ? '可以试试：' + payload.hint[0]
      : '能查的地方再走一遍，能问的人再问一遍。';
    if (!cfg || !cfg.key) {
      return json(200, { ok: true, say: fallback, who: 'narrator', source: 'fallback', note: 'LLM 未配置' });
    }
    try {
      const txt = await chatCompletion(cfg, sysHint(payload),
        '给一句方向提示。', { temperature: 0.6, maxTokens: 120 });
      return json(200, { ok: true, say: cleanSay(txt, fallback), who: 'narrator', source: 'llm' });
    } catch (e) {
      return json(200, { ok: true, say: fallback, who: 'narrator', source: 'fallback', note: String(e && e.message || e).slice(0, 160) });
    }
  }

  /* ---------- chat：NPC 自由对话 ---------- */
  if (mode === 'chat') {
    const target = pickTarget(payload.text, payload.npcs) || 'narrator';
    const fallbackMap = {
      narrator: '街上的雨小了一点。没人接你的话。',
      default: '“……我不知道你在说什么。”'
    };
    const fallback = target === 'narrator' ? fallbackMap.narrator : fallbackMap.default;

    if (!cfg || !cfg.key) {
      return json(200, { ok: true, say: fallback, who: target, source: 'fallback', note: 'LLM 未配置' });
    }
    try {
      const npcName = (payload.npcs[target] && payload.npcs[target].name) || '旁白';
      const user = [
        '玩家说：「' + payload.text + '」',
        target === 'narrator'
          ? '用旁白（第三人称）描写在场反应，不要输出任何角色的长篇台词。'
          : '你是' + npcName + '，用第一人称回一句，符合你的身份和刚才的语气。'
      ].join('\n');
      const txt = await chatCompletion(cfg, sysChat(payload), user,
        { temperature: 0.9, maxTokens: 300 });
      return json(200, { ok: true, say: cleanSay(txt, fallback), who: target, source: 'llm' });
    } catch (e) {
      return json(200, { ok: true, say: fallback, who: target, source: 'fallback', note: String(e && e.message || e).slice(0, 160) });
    }
  }

  /* ---------- rewrite：兼容旧调用，改写已判定好的那句话 ---------- */
  const fallback = (payload.action && payload.action.say) || '';
  if (!fallback) {
    return json(400, { ok: false, error: 'missing action.say' });
  }
  if (!cfg || !cfg.key) {
    return json(200, { ok: true, say: fallback, who: (payload.action && payload.action.who) || 'narrator', source: 'fallback', note: 'LLM 未配置' });
  }

  const who = payload.action.who;
  const npc = payload.npcs[who] || null;
  const speaker = (who === 'narrator' || !npc)
    ? '旁白（第三人称，不出现「你听到」这类转述）'
    : npc.name + '（' + (npc.role || '') + '，第一人称说话，用引号）';

  try {
    const user = [
      '场景：' + (payload.actName || payload.actId || '') + ' · ' + payload.scriptId,
      '说话人：' + speaker,
      '玩家刚刚做的是：「' + payload.text.slice(0, 80) + '」',
      '原始叙述：',
      fallback,
      '',
      '把它重写一遍，保持信息完全一致。'
    ].join('\n');
    const txt = await chatCompletion(cfg, sysRewrite(speaker), user,
      { temperature: 0.8, maxTokens: 400 });
    return json(200, { ok: true, say: cleanSay(txt, fallback), who: who, source: 'llm' });
  } catch (e) {
    return json(200, {
      ok: true,
      say: fallback,
      who: who,
      source: 'fallback',
      note: String(e && e.message || e).slice(0, 160)
    });
  }
};
