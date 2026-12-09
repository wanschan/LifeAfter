/* ============================================================
   余烬纪 · 云端账号桥（邮箱验证码登录 + 云端进度）
   ------------------------------------------------------------
   登录链路（全部走云函数 HTTP 网关，不依赖浏览器 SDK / 安全域名）：
     1) sendCode(email)      -> auth-email action=send   发验证码
     2) verify(email, code)  -> auth-email action=verify 校验，拿 token
     3) token 存 localStorage，30 天有效
     4) save/load            -> auth-email action=save/load 代理云存档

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
  var user = null;      // { uid, customUserId, isLocalTest? }
  var token = null;     // 云函数签发的 HMAC token
  var inited = false;

  var LS_KEY = 'yhj_cloud_uid';
  var LS_TOKEN = 'yhj_cloud_token';
  var TEST_KEY = 'yhj_cloud_test';
  var TEST_CODE = '888888';   // 万能测试码：任意邮箱填这串即可进入，不依赖云端

  function testUid(email) {
    var s = String(email || 'test@local').toLowerCase();
    var h = 0;
    for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
    var hex = ('00000000' + (h >>> 0).toString(16)).slice(-8);
    return 'mail_' + hex + hex.slice(0, 8);
  }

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
  function setGateState(which) {
    var g = $('#scr-login');
    if (!g) return;
    g.dataset.state = which || 'email';
  }
  function gateMsg(msg, isErr) {
    var el = $('#lg-msg');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'lg-msg' + (isErr ? ' err' : '');
  }

  /* ============================================================
     发码 / 校验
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
  function applyLogin(r) {
    user = { uid: r.uid, customUserId: r.email || r.uid };
    token = r.token;
    try {
      localStorage.setItem(LS_KEY, user.uid);
      localStorage.setItem(LS_TOKEN, token);
    } catch (e) {}
    return user;
  }

  function doLogin(email, code) {
    // 本地万能码：跳过云端，直接签发一个稳定 uid 的本地登录态
    if (String(code || '').trim() === TEST_CODE) {
      var em = String(email || '').trim().toLowerCase();
      try {
        localStorage.setItem(TEST_KEY, em);
        localStorage.removeItem(LS_TOKEN);
      } catch (e) {}
      user = { uid: testUid(em), customUserId: em, isLocalTest: true };
      token = null;
      return Promise.resolve(user);
    }
    var em = String(email || '').trim().toLowerCase();
    return verify(em, code).then(function (r) {
      try { localStorage.removeItem(TEST_KEY); } catch (e) {}
      return applyLogin({ uid: r.uid, token: r.token, email: em });
    });
  }

  /* ============================================================
     云存档桥（走云函数代理，绕开 CORS）
     ============================================================ */
  function cloudSave(scriptId, state) {
    if (!user || !token) return Promise.resolve(false);
    return call('save', { token: token, scriptId: scriptId, state: state })
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  function cloudLoad(scriptId) {
    if (!user || !token) return Promise.resolve(null);
    return call('load', { token: token, scriptId: scriptId })
      .then(function (r) { return r.state || null; })
      .catch(function () { return null; });
  }

  /* ============================================================
     初始化
     ============================================================ */
  function restoreTest() {
    try {
      var em = localStorage.getItem(TEST_KEY);
      var uid = localStorage.getItem(LS_KEY);
      if (em && uid && /^mail_/.test(uid)) {
        user = { uid: uid, customUserId: em, isLocalTest: true };
        token = null;
        return true;
      }
    } catch (e) {}
    return false;
  }

  function restoreToken() {
    try {
      var t = localStorage.getItem(LS_TOKEN);
      var uid = localStorage.getItem(LS_KEY);
      if (t && uid && /^mail_/.test(uid) && tokenValid(t)) {
        user = { uid: uid, customUserId: uid };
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
    if (restoreTest() || restoreToken()) {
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

  function bindGate() {
    var form = $('#lg-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = $('#lg-email');
        var code = $('#lg-code');
        if (!email || !code) return;
        if (verifying) return;
        verifying = true;
        gateMsg('验证中…');
        doLogin(email.value, code.value).then(function () {
          verifying = false;
          gateMsg('');
          hideGate();
          toast('登录成功');
          window.dispatchEvent(new CustomEvent('cloud:login'));
        }).catch(function (err) {
          verifying = false;
          gateMsg(err && err.message ? err.message : '登录失败', true);
        });
      });
    }

    var sendBtn = $('#lg-send');
    if (sendBtn) {
      sendBtn.addEventListener('click', function () {
        var email = $('#lg-email');
        if (!email) return;
        var v = (email.value || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
          gateMsg('邮箱格式不对', true);
          return;
        }
        if (sending) return;
        sending = true;
        sendBtn.disabled = true;
        sendBtn.textContent = '发送中…';
        gateMsg('正在发送…');
        sendCode(v).then(function () {
          sending = false;
          sendBtn.disabled = false;
          sendBtn.textContent = '获取验证码';
          gateMsg('验证码已发送，5 分钟内有效');
          var code = $('#lg-code');
          if (code) code.focus();
        }).catch(function (err) {
          sending = false;
          sendBtn.disabled = false;
          sendBtn.textContent = '获取验证码';
          gateMsg(err && err.message ? err.message : '发送失败', true);
        });
      });
    }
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
    clearTest: function () {
      try {
        localStorage.removeItem(TEST_KEY);
        localStorage.removeItem(LS_KEY);
        localStorage.removeItem(LS_TOKEN);
      } catch (e) {}
      user = null; token = null;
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
