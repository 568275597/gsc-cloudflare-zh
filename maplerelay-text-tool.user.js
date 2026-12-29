// ==UserScript==
// @name         枫叶后台：反调试解除 + 文字替换面板
// @namespace    https://github.com/568275597
// @version      1.4.0
// @description  解除 maplerelay.com 反调试（F12 可用）；菜单里有「打开设置页」，用表格填「查找内容 / 修改内容 / 备注」，保存后全站即时生效；也可在页面里输数字逐条改
// @author       dayu
// @match        https://maplerelay.com/*
// @match        https://*.maplerelay.com/*
// @run-at       document-start
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @noframes
// ==/UserScript==

/* ============================================================
 * 第一部分：反调试旁路（必须 document-start）
 * 站点首页 JS: r()({interval:1000,detectors:[1,2,3,4,5,7]}) 即 disable-devtool，
 * 探测到控制台打开后：window.open('','_self') 刷白 → close() → history.back()
 * → 500ms 后跳 theajack.github.io/disable-devtool/404.html
 * ============================================================ */
(function antiDebug() {
  'use strict';

  // 1) 掐断检测主循环（该库 setInterval 回调源码含 isSuspend，特征唯一）
  try {
    var rawSetInterval = window.setInterval;
    window.setInterval = function (fn, delay) {
      try {
        if (typeof fn === 'function' && String(fn).indexOf('isSuspend') !== -1) return 0;
      } catch (e) {}
      return rawSetInterval.apply(window, arguments);
    };
  } catch (e) {}

  // 2) 自毁动作无效化
  try {
    var rawOpen = window.open;
    window.open = function (url, name) {
      if (!url || url === '' || name === '_self') return null;
      return rawOpen.apply(window, arguments);
    };
  } catch (e) {}
  try { window.close = function () {}; } catch (e) {}

  // 3) 拦住跳 404 页的 setTimeout
  try {
    var rawSetTimeout = window.setTimeout;
    window.setTimeout = function (fn, delay) {
      try {
        if (typeof fn === 'function' && /disable-devtool\/404/.test(String(fn))) return 0;
      } catch (e) {}
      return rawSetTimeout.apply(window, arguments);
    };
  } catch (e) {}

  // 4) 尺寸型检测失效
  try {
    Object.defineProperty(window, 'outerWidth', { configurable: true, get: () => window.innerWidth });
    Object.defineProperty(window, 'outerHeight', { configurable: true, get: () => window.innerHeight });
  } catch (e) {}
})();

/* ============================================================
 * 第二部分：找位置 + 替换
 * 使用流程：
 *   1. 面板里输入要改的数字（44 / 44.1 / 34.3），点「查找」
 *   2. 列出页面所有含它的位置（带前后文），鼠标悬停会在页面上高亮
 *   3. 点某一条 → 输入新值 → 只改这一处，规则存本地
 * 规则三种粒度：
 *   - 定位改：只改搜索时选中的那个元素内部（CSS 路径锁定）
 *   - 全局改：页面上所有同值一起改（一键"全部替换"时用）
 *   - 数字边界：44 不会命中 144 / 44.1 / 34.35
 * ============================================================ */
(function textTool() {
  'use strict';

  const STORE_KEY = 'maple_rules_v4';
  const NOTE_KEY = 'maple_notes_v4';
  const ON_KEY = 'maple_on_v4';
  const OLD_GM_KEY = 'maple_text_rules_v3';
  const NUM_RE = /^-?\d+(?:\.\d+)?$/;

  /* ---------- 默认规则（设置页「恢复默认」用；也可以在面板里一键套用） ---------- */
  const PRESET = [
    { from: '83.60',  to: '138.00', note: '套餐总价改展示价' },
    { from: '-¥4.40', to: '0.00',   note: '优惠金额改零（整串替换，连 -¥ 一起去掉）' },
  ];

  /* ---------- 存储：localStorage，同源共享，另一个标签页保存后本页即时生效 ---------- */
  const lsGet = (k, d) => {
    try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }
    catch (e) { return d; }
  };
  const lsSet = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  };

  function loadRules() {
    let list = lsGet(STORE_KEY, null);
    if (!Array.isArray(list)) {
      // 从 1.3 及更早的油猴存储迁移一次
      try {
        const old = (typeof GM_getValue === 'function') ? GM_getValue(OLD_GM_KEY, []) : [];
        if (Array.isArray(old) && old.length) list = old;
      } catch (e) {}
    }
    return Array.isArray(list) ? list.filter(r => r && String(r.from || '').trim()) : [];
  }
  const saveRules = () => lsSet(STORE_KEY, rules);

  let rules = loadRules();
  let enabled = lsGet(ON_KEY, true) !== false;

  let presetNotes = lsGet(NOTE_KEY, {});
  if (!presetNotes || typeof presetNotes !== 'object') presetNotes = {};

  const escapeReg = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const SKIP_TAGS = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|CODE|PRE|OPTION)$/;


  function buildMatcher(rule) {
    const from = String(rule.from == null ? '' : rule.from);
    if (!from.length) return null;
    if (rule.whole) return { whole: true, text: from.trim(), to: rule.to };
    if (NUM_RE.test(from.trim())) {
      return { re: new RegExp('(?<![\\d.])' + escapeReg(from.trim()) + '(?![\\d.])', 'g'), to: rule.to };
    }
    return { re: new RegExp(escapeReg(from), 'g'), to: rule.to };
  }

  function walkTextNodes(root) {
    const out = [];
    if (!root) return out;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || SKIP_TAGS.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        // 排除脚本自己的面板与按钮，避免搜到自己写的提示文字
        if (p.closest && p.closest('#maple-panel, #maple-btn')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) out.push(walker.currentNode);
    return out;
  }

  // 给元素生成一条尽量稳定的 CSS 路径
  function buildSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && cur !== document.body && depth < 6) {
      let part = cur.tagName.toLowerCase();
      const cls = (cur.className && typeof cur.className === 'string')
        ? cur.className.trim().split(/\s+/).filter(c => c && !/^(active|hover|focus|on)$/.test(c)).slice(0, 2)
        : [];
      if (cur.id) {
        part = '#' + cur.id;
        parts.unshift(part);
        break;
      }
      if (cls.length) part += '.' + cls.join('.');
      const parent = cur.parentElement;
      if (parent) {
        const sameTag = [...parent.children].filter(c => c.tagName === cur.tagName);
        if (sameTag.length > 1) part += ':nth-of-type(' + (sameTag.indexOf(cur) + 1) + ')';
      }
      parts.unshift(part);
      cur = parent;
      depth++;
    }
    const sel = parts.join(' > ');
    try {
      return document.querySelectorAll(sel).length ? sel : '';
    } catch (e) {
      return '';
    }
  }

  // 已处理节点登记（按规则序号），防止 44→144 之类自匹配死循环
  const done = new WeakMap();

  function applyRule(rule) {
    const m = buildMatcher(rule);
    if (!m) return;

    let roots = [];
    if (rule.sel) {
      try { roots = [...document.querySelectorAll(rule.sel)]; } catch (e) { roots = []; }
    }
    if (!roots.length) roots = [document.body];

    roots.forEach(root => {
      walkTextNodes(root).forEach(node => {
        let set = done.get(node);
        if (!set) { set = new Set(); done.set(node, set); }
        if (set.has(rule)) return;

        const cur = node.nodeValue;
        let v = cur;
        if (m.whole) {
          if (v.trim() === m.text) v = m.to;
        } else {
          m.re.lastIndex = 0;
          if (m.re.test(v)) {
            m.re.lastIndex = 0;
            v = v.replace(m.re, m.to);
          }
        }
        if (v !== cur) node.nodeValue = v;
        set.add(rule);
      });
    });
  }

  function processRules() {
    if (enabled === false) return;
    rules.forEach(r => applyRule(r));
  }

  /* ---------- 设置页（菜单「打开设置页」跳到 ?maple=settings） ---------- */
  function isSettingsPage() {
    try {
      const u = new URL(location.href);
      if (u.searchParams.get('maple') === 'settings') return true;
      if (u.hash.replace('#', '') === 'maple-settings') return true;
    } catch (e) {}
    return false;
  }

  function openSettingsPage() {
    try { window.open(location.origin + '/?maple=settings', '_blank'); } catch (e) {}
  }

  const SET_CSS = `
  :root{--bg:#f6f7f9;--line:#e6e8eb;--text:#1c1f23;--muted:#6b7280;--blue:#1877f2;--red:#d93025;--green:#15803d}
  html,body{background:var(--bg)!important;overflow:auto!important;height:auto!important}
  body{margin:0;color:var(--text);font:14px/1.6 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
  #maple-set .wrap{max-width:880px;margin:0 auto;padding:36px 20px 80px}
  #maple-set h1{font-size:22px;margin:0 0 6px}
  #maple-set .sub{color:var(--muted);font-size:13px;margin-bottom:22px;line-height:1.7}
  #maple-set .card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 18px 8px;margin-bottom:18px}
  #maple-set .card-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:12px}
  #maple-set .card-head h2{font-size:15px;margin:0}
  #maple-set table{width:100%;border-collapse:separate;border-spacing:0 8px}
  #maple-set th{font-size:12px;color:var(--muted);font-weight:500;text-align:left;padding:0 10px 2px}
  #maple-set td{background:#fbfcfd;vertical-align:middle;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
  #maple-set td:first-child{border-radius:9px 0 0 9px;border-left:1px solid var(--line)}
  #maple-set td:last-child{border-radius:0 9px 9px 0;border-right:1px solid var(--line)}
  #maple-set td input{width:100%;border:0;background:transparent;padding:10px 12px;font-size:14px;outline:none;font-family:inherit;color:var(--text)}
  #maple-set td input:focus{background:#fff}
  #maple-set .c-from{width:32%}#maple-set .c-to{width:32%}#maple-set .c-note{width:28%}#maple-set .c-del{width:46px;text-align:center}
  #maple-set .del{border:0;background:transparent;cursor:pointer;color:#a0a7b2;font-size:18px;line-height:1;padding:4px 6px;border-radius:6px}
  #maple-set .del:hover{color:var(--red);background:#fdecea}
  #maple-set .tag{display:inline-block;font-size:10.5px;color:#6b7280;background:#eef1f5;border-radius:5px;padding:1px 6px;margin-left:6px;vertical-align:middle}
  #maple-set .toolbar{display:flex;gap:10px;flex-wrap:wrap;padding:8px 0 12px}
  #maple-set button.btn{border:1px solid var(--line);background:#fff;color:#374151;border-radius:9px;padding:9px 14px;font-size:13px;cursor:pointer;font-family:inherit}
  #maple-set button.btn:hover{background:#f3f5f8}
  #maple-set button.primary{background:var(--blue);border-color:var(--blue);color:#fff;font-weight:600}
  #maple-set button.primary:hover{background:#1567d4}
  #maple-set button.danger{color:var(--red)}
  #maple-set button.danger:hover{background:#fdecea}
  #maple-set .switch{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:#374151;cursor:pointer}
  #maple-set .switch input{width:38px;height:22px;appearance:none;background:#d5dae1;border-radius:20px;position:relative;cursor:pointer;transition:.2s;outline:none;margin:0}
  #maple-set .switch input:checked{background:var(--green)}
  #maple-set .switch input::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;background:#fff;border-radius:50%;transition:.2s}
  #maple-set .switch input:checked::after{left:18px}
  #maple-set .tips{font-size:12.5px;color:var(--muted);line-height:1.9}
  #maple-set .tips code{background:#eef1f5;border-radius:5px;padding:1px 5px;font-size:12px;color:#334155}
  #maple-set .st{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:#1f2937;color:#fff;
    padding:9px 18px;border-radius:22px;font-size:13px;opacity:0;transition:.25s;pointer-events:none;z-index:2147483647}
  #maple-set .st.show{opacity:1}
  #maple-set .st.err{background:#b91c1c}
  `;

  function renderSettingsPage() {
    document.body.innerHTML = '';
    document.title = '枫叶后台 · 改数字 设置';
    const st = document.createElement('style');
    st.textContent = SET_CSS;
    document.head.appendChild(st);

    const root = document.createElement('div');
    root.id = 'maple-set';
    root.innerHTML = `
      <div class="wrap">
        <h1>枫叶后台 · 改数字</h1>
        <div class="sub">左列填页面上原本显示的内容（查找内容），右列填想让它显示成什么（修改内容）。保存后，已打开的 maplerelay.com 页面会立即套用，不用刷新。</div>
        <div class="card">
          <div class="card-head">
            <h2>替换规则</h2>
            <label class="switch"><input type="checkbox" id="ms-on"><span>启用替换</span></label>
          </div>
          <table>
            <thead><tr>
              <th class="c-from">查找内容（页面原样显示）</th>
              <th class="c-to">修改内容（替换为）</th>
              <th class="c-note">备注（给自己看）</th>
              <th class="c-del"></th>
            </tr></thead>
            <tbody id="ms-rows"></tbody>
          </table>
          <div class="toolbar">
            <button class="btn" id="ms-add">＋ 添加一行</button>
            <button class="btn primary" id="ms-save">保存</button>
            <button class="btn danger" id="ms-clear">清空全部</button>
            <button class="btn" id="ms-reset">恢复默认</button>
            <button class="btn" id="ms-back">回到后台首页</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h2>怎么填</h2></div>
          <div class="tips">
            • <b>纯数字</b>（<code>83.60</code>、<code>44</code>、<code>44.1</code>）按数字边界匹配：改 <code>44</code> 不动 <code>144</code>、<code>44.1</code>；改 <code>83.60</code> 不动 <code>183.60</code>。<br>
            • <b>带符号 / 单位</b>（<code>-¥4.40</code>、<code>44 GB</code>）按整串文字匹配，写全整串最准；想保留符号就把修改内容写成 <code>-¥0.00</code>。<br>
            • 查找内容要和页面显示的一模一样（含 <code>¥</code>、<code>-</code>、空格）。<br>
            • 只改可见文字，canvas / svg 图表里画的数字改不到。<br>
            • 规则存在本机浏览器 localStorage，不上传任何服务器。
          </div>
        </div>
      </div>
      <div class="st" id="ms-status"></div>`;
    document.body.appendChild(root);

    const rowsEl = root.querySelector('#ms-rows');
    const statusEl = root.querySelector('#ms-status');
    const onEl = root.querySelector('#ms-on');
    const NUM = /^-?\d+(?:\.\d+)?$/;

    let list = rules.map(r => ({ from: r.from, to: r.to == null ? '' : r.to, note: r.note || '' }));
    if (!list.length) list = PRESET.map(p => ({ from: p.from, to: p.to, note: p.note || '' }));
    onEl.checked = enabled !== false;

    function flash(msg, err) {
      statusEl.textContent = msg;
      statusEl.className = 'st show' + (err ? ' err' : '');
      clearTimeout(flash._t);
      flash._t = setTimeout(() => { statusEl.className = 'st'; }, 2200);
    }

    function tagOf(td, input) {
      const old = td.querySelector('.tag');
      if (old) old.remove();
      const v = input.value.trim();
      if (!v) return;
      const t = document.createElement('span');
      t.className = 'tag';
      t.textContent = NUM.test(v) ? '数字边界' : '整串';
      td.appendChild(t);
    }

    function row(item) {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.className = 'c-from';
      const i1 = document.createElement('input');
      i1.type = 'text'; i1.placeholder = '例如 83.60 或 -¥4.40'; i1.value = item.from;
      i1.addEventListener('input', () => { item.from = i1.value; tagOf(td1, i1); });
      td1.appendChild(i1);

      const td2 = document.createElement('td');
      td2.className = 'c-to';
      const i2 = document.createElement('input');
      i2.type = 'text'; i2.placeholder = '例如 138.00'; i2.value = item.to;
      i2.addEventListener('input', () => { item.to = i2.value; });
      td2.appendChild(i2);

      const td3 = document.createElement('td');
      td3.className = 'c-note';
      const i3 = document.createElement('input');
      i3.type = 'text'; i3.placeholder = '备注，可不填'; i3.value = item.note;
      i3.addEventListener('input', () => { item.note = i3.value; });
      td3.appendChild(i3);

      const td4 = document.createElement('td');
      td4.className = 'c-del';
      const del = document.createElement('button');
      del.className = 'del'; del.textContent = '×'; del.title = '删除这一行';
      del.addEventListener('click', () => {
        const i = list.indexOf(item);
        if (i > -1) list.splice(i, 1);
        tr.remove();
      });
      td4.appendChild(del);

      tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3); tr.appendChild(td4);
      rowsEl.appendChild(tr);
      tagOf(td1, i1);
    }

    function render() {
      rowsEl.innerHTML = '';
      list.forEach(row);
    }
    render();

    function persist(msg) {
      const cleaned = list.filter(r => String(r.from || '').trim());
      const bad = list.find(r => String(r.from || '').trim() && !String(r.to || '').length);
      if (bad) { flash('「' + bad.from + '」没有填修改内容', true); return; }
      rules = cleaned.map(r => ({ from: r.from, to: r.to, note: r.note || '' }));
      saveRules();
      enabled = onEl.checked;
      lsSet(ON_KEY, enabled);
      list = rules.map(r => ({ from: r.from, to: r.to == null ? '' : r.to, note: r.note || '' }));
      render();
      flash(msg || ('已保存 ' + rules.length + ' 条，页面已套用'));
    }

    root.querySelector('#ms-add').addEventListener('click', () => {
      const item = { from: '', to: '', note: '' };
      list.push(item);
      row(item);
      rowsEl.querySelector('tr:last-child input').focus();
    });
    root.querySelector('#ms-save').addEventListener('click', () => persist());
    root.querySelector('#ms-clear').addEventListener('click', () => {
      if (!confirm('清空全部规则？')) return;
      rules = []; saveRules();
      list = [{ from: '', to: '', note: '' }];
      render();
      flash('已清空');
    });
    root.querySelector('#ms-reset').addEventListener('click', () => {
      if (!confirm('恢复成脚本里的默认两条？')) return;
      rules = PRESET.map(p => ({ from: p.from, to: p.to, note: p.note || '' }));
      saveRules();
      list = rules.map(r => ({ from: r.from, to: r.to, note: r.note || '' }));
      render();
      flash('已恢复默认');
    });
    root.querySelector('#ms-back').addEventListener('click', () => {
      location.href = location.origin + '/dashboard';
    });
    onEl.addEventListener('change', () => {
      enabled = onEl.checked;
      lsSet(ON_KEY, enabled);
      flash(enabled ? '已启用替换' : '已暂停替换，刷新后台页面恢复原样');
    });
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT' && e.target.type === 'text') {
        e.preventDefault(); persist();
      }
    });
  }


  /* ---------- UI ---------- */
  const CSS = `
  #maple-btn{position:fixed;left:12px;bottom:12px;z-index:2147483647;padding:7px 12px;border-radius:8px;
    font-size:12px;line-height:1.2;background:#1877f2;color:#fff;cursor:pointer;user-select:none;
    box-shadow:0 2px 10px rgba(0,0,0,.25);font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif}
  #maple-panel{position:fixed;right:16px;bottom:16px;width:460px;max-height:76vh;display:none;z-index:2147483647;
    background:#fff;color:#1a1a1a;border-radius:12px;box-shadow:0 8px 40px rgba(0,0,0,.28);
    font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif;font-size:13px;overflow:hidden}
  #maple-panel.show{display:flex;flex-direction:column}
  #maple-panel .hd{padding:11px 14px;border-bottom:1px solid #eee;font-weight:600;font-size:14px;
    display:flex;justify-content:space-between;align-items:center;background:#fafafa}
  #maple-panel .hd .x{cursor:pointer;color:#888;font-size:18px;line-height:1;padding:0 4px}
  #maple-panel .tip{padding:8px 14px;color:#5b6570;font-size:11.5px;line-height:1.6;background:#f6f9ff;border-bottom:1px solid #eee}
  #maple-panel .srch{padding:10px 14px;border-bottom:1px solid #eee;display:flex;gap:6px}
  #maple-panel .srch input{flex:1;padding:7px 9px;border:1px solid #d9d9d9;border-radius:7px;font-size:13px;outline:none}
  #maple-panel .srch input:focus{border-color:#1877f2}
  #maple-panel .body{padding:10px 14px;overflow:auto;flex:1}
  #maple-panel .hint{color:#8a929b;font-size:12px;text-align:center;padding:18px 0}
  #maple-panel .hit{border:1px solid #e8ebef;border-radius:8px;padding:8px 10px;margin-bottom:7px;cursor:pointer;background:#fff}
  #maple-panel .hit:hover{border-color:#1877f2;background:#f5f9ff}
  #maple-panel .hit .txt{font-size:12.5px;line-height:1.5;word-break:break-all;color:#1a1a1a}
  #maple-panel .hit .txt b{background:#fff3bf;color:#c00;font-weight:600}
  #maple-panel .hit .meta{font-size:11px;color:#9099a3;margin-top:3px;display:flex;justify-content:space-between;gap:8px}
  #maple-panel .hit .meta .go{color:#1877f2}
  #maple-panel .presets{padding:9px 14px 11px;border-bottom:1px solid #eee;background:#fffdf6}
  #maple-panel .presets .ttl{font-size:11.5px;color:#9a7b2e;margin-bottom:7px}
  #maple-panel .preset{border:1px solid #f0e6c8;background:#fffef9;border-radius:8px;padding:7px 10px;margin-bottom:6px}
  #maple-panel .preset .line{font-size:13px;font-weight:600;color:#8a5b00;display:flex;justify-content:space-between;align-items:center;gap:8px}
  #maple-panel .preset .line .l{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #maple-panel .preset .line .arw{color:#c0a149;font-weight:400;padding:0 3px}
  #maple-panel .preset .line .btn{font-size:11.5px;font-weight:600;background:#f0b429;color:#5a3b00;border-radius:6px;padding:4px 9px;cursor:pointer;white-space:nowrap}
  #maple-panel .preset .line .btn.done{background:#e7f7ec;color:#15803d}
  #maple-panel .preset .note{font-size:11.5px;color:#8a929b;margin-top:4px;line-height:1.5;display:flex;gap:6px;align-items:center}
  #maple-panel .preset .note .edit{color:#1877f2;cursor:pointer;font-size:11px}
  #maple-panel .preset .note .miss{color:#c2410c}
  #maple-panel .sec{font-size:11.5px;color:#8a929b;margin:12px 0 6px;display:flex;justify-content:space-between;align-items:center}
  #maple-panel .row{display:flex;gap:6px;align-items:center;margin-bottom:6px;font-size:12px}
  #maple-panel .row .frm{flex:1;min-width:0;color:#555;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #maple-panel .row .to{flex:1;min-width:0;color:#1877f2;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #maple-panel .row .tag{font-size:10px;color:#8a929b;background:#f0f2f5;border-radius:4px;padding:1px 5px;white-space:nowrap}
  #maple-panel .row .del{color:#c00;cursor:pointer;font-size:15px;padding:0 3px}
  #maple-panel .ft{padding:10px 14px;border-top:1px solid #eee;display:flex;gap:8px;background:#fafafa}
  #maple-panel button{border:0;border-radius:7px;padding:7px 12px;font-size:12.5px;cursor:pointer;font-family:inherit}
  #maple-panel .primary{background:#1877f2;color:#fff}
  #maple-panel .ghost{background:#eef1f6;color:#333}
  .maple-hl{outline:2px solid #e02424 !important;outline-offset:1px}
  `;

  let lastResults = [];
  let hlEl = null;

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function toast(msg) {
    const t = el('div', null, msg);
    Object.assign(t.style, {
      position: 'fixed', left: '50%', bottom: '80px', transform: 'translateX(-50%)',
      zIndex: '2147483647', padding: '8px 14px', borderRadius: '8px', fontSize: '13px',
      background: 'rgba(0,0,0,.82)', color: '#fff', pointerEvents: 'none',
      fontFamily: 'system-ui,"Microsoft YaHei",sans-serif'
    });
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  /* ---------- 搜索 ---------- */
  function search(key) {
    const q = String(key || '').trim();
    const box = document.getElementById('maple-results');
    if (!box) return;
    box.innerHTML = '';
    lastResults = [];

    if (!q) {
      box.appendChild(el('div', 'hint', '输入要修改的数字，例如 44 / 44.1 / 34.3，点「查找」'));
      return;
    }

    const isNum = NUM_RE.test(q);
    const re = isNum
      ? new RegExp('(?<![\\d.])' + escapeReg(q) + '(?![\\d.])')
      : new RegExp(escapeReg(q));

    const seen = new Set();
    walkTextNodes(document.body).forEach(node => {
      const text = node.nodeValue;
      if (!re.test(text)) return;
      const parent = node.parentElement;
      if (!parent) return;
      const psel = buildSelector(parent);
      const dedupeKey = psel + '||' + text.trim().slice(0, 60);
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      lastResults.push({ node, text, parent, sel: psel });
    });

    if (!lastResults.length) {
      box.appendChild(el('div', 'hint', '页面上没找到「' + q + '」。如果数字带单位连在一起（如 44GB），就输入完整串试试；也可能在 svg/图片里，脚本改不到。'));
      return;
    }

    box.appendChild(el('div', 'sec', '找到 ' + lastResults.length + ' 处（点一条就改这一处）'));

    lastResults.slice(0, 60).forEach((item, i) => {
      const hit = el('div', 'hit');

      const txt = el('div', 'txt');
      const t = item.text;
      const m = t.match(re);
      if (m) {
        const idx = m.index;
        const s = Math.max(0, idx - 16);
        const e = Math.min(t.length, idx + m[0].length + 16);
        txt.appendChild(document.createTextNode((s > 0 ? '…' : '') + t.slice(s, idx)));
        const b = el('b', null, m[0]);
        txt.appendChild(b);
        txt.appendChild(document.createTextNode(t.slice(idx + m[0].length, e) + (e < t.length ? '…' : '')));
      } else {
        txt.textContent = t.slice(0, 60);
      }

      const meta = el('div', 'meta');
      meta.appendChild(el('span', null, '#' + (i + 1) + ' ' + item.parent.tagName.toLowerCase()));
      meta.appendChild(el('span', 'go', '改这条 →'));

      hit.appendChild(txt);
      hit.appendChild(meta);

      hit.addEventListener('mouseenter', () => {
        if (hlEl) hlEl.classList.remove('maple-hl');
        hlEl = item.parent;
        if (hlEl && hlEl.isConnected) {
          hlEl.classList.add('maple-hl');
          try {
            const r = hlEl.getBoundingClientRect();
            if (r.top < 0 || r.bottom > window.innerHeight) hlEl.scrollIntoView({ block: 'center' });
          } catch (e) {}
        }
      });
      hit.addEventListener('mouseleave', () => {
        if (hlEl) hlEl.classList.remove('maple-hl');
        hlEl = null;
      });
      hit.addEventListener('click', () => {
        if (hlEl) { hlEl.classList.remove('maple-hl'); hlEl = null; }
        hit.style.outline = '2px solid #1877f2';
        changeOne(item, q);
      });

      box.appendChild(hit);
    });
  }

  function changeOne(item, key) {
    const cur = item.text;
    const next = prompt('把这一处的「' + key + '」改成：\n\n当前整段文字：' + cur.slice(0, 100), '');
    if (next === null || next.trim() === '') return;

    // 只改这一处：锁定父元素路径，若路径不稳定则退化为全局同值替换
    const rule = {
      from: key,
      to: next.trim(),
      whole: false,
      sel: item.sel || ''
    };
    rules.push(rule);
    saveRules();
    applyRule(rule);

    // 若锁定失败（页面上没出现新值），退回全局替换并提示
    if (!item.sel) {
      toast('该元素路径不稳定，已按全局同值替换');
    } else {
      toast('只改了这一处，已保存');
    }
    renderRules();
    search(key);
  }

  function changeAll(key) {
    const next = prompt('把页面上所有「' + key + '」统一改成：', '');
    if (next === null || next.trim() === '') return;
    const rule = { from: key, to: next.trim(), whole: false, sel: '' };
    rules.push(rule);
    saveRules();
    applyRule(rule);
    toast('全部替换完成，已保存');
    renderRules();
    search(key);
  }

  /* ---------- 常用金额预设 ---------- */
  const presetKey = (p) => p.from + '→' + p.to;

  function pageHasValue(v) {
    const re = NUM_RE.test(v)
      ? new RegExp('(?<![\\d.])' + escapeReg(v) + '(?![\\d.])')
      : new RegExp(escapeReg(v));
    return walkTextNodes(document.body).some(n => re.test(n.nodeValue));
  }

  function applyPreset(p) {
    rules = rules.filter(r => !(r.from === p.from && r.to === p.to && !r.sel));
    const rule = {
      from: p.from,
      to: p.to,
      whole: false,
      sel: '',
      note: presetNotes[presetKey(p)] != null ? presetNotes[presetKey(p)] : (p.note || '')
    };
    rules.push(rule);
    saveRules();
    applyRule(rule);
    renderPresets();
    renderRules();
    toast('已套用 ' + p.from + ' → ' + p.to);
  }

  function renderPresets() {
    const box = document.getElementById('maple-presets');
    if (!box) return;
    box.innerHTML = '';
    if (!PRESET.length) {
      box.appendChild(el('div', 'ttl', '常用金额：脚本里 PRESET 还没填'));
      return;
    }
    box.appendChild(el('div', 'ttl', '常用金额 · 点「套用」直接改到页面上，备注可自己改'));

    PRESET.forEach(p => {
      const key = presetKey(p);
      const note = presetNotes[key] != null ? presetNotes[key] : (p.note || '');
      const applied = rules.some(r => r.from === p.from && r.to === p.to && !r.sel);
      const found = pageHasValue(p.from);

      const card = el('div', 'preset');

      const line = el('div', 'line');
      const left = el('span', 'l');
      left.appendChild(document.createTextNode(p.from));
      left.appendChild(el('span', 'arw', ' → '));
      left.appendChild(document.createTextNode(p.to));
      line.appendChild(left);

      const btn = el('span', 'btn' + (applied ? ' done' : ''), applied ? '已套用' : '套用');
      btn.onclick = () => applyPreset(p);
      line.appendChild(btn);
      card.appendChild(line);

      const noteRow = el('div', 'note');
      noteRow.appendChild(document.createTextNode('备注：' + (note || '未填')));
      if (!found) noteRow.appendChild(el('span', 'miss', '· 当前页没找到该金额'));
      const edit = el('span', 'edit', '改备注');
      edit.onclick = (e) => {
        e.stopPropagation();
        const v = prompt('这条金额的备注（写给自己看，比如"套餐总价"）', note);
        if (v === null) return;
        presetNotes[key] = v;
        lsSet(NOTE_KEY, presetNotes);
        // 已套用的同名规则，备注同步过去
        let touched = false;
        rules.forEach(r => {
          if (r.from === p.from && r.to === p.to) { r.note = v; touched = true; }
        });
        if (touched) saveRules();
        renderPresets();
        renderRules();
      };
      noteRow.appendChild(edit);
      card.appendChild(noteRow);

      box.appendChild(card);
    });
  }

  /* ---------- 规则区 ---------- */
  function renderRules() {
    const box = document.getElementById('maple-rules');
    if (!box) return;
    box.innerHTML = '';
    const head = el('div', 'sec');
    head.appendChild(el('span', null, '已保存规则（' + rules.length + '）'));
    box.appendChild(head);

    if (!rules.length) {
      box.appendChild(el('div', 'hint', '暂无规则'));
      return;
    }

    rules.forEach((r, i) => {
      const row = el('div', 'row');
      row.appendChild(el('span', 'frm', String(r.from)));
      row.appendChild(el('span', null, '→'));
      row.appendChild(el('span', 'to', String(r.to)));
      row.appendChild(el('span', 'tag', r.sel ? '定位' : '全局'));
      if (r.note) row.title = '备注：' + r.note;
      const del = el('span', 'del', '×');
      del.title = '删除这条规则';
      del.onclick = () => {
        rules.splice(i, 1);
        saveRules();
        location.reload();
      };
      row.appendChild(del);
      box.appendChild(row);
    });
  }

  /* ---------- 面板 ---------- */
  function openPanel(show) {
    const p = document.getElementById('maple-panel');
    if (!p) return;
    p.classList.toggle('show', show !== false);
    if (show !== false) { renderPresets(); renderRules(); }
  }

  function initUI() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    const btn = el('div', null, '改数字');
    btn.id = 'maple-btn';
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
    hd.appendChild(el('span', null, '文字替换'));
    const x = el('span', 'x', '×');
    x.onclick = () => openPanel(false);
    hd.appendChild(x);
    panel.appendChild(hd);

    panel.appendChild(el('div', 'tip',
      '第 1 步：输入要改的数字 →「查找」。第 2 步：在结果里点那一条（悬停会在页面高亮）→ 填新值。数字按边界匹配，改 44 不影响 144 / 44.1。'));

    const presetsBox = el('div', 'presets');
    presetsBox.id = 'maple-presets';
    panel.appendChild(presetsBox);

    const srch = el('div', 'srch');
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'maple-input';
    input.placeholder = '要改的数字，如 44 或 44.1';
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(input.value); });
    const findBtn = el('button', 'primary', '查找');
    findBtn.onclick = () => search(input.value);
    srch.appendChild(input);
    srch.appendChild(findBtn);
    panel.appendChild(srch);

    const body = el('div', 'body');
    const results = el('div');
    results.id = 'maple-results';
    results.appendChild(el('div', 'hint', '输入要修改的数字，例如 44 / 44.1 / 34.3，点「查找」'));
    body.appendChild(results);

    const rulesBox = el('div');
    rulesBox.id = 'maple-rules';
    body.appendChild(rulesBox);
    panel.appendChild(body);

    const ft = el('div', 'ft');
    const allBtn = el('button', 'ghost', '全部替换');
    allBtn.onclick = () => {
      const v = (document.getElementById('maple-input') || {}).value || '';
      if (!v.trim()) { toast('先在搜索框输入要改的数字'); return; }
      changeAll(v.trim());
    };
    const clearBtn = el('button', 'ghost', '清空规则');
    clearBtn.onclick = () => {
      if (!rules.length) { toast('没有规则'); return; }
      if (!confirm('清空全部替换规则并还原原文？（页面会刷新）')) return;
      rules = [];
      rules = []; saveRules();
      location.reload();
    };
    const setBtn = el('button', 'ghost', '设置页');
    setBtn.onclick = () => openSettingsPage();
    ft.appendChild(allBtn);
    ft.appendChild(setBtn);
    ft.appendChild(clearBtn);
    panel.appendChild(ft);

    document.body.appendChild(panel);
  }

  /* ---------- 启动 ---------- */
  function boot() {
    // 设置页：直接把站点内容替换成我们的设置界面
    if (isSettingsPage()) {
      renderSettingsPage();
      return;
    }

    processRules();
    initUI();

    // 篡改猴菜单里加两项
    try {
      if (typeof GM_registerMenuCommand === 'function') {
        GM_registerMenuCommand('⚙ 打开设置页（改数字规则）', openSettingsPage);
        GM_registerMenuCommand('🔄 重新套用规则', () => {
          rules = loadRules();
          enabled = lsGet(ON_KEY, true) !== false;
          processRules();
          toast('已重新套用 ' + rules.length + ' 条规则');
        });
      }
    } catch (e) {}

    // 另一个标签页（设置页）保存后，这里即时生效
    window.addEventListener('storage', (e) => {
      if (e.key === STORE_KEY) {
        rules = loadRules();
        processRules();
        toast('规则已更新（' + rules.length + ' 条）');
      } else if (e.key === ON_KEY) {
        enabled = lsGet(ON_KEY, true) !== false;
        if (enabled) { processRules(); toast('替换已启用'); }
        else { toast('替换已暂停，刷新页面恢复原文'); }
      }
    });

    let timer = null;
    new MutationObserver((muts) => {
      // 文本被 Vue 改写过的节点，允许重新套规则
      muts.forEach(m => {
        if (m.type === 'characterData' && m.target && done.has(m.target)) done.delete(m.target);
      });
      if (timer) return;
      timer = setTimeout(() => { timer = null; processRules(); }, 120);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
