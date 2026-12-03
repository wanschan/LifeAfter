/* ============================================================
   余烬纪 · 云端账号桥（邮箱验证码登录 + 云端进度）
   ------------------------------------------------------------
   依赖顺序：本文件要在 drama.js / game.js 之后加载，因为它会挂
   window.Drama.onLoad / onSave，以及 window.Game.onLoad / onSave。

   登录方式：邮箱 + 6 位验证码。
     1) cloud.sendCode(email)   -> 云函数 auth-email action=send
     2) cloud.verify(email,code)-> 云函数 action=verify，拿 ticket
     3) ticket 交给 cloudbase 前端 SDK 的自定义登录，拿到登录态
     4) 之后所有存档都写到云数据库，进度跟着账号走

   未登录 = 不能玩。所有「进入剧本 / 进入废土」入口都会被登录门挡住。

   可逆默认值：
     CLOUD.envId       环境 ID，部署后要填（读 window.__CLOUD_ENV__）
     CLOUD.authFnUrl   云函数 HTTP 地址，部署后要填
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) {
    return Array.prototype.slice.call((r || document).querySelectorAll(s));
  };

  /* ---------- 配置（部署时填真实值） ---------- */
  var ENV_ID = window.__CLOUD_ENV__ || '';
  var AUTH_URL = window.__CLOUD_AUTH_URL__ || '';

  /* 动态读取：允许运行期覆盖 __CLOUD_ENV__ / __CLOUD_AUTH_URL__ */
  function cfgEnv() { return window.__CLOUD_ENV__ || ENV_ID; }
  function cfgAuth() { return window.__CLOUD_AUTH_URL__ || AUTH_URL; }

  /* ---------- 状态 ---------- */
  var app = null;       // cloudbase app
  var auth = null;      // cloudbase auth
  var db = null;        // cloudbase db
  var user = null;      // 当前登录用户
  var inited = false;

  var LS_KEY = 'yhj_cloud_uid';
  var TEST_KEY = 'yhj_cloud_test';
  var TEST_CODE = '888888';   // 万能测试码：任意邮箱填这串即可进入，不依赖云端

  /* 测试登录用 uid：同一邮箱稳定映射，规则与云函数 mail_<hash> 一致 */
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
        reject(new Error('请求超时'));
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
    return !!(cfgEnv() && window.cloudbase);
  }

  /* ============================================================
     登录门 UI
     ============================================================ */
  function showGate() {
    var g = $('#scr-login');
    if (!g) return;
    g.classList.add('on');
    if (!isConfigured()) {
      gateMsg('云端未配置：需填 ENV_ID 与云函数地址', true);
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
    var url = cfgAuth();
    if (!url) {
      return Promise.reject(new Error('未配置云函数地址'));
    }
    return post(url, { action: 'send', email: email }).then(function (r) {
      if (!r || !r.ok) {
        throw new Error((r && r.note) || (r && r.error) || '发送失败');
      }
      return r;
    });
  }

  function verify(email, code) {
    var url = cfgAuth();
    if (!url) {
      return Promise.reject(new Error('未配置云函数地址'));
    }
    return post(url, { action: 'verify', email: email, code: code }).then(function (r) {
      if (!r || !r.ok) {
        throw new Error((r && r.note) || (r && r.error) || '验证失败');
      }
      if (!r.ticket) throw new Error('登录票据缺失');
      return r;
    });
  }

  /* ============================================================
     登录主流程
     ============================================================ */
  function doLogin(email, code) {
    // 本地万能码：跳过云端，直接签发一个稳定 uid 的本地登录态
    if (String(code || '').trim() === TEST_CODE) {
      var em = String(email || '').trim().toLowerCase();
      user = { uid: testUid(em), customUserId: em, isLocalTest: true };
      try {
        localStorage.setItem(LS_KEY, user.uid);
        localStorage.setItem(TEST_KEY, em);
      } catch (e) {}
      return Promise.resolve(user);
    }
    return verify(email, code).then(function (r) {
      if (!auth || !auth.signInWithTicket) {
        throw new Error('登录 SDK 未就绪，请检查网络后重试');
      }
      // 用 ticket 走 cloudbase 自定义登录
      return auth.signInWithTicket(r.ticket).then(function () {
        user = auth.currentUser;
        if (user) {
          try {
            localStorage.setItem(LS_KEY, user.uid);
            localStorage.removeItem(TEST_KEY);   // 真实登录后清掉测试态，避免下次覆盖
          } catch (e) {}
        }
        return user;
      });
    });
  }

  /* ============================================================
     存档桥（给 drama.js / game.js 用）
     ============================================================ */
  function cloudDocId(scriptId) {
    var uid = user ? user.uid : 'anon';
    return uid + ':' + scriptId;
  }

  function cloudSave(scriptId, state) {
    if (!db || !user) return Promise.resolve(false);
    var doc = {
      uid: user.uid,
      scriptId: scriptId,
      state: state,
      updatedAt: Date.now()
    };
    return db.collection('drama_saves').doc(cloudDocId(scriptId))
      .set(doc)
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  function cloudLoad(scriptId) {
    if (!db || !user) return Promise.resolve(null);
    return db.collection('drama_saves').doc(cloudDocId(scriptId))
      .get()
      .then(function (r) {
        var rec = Array.isArray(r.data) ? r.data[0] : r.data;
        return (rec && rec.state) ? rec.state : null;
      })
      .catch(function () { return null; });
  }

  /* ============================================================
     初始化
     ============================================================ */
  function restoreLocalTest() {
    try {
      var em = localStorage.getItem(TEST_KEY);
      var uid = localStorage.getItem(LS_KEY);
      if (em && uid && /^mail_/.test(uid)) {
        user = { uid: uid, customUserId: em, isLocalTest: true };
        return true;
      }
    } catch (e) {}
    return false;
  }

  function init() {
    if (inited) return Promise.resolve(user);
    inited = true;

    if (restoreLocalTest()) {
      hideGate();
      bindGate();
      return Promise.resolve(user);
    }

    if (!isConfigured()) {
      // 没配 SDK / 环境：不主动弹门，由拦截入口在需要时弹；门内显示未配置提示
      bindGate();
      return Promise.resolve(null);
    }

    app = window.cloudbase.init({ env: cfgEnv() });
    auth = app.auth();
    db = app.database();

    bindGate();

    // 已有本地登录态则直接恢复，否则弹登录门
    return new Promise(function (resolve) {
      auth.getLoginState().then(function (st) {
        user = (st && st.user) || null;
        if (user) {
          hideGate();
          resolve(user);
        } else {
          showGate();
          resolve(null);
        }
      }).catch(function () {
        user = null;
        showGate();
        resolve(null);
      });
    });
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
    sendCode: sendCode,
    verify: verify,
    clearTest: function () {
      try { localStorage.removeItem(TEST_KEY); localStorage.removeItem(LS_KEY); } catch (e) {}
      user = null;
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
