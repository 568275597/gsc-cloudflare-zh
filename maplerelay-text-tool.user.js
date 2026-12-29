// ==UserScript==
// @name         枫叶后台：反调试解除 + 文字替换面板
// @namespace    https://github.com/568275597
// @version      1.1.0
// @description  解除 maplerelay.com 的 disable-devtool 反调试（F12 / 右键可用）；自建替换规则面板，改数字按边界匹配，44 不会误伤 144 / 44.1 / 34.3
// @author       dayu
// @match        https://maplerelay.com/*
// @match        https://*.maplerelay.com/*
// @run-at       document-start
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @noframes
// ==/UserScript==

/* ============================================================
 * 第一部分：反调试旁路（必须 document-start）
 * 站点首页 JS 里 r()({interval:1000,detectors:[1,2,3,4,5,7]}) 即 disable-devtool，
 * 探测到控制台打开后就：window.open('','_self') 刷白 → window.close() → history.back()
 * → 500ms 后 location.href 跳到 theajack.github.io/disable-devtool/404.html
 * 这里三重拦截：掐断检测定时器 + 无效化自毁动作 + 糊掉尺寸判定
 * ============================================================ */
(function antiDebug() {
  'use strict';

  // 1) 掐断检测主循环：该库 setInterval 回调源码里含 isSuspend 判断，特征唯一
  try {
    var rawSetInterval = window.setInterval;
    window.setInterval = function (fn, delay) {
      try {
        if (typeof fn === 'function' && String(fn).indexOf('isSuspend') !== -1) return 0;
      } catch (e) {}
      return rawSetInterval.apply(window, arguments);
    };
  } catch (e) {}

  // 2) 兜底：自毁动作无效化
  try {
    var rawOpen = window.open;
    window.open = function (url, name) {
      if (!url || url === '' || name === '_self') return null;
      return rawOpen.apply(window, arguments);
    };
  } catch (e) {}
  try { window.close = function () {}; } catch (e) {}

  // 3) 兜底：拦住跳 404 页的 setTimeout（回调源码含该域名）
  try {
    var rawSetTimeout = window.setTimeout;
    window.setTimeout = function (fn, delay) {
      try {
        if (typeof fn === 'function' && /disable-devtool\/404/.test(String(fn))) return 0;
      } catch (e) {}
      return rawSetTimeout.apply(window, arguments);
    };
  } catch (e) {}

  // 4) 兜底：尺寸型检测（outer - inner > 200）失效
  try {
    Object.defineProperty(window, 'outerWidth', {
      configurable: true,
      get: function () { return window.innerWidth; }
    });
    Object.defineProperty(window, 'outerHeight', {
      configurable: true,
      get: function () { return window.innerHeight; }
    });
  } catch (e) {}
})();

/* ============================================================
 * 第二部分：文字替换 + 规则面板
 * 匹配规则：
 *   1. 纯数字/小数（44、44.1、34.3）→ 按"数字边界"匹配，
 *      前后不能紧邻数字或小数点，所以 44 不会命中 144 / 44.1 / 34.35
 *   2. 其他文字 → 按"包含"匹配（整段替换可选）
 *   3. 勾了"整段"→ 仅当这个文本节点整段等于原文时才换
 * 规则保存在油猴本地，面板里随时增删改
 * ============================================================ */
(function textTool() {
  'use strict';

  const STORE_KEY = 'maple_text_rules_v2';
  const NUM_RE = /^-?\d+(?:\.\d+)?$/;

  /* ---------- 存储 ---------- */
  const gmGet = (k, d) => {
    try { return typeof GM_getValue === 'function' ? GM_getValue(k, d) : JSON.parse(localStorage.getItem(k) || 'null') ?? d; }
    catch (e) { return d; }
  };
  const gmSet = (k, v) => {
    try { typeof GM_setValue === 'function' ? GM_setValue(k, v) : localStorage.setItem(k, JSON.stringify(v)); }
    catch (e) {}
  };

  let rules = gmGet(STORE_KEY, []);
  if (!Array.isArray(rules)) rules = [];

  /* ---------- 替换引擎 ---------- */
  const escapeReg = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function buildMatcher(rule) {
    const from = String(rule.from);
    if (rule.whole) {
      return { whole: true, text: from.trim(), to: rule.to };
    }
    if (NUM_RE.test(from.trim())) {
      // 数字边界：前后不可紧邻数字或小数点
      return { re: new RegExp('(?<![\\d.])' + escapeReg(from.trim()) + '(?![\\d.])', 'g'), to: rule.to };
    }
    return { re: new RegExp(escapeReg(from), 'g'), to: rule.to };
  }

  const matchers = [];
  let gen = 0;                    // 规则代次：保存后自增，让旧节点的缓存失效
  const nodeStamp = new WeakMap(); // {val, gen}：避免 44→144 这类自匹配死循环

  function rebuildMatchers() {
    matchers.length = 0;
    rules.forEach(r => {
      if (r && String(r.from).length) matchers.push(buildMatcher(r));
    });
  }

  const SKIP_TAGS = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|CODE|PRE|OPTION)$/;

  function applyTextRules(root) {
    if (!matchers.length || !root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || SKIP_TAGS.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const list = [];
    while (walker.nextNode()) list.push(walker.currentNode);

    list.forEach(node => {
      const cur = node.nodeValue;
      const snap = nodeStamp.get(node);
      if (snap && snap.val === cur && snap.gen === gen) return;
      let v = cur;
      for (const m of matchers) {
        if (m.whole) {
          if (v.trim() === m.text) v = m.to;
        } else if (m.re) {
          m.re.lastIndex = 0;
          if (m.re.test(v)) {
            m.re.lastIndex = 0;
            v = v.replace(m.re, m.to);
          }
        }
      }
      nodeStamp.set(node, { val: v, gen: gen });
      if (v !== cur) node.nodeValue = v;
    });
  }

  function applyAll() {
    applyTextRules(document.body);
  }

  /* ---------- UI：悬浮按钮 + 规则面板 + 点选拾取 ---------- */
  const CSS = `
  #maple-tool-btn{position:fixed;left:12px;bottom:12px;z-index:2147483647;padding:7px 12px;border-radius:8px;
    font-size:12px;line-height:1.2;background:#1877f2;color:#fff;cursor:pointer;user-select:none;
    box-shadow:0 2px 10px rgba(0,0,0,.25);font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif}
  #maple-tool-btn.on{background:#e02424}
  #maple-panel{position:fixed;right:16px;bottom:16px;width:430px;max-height:72vh;display:none;z-index:2147483647;
    background:#fff;color:#1a1a1a;border-radius:12px;box-shadow:0 8px 40px rgba(0,0,0,.28);
    font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif;font-size:13px;overflow:hidden}
  #maple-panel.show{display:flex;flex-direction:column}
  #maple-panel .hd{padding:12px 14px;border-bottom:1px solid #eee;font-weight:600;font-size:14px;
    display:flex;justify-content:space-between;align-items:center;background:#fafafa}
  #maple-panel .hd .x{cursor:pointer;color:#888;font-size:18px;line-height:1;padding:0 4px}
  #maple-panel .tip{padding:8px 14px;color:#666;font-size:11.5px;line-height:1.6;background:#f6f9ff;border-bottom:1px solid #eee}
  #maple-panel .body{padding:10px 14px;overflow:auto;flex:1}
  #maple-panel .row{display:flex;gap:6px;align-items:center;margin-bottom:8px}
  #maple-panel input[type=text]{flex:1;min-width:0;padding:6px 8px;border:1px solid #d9d9d9;border-radius:6px;font-size:12.5px;outline:none}
  #maple-panel input[type=text]:focus{border-color:#1877f2}
  #maple-panel .arrow{color:#999;flex:0 0 auto}
  #maple-panel label.chk{flex:0 0 auto;font-size:11px;color:#666;display:flex;align-items:center;gap:3px;white-space:nowrap}
  #maple-panel .del{flex:0 0 auto;cursor:pointer;color:#c00;font-size:15px;padding:0 4px}
  #maple-panel .ft{padding:10px 14px;border-top:1px solid #eee;display:flex;gap:8px;background:#fafafa}
  #maple-panel button{border:0;border-radius:7px;padding:7px 12px;font-size:12.5px;cursor:pointer;font-family:inherit}
  #maple-panel .primary{background:#1877f2;color:#fff}
  #maple-panel .ghost{background:#eef1f6;color:#333}
  #maple-panel .pick{background:#fff0f0;color:#c00}
  #maple-panel .empty{color:#999;font-size:12px;padding:14px 0;text-align:center}
  .maple-pick-hl{outline:2px solid #e02424 !important}
  `;

  let pickMode = false;
  let hoverEl = null;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function toast(msg) {
    const t = el('div', null, msg);
    Object.assign(t.style, {
      position: 'fixed', left: '50%', bottom: '78px', transform: 'translateX(-50%)',
      zIndex: '2147483647', padding: '8px 14px', borderRadius: '8px', fontSize: '13px',
      background: 'rgba(0,0,0,.82)', color: '#fff', pointerEvents: 'none',
      fontFamily: 'system-ui,"Microsoft YaHei",sans-serif'
    });
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  function renderRows() {
    const body = document.getElementById('maple-rows');
    if (!body) return;
    body.innerHTML = '';
    if (!rules.length) {
      body.appendChild(el('div', 'empty', '还没有规则。点下方「＋ 添加一行」或「点页面拾取」。'));
    }
    rules.forEach((r, i) => {
      const row = el('div', 'row');
      const inFrom = el('input');
      inFrom.type = 'text';
      inFrom.placeholder = '原文（如 44 ）';
      inFrom.value = r.from || '';
      inFrom.oninput = () => { rules[i].from = inFrom.value; };

      const inTo = el('input');
      inTo.type = 'text';
      inTo.placeholder = '改成';
      inTo.value = r.to == null ? '' : r.to;
      inTo.oninput = () => { rules[i].to = inTo.value; };

      const chk = el('label', 'chk');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!r.whole;
      cb.onchange = () => { rules[i].whole = cb.checked; };
      chk.appendChild(cb);
      chk.appendChild(document.createTextNode('整段'));

      const del = el('span', 'del', '×');
      del.title = '删除这条';
      del.onclick = () => { rules.splice(i, 1); renderRows(); };

      row.appendChild(inFrom);
      row.appendChild(el('span', 'arrow', '→'));
      row.appendChild(inTo);
      row.appendChild(chk);
      row.appendChild(del);
      body.appendChild(row);
    });
  }

  function openPanel(show) {
    const p = document.getElementById('maple-panel');
    if (!p) return;
    p.classList.toggle('show', show !== false);
    if (show !== false) renderRows();
  }

  function saveAndApply() {
    rules = rules.filter(r => String(r.from || '').trim().length > 0);
    gmSet(STORE_KEY, rules);
    rebuildMatchers();
    gen++;          // 让所有节点缓存失效，按新规则重扫一遍
    applyAll();
    toast('已保存 ' + rules.length + ' 条规则，刷新后仍生效');
  }

  function setPick(on) {
    pickMode = on;
    const btn = document.getElementById('maple-tool-btn');
    if (btn) {
      btn.textContent = on ? '点文字…（Esc 退出）' : '文字替换';
      btn.classList.toggle('on', on);
    }
    document.body.style.cursor = on ? 'crosshair' : '';
    if (!on && hoverEl) { hoverEl.classList.remove('maple-pick-hl'); hoverEl = null; }
    if (on) openPanel(false);
  }

  function onMove(e) {
    if (!pickMode) return;
    const t = e.target;
    if (!t || t === hoverEl) return;
    if (hoverEl) hoverEl.classList.remove('maple-pick-hl');
    hoverEl = t;
    t.classList.add('maple-pick-hl');
  }

  function onClick(e) {
    if (!pickMode) return;
    if (e.target.id === 'maple-tool-btn') return;
    e.preventDefault();
    e.stopPropagation();

    const target = e.target;
    const picked = (target.innerText || '').trim();
    if (!picked) { toast('这块没有文字，换个元素点'); return; }
    setPick(false);

    rules.push({ from: picked, to: '' });
    gmSet(STORE_KEY, rules);
    openPanel(true);
    renderRows();
    const rows = document.querySelectorAll('#maple-rows .row');
    const last = rows[rows.length - 1];
    if (last) {
      const toInput = last.querySelectorAll('input[type=text]')[1];
      if (toInput) toInput.focus();
    }
    toast('已抓取原文，在右侧面板填「改成」后保存');
  }

  function onKey(e) {
    if (e.key === 'Escape' && pickMode) setPick(false);
  }

  function initUI() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    const btn = el('div', null, '文字替换');
    btn.id = 'maple-tool-btn';
    btn.dataset.drag = '0';
    document.body.appendChild(btn);
    btn.addEventListener('mousemove', (e) => {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 4) btn.dataset.drag = '1';
    });
    btn.addEventListener('mousedown', () => { btn.dataset.drag = '0'; });
    btn.addEventListener('click', () => {
      if (btn.dataset.drag === '1') { btn.dataset.drag = '0'; return; }
      const p = document.getElementById('maple-panel');
      openPanel(!p.classList.contains('show'));
    });

    const panel = el('div');
    panel.id = 'maple-panel';

    const hd = el('div', 'hd');
    hd.appendChild(el('span', null, '文字替换规则'));
    const x = el('span', 'x', '×');
    x.onclick = () => openPanel(false);
    hd.appendChild(x);
    panel.appendChild(hd);

    panel.appendChild(el('div', 'tip',
      '数字按边界匹配：改 44 不会动到 144、44.1、34.35。勾「整段」= 该文本整段等于原文才替换。规则存本地，刷新仍生效。'));

    const body = el('div', 'body');
    body.id = 'maple-rows';
    panel.appendChild(body);

    const ft = el('div', 'ft');
    const addBtn = el('button', 'ghost', '＋ 添加一行');
    addBtn.onclick = () => {
      rules.push({ from: '', to: '', whole: false });
      renderRows();
      const rows = document.querySelectorAll('#maple-rows .row');
      const last = rows[rows.length - 1];
      if (last) last.querySelector('input[type=text]').focus();
    };
    const pickBtn = el('button', 'pick', '点页面拾取');
    pickBtn.onclick = () => setPick(true);
    const saveBtn = el('button', 'primary', '保存并应用');
    saveBtn.onclick = saveAndApply;
    const clearBtn = el('button', 'ghost', '清空');
    clearBtn.onclick = () => {
      if (!confirm('清空全部规则？（页面会刷新还原原文）')) return;
      rules = [];
      gmSet(STORE_KEY, []);
      rebuildMatchers();
      location.reload();
    };

    ft.appendChild(addBtn);
    ft.appendChild(pickBtn);
    ft.appendChild(saveBtn);
    ft.appendChild(clearBtn);
    panel.appendChild(ft);
    document.body.appendChild(panel);

    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
  }

  /* ---------- 启动 ---------- */
  function boot() {
    rebuildMatchers();
    applyAll();
    initUI();

    // Vue 重渲染会覆盖文字：持续复查（防抖）
    let timer = null;
    new MutationObserver(() => {
      if (timer) return;
      timer = setTimeout(() => { timer = null; applyAll(); }, 120);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
