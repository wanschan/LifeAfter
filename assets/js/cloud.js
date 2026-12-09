/* ============================================================
   余烬纪 · 云端账号桥（邮箱验证码 / 邮箱密码 双登录 + 云端进度）
   ------------------------------------------------------------
   登录链路（全部走云函数 HTTP 网关，不依赖浏览器 SDK / 安全域名）：
     1) 验证码：sendCode(email) -> auth-email action=send   发 6 位码
                verify(email, code) -> action=verify       校验，拿 token
     2) 密码：  setPassword(email, code, pwd) -> action=setpwd  验证码 + 新密码，签发 token
                loginPwd(email, pwd)        -> action=pwdlogin  直接校验密码，签发 token
     3) token 存 localStorage，30 天有效
     4) save/load -> auth-email action=save/load 代理云存档

   云存档只在「拿到 token」后才有：token 为空时 save/load 直接返回 false/null，
   进度只落 localStorage（换设备就没了）。所以不要再用本地万能码进游戏——
   任何登录方式都必须换取真 token。

   为什么不用 cloudbase JS SDK 的自定义登录：
     当前环境是 PostgreSQL 底座 + supabase-like auth，custom 登录方式未开启，
     且套餐不允许添加安全域名，浏览器 SDK 换登录态会被 CORS 拦死。
     云函数签发的 HMAC token 走自家网关（CORS 全开），稳定可用。

   未登录 = 不能玩。所有「进入剧本 / 进入废土」入口都会被登录门挡住。

   可逆默认值：
     window.__CLOUD_ENV__      环境 ID
     window.__CLOUD_AUTH_URL__ 云函数 HTTP 地址
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) {
    return Array.prototype.slice.call((r || document).querySelectorAll(s));
  };

  /* ---------- 配置 ---------- */
  var ENV_ID = window.__CLOUD_ENV__ || '';
  var AUTH_URL = window.__CLOUD_AUTH_URL__ || '';
  function cfgEnv() { return window.__CLOUD_ENV__ || ENV_ID; }
  function cfgAuth() { return window.__CLOUD_AUTH_URL__ || AUTH_URL; }

  /* ---------- 状态 ---------- */
  var user = null;      // { uid, customUserId }
  var token = null;     // 云函数签发的 HMAC token
  var inited = false;
  var MODE = 'code';    // code | pwd | setpw
  var saveWarned = false;

  var LS_KEY = 'yhj_cloud_uid';
  var LS_TOKEN = 'yhj_cloud_token';
  var LS_EMAIL = 'yhj_cloud_email';
  var TEST_KEY = 'yhj_cloud_test';   // 旧版本「888888 万能码」留下的标记，只用于清理

  /* ============================================================
     工具
     ============================================================ */
  function post(url, payload, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var ctl = null;
      var timer = null;
      var opt = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {})
      };
      try {
        if (window.AbortController) {
          ctl = new AbortController();
          opt.signal = ctl.signal;
        }
      } catch (e) { ctl = null; }
      timer = setTimeout(function () {
        if (ctl) { try { ctl.abort(); } catch (e) {} }
        reject(new Error('请求超时，检查网络后重试'));
      }, timeoutMs || 15000);
      fetch(url, opt).then(function (r) {
        clearTimeout(timer);
        return r.json().catch(function () { throw new Error('HTTP ' + r.status); });
      }).then(resolve).catch(function (e) {
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  function call(action, payload) {
    var url = cfgAuth();
    if (!url) return Promise.reject(new Error('未配置云函数地址'));
    var body = {};
    body.action = action;
    for (var k in (payload || {})) { if (Object.prototype.hasOwnProperty.call(payload, k)) body[k] = payload[k]; }
    return post(url, body).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.note) || (r && r.error) || '请求失败');
      return r;
    });
  }

  function toast(msg, kind) {
    if (window.toast) { window.toast(msg, kind); return; }
    var w = $('#toast-wrap');
    if (!w) { console.log('[cloud]', msg); return; }
    var d = document.createElement('div');
    d.className = 'toast' + (kind ? ' ' + kind : '');
    d.textContent = msg;
    w.appendChild(d);
    setTimeout(function () { d.remove(); }, 2200);
  }

  function isConfigured() {
    return !!(cfgEnv() && cfgAuth());
  }

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /* ============================================================
     登录门 UI
     ============================================================ */
  function showGate() {
    var g = $('#scr-login');
    if (!g) return;
    g.classList.add('on');
    if (!isConfigured()) {
      gateMsg('云端未配置：需填环境 ID 与云函数地址', true);
    } else if (!cfgAuth()) {
      gateMsg('未配置云函数地址', true);
    }
  }
  function hideGate() {
    var g = $('#scr-login');
    if (g) g.classList.remove('on');
  }
  function gateMsg(msg, isErr) {
    var el = $('#lg-msg');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'lg-msg' + (isErr ? ' err' : '');
  }

  /* 三种模式：验证码 / 密码 / 验证码设密码 */
  function setMode(m) {
    MODE = (m === 'pwd' || m === 'setpw') ? m : 'code';
    var form = $('#lg-form');
    if (form) form.setAttribute('data-mode', MODE);

    $$('.lg-tab').forEach(function (b) {
      var on = b.getAttribute('data-mode') === MODE;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    var go = $('#lg-go');
    if (go) {
      if (MODE === 'setpw') go.innerHTML = '设置密码并进入 <span class="ar">&#8594;</span>';
      else if (MODE === 'pwd') go.innerHTML = '密码登录 <span class="ar">&#8594;</span>';
      else go.innerHTML = '登录并进入 <span class="ar">&#8594;</span>';
    }

    var toSet = $('#lg-to-setpw');
    var toPwd = $('#lg-to-pwd');
    if (toSet) toSet.hidden = (MODE === 'setpw');
    if (toPwd) toPwd.hidden = (MODE === 'pwd');

    gateMsg('');
  }

  /* ============================================================
     发码 / 校验 / 密码
     ============================================================ */
  function sendCode(email) {
    return call('send', { email: email });
  }
  function verify(email, code) {
    return call('verify', { email: email, code: code }).then(function (r) {
      if (!r.token) throw new Error('登录凭证缺失');
      return r;
    });
  }
  function loginPwd(email, password) {
    return call('pwdlogin', { email: email, password: password }).then(function (r) {
      if (!r.token) throw new Error('登录凭证缺失');
      return r;
    });
  }
  function setPassword(email, code, password) {
    return call('setpwd', { email: email, code: code, password: password }).then(function (r) {
      if (!r.token) throw new Error('登录凭证缺失');
      return r;
    });
  }

  /* token 形如 uid.exp.sig；只看 exp 做本地过期判断，签名由云函数校验 */
  function tokenValid(t) {
    try {
      var parts = String(t || '').split('.');
      if (parts.length !== 3) return false;
      return Number(parts[1]) > Date.now();
    } catch (e) { return false; }
  }

  /* ============================================================
     登录主流程
     ============================================================ */
  function applyLogin(r, email) {
    user = { uid: r.uid, customUserId: email || r.email || r.uid };
    token = r.token;
    try {
      localStorage.setItem(LS_KEY, user.uid);
      localStorage.setItem(LS_TOKEN, token);
      if (email) localStorage.setItem(LS_EMAIL, email);
      localStorage.removeItem(TEST_KEY);
    } catch (e) {}
    return user;
  }

  function done() {
    gateMsg('');
    hideGate();
    toast('登录成功');
    window.dispatchEvent(new CustomEvent('cloud:login'));
  }

  /* ============================================================
     云存档桥（走云函数代理，绕开 CORS）
     ------------------------------------------------------------
     没有 token 就写不了云端；这时候必须让人知道，
     否则会出现「以为在同步、其实只在本机」的情况。
     ============================================================ */
  function cloudSave(scriptId, state) {
    if (!token) {
      if (!saveWarned) {
        saveWarned = true;
        toast('未登录云端，进度只存在本机', 'err');
      }
      return Promise.resolve(false);
    }
    return call('save', { token: token, scriptId: scriptId, state: state })
      .then(function () { return true; })
      .catch(function (e) {
        if (!saveWarned) {
          saveWarned = true;
          toast('云同步失败：' + (e && e.message ? e.message : '网络异常'), 'err');
        }
        return false;
      });
  }

  function cloudLoad(scriptId) {
    if (!token) return Promise.resolve(null);
    return call('load', { token: token, scriptId: scriptId })
      .then(function (r) { return r.state || null; })
      .catch(function () { return null; });
  }

  /* ============================================================
     初始化
     ============================================================ */
  /* 旧版万能码留下的本地登录态：清掉，逼一次真登录，进度才进得了云端 */
  function clearLegacyTest() {
    try {
      var em = localStorage.getItem(TEST_KEY);
      if (!em) return;
      localStorage.removeItem(TEST_KEY);
      localStorage.removeItem(LS_KEY);
      localStorage.removeItem(LS_TOKEN);
      toast('旧版试玩登录已失效，请用邮箱重新登录');
    } catch (e) {}
  }

  function restoreToken() {
    try {
      var t = localStorage.getItem(LS_TOKEN);
      var uid = localStorage.getItem(LS_KEY);
      var em = localStorage.getItem(LS_EMAIL);
      if (t && uid && /^mail_/.test(uid) && tokenValid(t)) {
        user = { uid: uid, customUserId: em || uid };
        token = t;
        return true;
      }
    } catch (e) {}
    return false;
  }

  function init() {
    if (inited) return Promise.resolve(user);
    inited = true;
    bindGate();
    setMode('code');
    clearLegacyTest();
    if (restoreToken()) {
      hideGate();
      return Promise.resolve(user);
    }
    if (!isConfigured()) {
      // 没配云端：不主动弹门，由入口拦截时在需要处弹
      return Promise.resolve(null);
    }
    showGate();
    return Promise.resolve(null);
  }

  /* ============================================================
     登录门事件绑定
     ============================================================ */
  var sending = false;
  var verifying = false;

  function bindSend(btnSel, inputSel, focusSel) {
    var btn = $(btnSel);
    if (!btn) return;
    btn.addEventListener('click', function () {
      var email = $('#lg-email');
      if (!email) return;
      var v = String(email.value || '').trim().toLowerCase();
      if (!EMAIL_RE.test(v)) { gateMsg('邮箱格式不对', true); return; }
      if (sending) return;
      sending = true;
      btn.disabled = true;
      btn.textContent = '发送中…';
      gateMsg('正在发送…');
      sendCode(v).then(function () {
        sending = false;
        btn.disabled = false;
        btn.textContent = '重新发送';
        gateMsg('验证码已发送，5 分钟内有效');
        var f = $(focusSel);
        if (f) f.focus();
      }).catch(function (err) {
        sending = false;
        btn.disabled = false;
        btn.textContent = '获取验证码';
        gateMsg(err && err.message ? err.message : '发送失败', true);
      });
    });
  }

  function readEmail() {
    var el = $('#lg-email');
    var v = String((el && el.value) || '').trim().toLowerCase();
    if (!EMAIL_RE.test(v)) { gateMsg('邮箱格式不对', true); return null; }
    try { localStorage.setItem(LS_EMAIL, v); } catch (e) {}
    return v;
  }

  function submitCode() {
    var email = readEmail();
    if (!email) return;
    var codeEl = $('#lg-code');
    var code = String((codeEl && codeEl.value) || '').trim();
    if (!/^\d{6}$/.test(code)) { gateMsg('验证码是 6 位数字', true); return; }
    gateMsg('验证中…');
    return verify(email, code).then(function (r) {
      applyLogin({ uid: r.uid, token: r.token }, email);
      done();
    }).catch(function (err) {
      gateMsg(err && err.message ? err.message : '登录失败', true);
    });
  }

  function submitPwd() {
    var email = readEmail();
    if (!email) return;
    var pwdEl = $('#lg-pwd');
    var pwd = String((pwdEl && pwdEl.value) || '');
    if (pwd.length < 6) { gateMsg('密码至少 6 位', true); return; }
    gateMsg('验证中…');
    return loginPwd(email, pwd).then(function (r) {
      applyLogin({ uid: r.uid, token: r.token }, email);
      done();
    }).catch(function (err) {
      var m = err && err.message ? err.message : '登录失败';
      if (/NO_PASSWORD|还没设过密码/.test(m)) {
        setMode('setpw');
        gateMsg('这个邮箱还没设密码：填验证码和新密码，设好就自动登录', true);
      } else {
        gateMsg(m, true);
      }
    });
  }

  function submitSetPwd() {
    var email = readEmail();
    if (!email) return;
    var cEl = $('#lg-code2'), p1El = $('#lg-pwd2'), p2El = $('#lg-pwd3');
    var c = String((cEl && cEl.value) || '').trim();
    var p1 = String((p1El && p1El.value) || '');
    var p2 = String((p2El && p2El.value) || '');
    if (!/^\d{6}$/.test(c)) { gateMsg('验证码是 6 位数字', true); return; }
    if (p1.length < 6) { gateMsg('密码至少 6 位', true); return; }
    if (p1 !== p2) { gateMsg('两次输入的密码不一样', true); return; }
    gateMsg('设置中…');
    return setPassword(email, c, p1).then(function (r) {
      applyLogin({ uid: r.uid, token: r.token }, email);
      done();
    }).catch(function (err) {
      gateMsg(err && err.message ? err.message : '设置失败', true);
    });
  }

  function bindGate() {
    var form = $('#lg-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (verifying) return;
        verifying = true;
        var run = (MODE === 'pwd') ? submitPwd : (MODE === 'setpw' ? submitSetPwd : submitCode);
        var release = function () { verifying = false; };
        try {
          Promise.resolve(run()).then(release, release);
        } catch (err) {
          release();
        }
      });
    }

    $$('.lg-tab').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });

    var toSet = $('#lg-to-setpw');
    if (toSet) toSet.addEventListener('click', function () { setMode('setpw'); });
    var toPwd = $('#lg-to-pwd');
    if (toPwd) toPwd.addEventListener('click', function () { setMode('pwd'); });

    bindSend('#lg-send', '#lg-code', '#lg-code');
    bindSend('#lg-send2', '#lg-code2', '#lg-code2');

    // 上次用过的邮箱，省得每次手打
    try {
      var em = localStorage.getItem(LS_EMAIL);
      var el = $('#lg-email');
      if (em && el && !el.value) el.value = em;
    } catch (e) {}
  }

  /* ============================================================
     对外
     ============================================================ */
  window.Cloud = {
    init: init,
    isLoggedIn: function () { return !!user; },
    user: function () { return user; },
    uid: function () { return user ? user.uid : null; },
    email: function () { return user ? (user.customUserId || user.uid) : null; },
    token: function () { return token; },
    sendCode: sendCode,
    verify: verify,
    loginPwd: loginPwd,
    setPassword: setPassword,
    mode: function () { return MODE; },
    setMode: setMode,
    showGate: showGate,
    clearTest: function () {
      try {
        localStorage.removeItem(TEST_KEY);
        localStorage.removeItem(LS_KEY);
        localStorage.removeItem(LS_TOKEN);
      } catch (e) {}
      user = null; token = null;
    },
    logout: function () {
      window.Cloud.clearTest();
      showGate();
    },
    save: cloudSave,
    load: cloudLoad,
    configured: isConfigured,
    envId: ENV_ID
  };

  /* 自动初始化 */
  document.addEventListener('DOMContentLoaded', function () { init(); });
  if (document.readyState !== 'loading') init();
})();
