/* ============================================================
   余烬纪 · interact.js
   场景化交互层：手电筒 / 热点 / 拾取
   ------------------------------------------------------------
   依赖：interact-data.js（热点表）、game.js（GameAPI）。
   本文件只碰 DOM 与视觉，剧情数值一律走 GameAPI。
   ============================================================ */
(function () {
  'use strict';

  var BEAM = 190;
  var ready = false;
  var torch = false;
  var raf = 0;
  var cur = { x: 0, y: 0 };
  var tgt = { x: 0, y: 0 };
  var nodes = [];

  var play, layer, overlay, box, torchBtn, torchState, listBtn;

  function $(s, r) { return (r || document).querySelector(s); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function short(t) {
    var s = String(t || '').replace(/^「/, '').replace(/」$/, '');
    return s.length > 9 ? s.slice(0, 8) + '…' : s;
  }

  function init() {
    if (ready) return;
    play = $('#scr-play');
    layer = $('#ix-scene');
    overlay = $('#ix-torch');
    box = $('#ix-hotspots');
    torchBtn = $('#ix-torch-btn');
    torchState = $('#ix-torch-state');
    listBtn = $('#ix-list-toggle');
    if (!play || !box || !overlay) return;
    ready = true;

    var r = play.getBoundingClientRect();
    cur.x = tgt.x = r.width / 2;
    cur.y = tgt.y = r.height / 2;
    paintPointer();

    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });

    if (torchBtn) torchBtn.addEventListener('click', toggleTorch);
    if (listBtn) listBtn.addEventListener('click', function () {
      var open = play.classList.toggle('list-open');
      listBtn.textContent = open ? '收起列表' : '文字选项';
    });
  }

  function onPointer(e) {
    if (!ready) return;
    var r = play.getBoundingClientRect();
    tgt.x = e.clientX - r.left;
    tgt.y = e.clientY - r.top;
    if (!torch) {
      cur.x = tgt.x;
      cur.y = tgt.y;
      paintPointer();
    }
  }

  function paintPointer() {
    if (!overlay) return;
    overlay.style.setProperty('--mx', cur.x + 'px');
    overlay.style.setProperty('--my', cur.y + 'px');
  }

  function loop() {
    if (!torch) { raf = 0; return; }
    cur.x += (tgt.x - cur.x) * 0.28;
    cur.y += (tgt.y - cur.y) * 0.28;
    paintPointer();
    updateLit();
    raf = requestAnimationFrame(loop);
  }

  function setTorch(on) {
    if (!ready) init();
    if (!ready) return;
    torch = !!on;
    play.classList.toggle('torch-on', torch);
    if (torchBtn) {
      torchBtn.classList.toggle('on', torch);
      torchBtn.setAttribute('aria-pressed', torch ? 'true' : 'false');
    }
    if (torchState) torchState.textContent = torch ? '开' : '关';
    if (torch) {
      if (!raf) raf = requestAnimationFrame(loop);
    } else {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      updateLit();
    }
  }

  function toggleTorch() {
    setTorch(!torch);
    var api = window.GameAPI;
    if (api && api.setTorch) api.setTorch(torch);
    if (torch && !window.__ixTorchMoved) {
      window.__ixTorchMoved = true;
      if (window.toast) window.toast('光柱已亮 · 移动鼠标照向暗处');
    }
  }

  function state() {
    var api = window.GameAPI;
    return api && api.state ? api.state() : null;
  }

  function taken(def) {
    var s = state();
    var take = def.take;
    if (!s || !take) return false;
    if (take.flag && s.flags && s.flags[take.flag]) return true;
    if (take.items && s.items) {
      for (var i = 0; i < take.items.length; i++) {
        if (s.items.indexOf(take.items[i]) !== -1) return true;
      }
    }
    return false;
  }

  function choiceIndex(avail, key) {
    if (typeof key === 'number') return key >= 0 && key < avail.length ? key : -1;
    for (var i = 0; i < avail.length; i++) {
      if (avail[i].t === key) return i;
    }
    return -1;
  }

  function addHotspot(def, choice, idx) {
    var el = document.createElement('button');
    el.type = 'button';
    el.className = 'ix-hotspot dir-' + (def.dir || 'right') +
      (def.kind === 'pick' ? ' ix-pick' : '') +
      (def.light ? ' needs-light' : '');
    el.style.left = def.x + '%';
    el.style.top = def.y + '%';

    var mark = def.kind === 'pick' ? '•' : (idx == null ? '·' : String(idx + 1).padStart(2, '0'));
    el.innerHTML =
      '<span class="ix-dot"><i>' + esc(mark) + '</i></span>' +
      '<span class="ix-line"></span>' +
      '<span class="ix-cap"><b>' + esc(def.label || short(choice && choice.t)) + '</b></span>';

    el.addEventListener('click', function (e) {
      e.stopPropagation();
      var api = window.GameAPI;
      if (!api) return;
      if (def.take) {
        if (taken(def)) { el.remove(); return; }
        api.take(def.take);
        el.remove();
        refresh();
      } else if (choice && api.pick) {
        api.pick(choice);
      }
    });

    box.appendChild(el);
    nodes.push({ el: el, def: def });
    return el;
  }

  function clear() {
    if (!ready) init();
    if (box) box.innerHTML = '';
    nodes = [];
    if (play) play.classList.remove('ix-scene-mode', 'list-open');
    if (listBtn) listBtn.textContent = '文字选项';
  }

  function render(id, node, avail) {
    clear();
    if (!ready || !box) return 0;
    avail = avail || [];
    var custom = (window.INTERACT_NODES && window.INTERACT_NODES[id]) || {};
    var defs = custom.hotspots || [];
    var used = [];
    var count = 0;
    var hasLight = false;

    defs.forEach(function (def) {
      if (def.light) hasLight = true;
      if (taken(def)) return;
      if (def.take) {
        addHotspot(def, null, null);
        return;
      }
      var i = choiceIndex(avail, def.choice);
      if (i === -1 || used.indexOf(i) !== -1) return;
      used.push(i);
      addHotspot(def, avail[i], i);
      count++;
    });

    var slots = window.INTERACT_SLOTS || [];
    avail.forEach(function (c, i) {
      if (used.indexOf(i) !== -1) return;
      var slot = slots[i % slots.length] || { x: 50, y: 50 + i * 8, dir: 'right' };
      addHotspot({
        x: slot.x, y: slot.y, dir: slot.dir, label: short(c.t)
      }, c, i);
      count++;
    });

    if (count === avail.length && count > 0) play.classList.add('ix-scene-mode');
    updateLit();

    if (hasLight && !torch && !window.__ixTorchHinted) {
      window.__ixTorchHinted = true;
      if (window.toast) window.toast('暗处有东西 · 点亮右上角的「手电」');
    }
    return count;
  }

  function refresh() {
    nodes = nodes.filter(function (n) {
      if (n.def.take && taken(n.def)) {
        n.el.remove();
        return false;
      }
      return true;
    });
    updateLit();
  }

  function updateLit() {
    if (!ready || !play) return;
    var r = play.getBoundingClientRect();
    nodes.forEach(function (n) {
      if (!n.def.light || !n.el.parentNode) return;
      var d = n.el.querySelector('.ix-dot');
      if (!d) return;
      var dr = d.getBoundingClientRect();
      var x = dr.left + dr.width / 2 - r.left;
      var y = dr.top + dr.height / 2 - r.top;
      var dist = Math.sqrt((x - cur.x) * (x - cur.x) + (y - cur.y) * (y - cur.y));
      n.el.classList.toggle('lit', torch && dist <= BEAM);
    });
  }

  window.Interact = {
    init: init,
    render: render,
    clear: clear,
    refresh: refresh,
    setTorch: setTorch,
    isTorchOn: function () { return torch; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
