// ==UserScript==
// @name         枫叶后台：反调试解除 + 文字替换面板
// @namespace    https://github.com/568275597
// @version      1.3.1
// @description  解除 maplerelay.com 的 disable-devtool 反调试（F12 / 右键可用）；常用金额一键套用（1199.99→99.99，带备注）；也可输数字列出页面所有出现位置逐条改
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

  const STORE_KEY = 'maple_text_rules_v3';
  const NOTE_KEY = 'maple_preset_notes_v1';
  const NUM_RE = /^-?\d+(?:\.\d+)?$/;

  /* ---------- 常用金额预设 ----------
   * 加一条就多一行；from 是页面上显示的金额，to 是要改成，note 是给你自己看的备注
   * 点面板里的卡片即套用，数字按边界匹配，1199.99 不会命中 1199.999 / 11199.99
   */
  const PRESET = [
    { from: '83.60',  to: '138.00', note: '套餐总价改展示价' },
    { from: '-¥4.40', to: '0.00',   note: '优惠金额改零（整串替换，连 -¥ 一起去掉）' },
    // 一行一条，逗号分隔；from 写页面上原样显示的内容
    // { from: '599.99',  to: '59.99', note: '半年付' },
  ];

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

  let presetNotes = gmGet(NOTE_KEY, {});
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
    rules.forEach(r => applyRule(r));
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
    gmSet(STORE_KEY, rules);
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
    gmSet(STORE_KEY, rules);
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
    gmSet(STORE_KEY, rules);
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
        gmSet(NOTE_KEY, presetNotes);
        // 已套用的同名规则，备注同步过去
        let touched = false;
        rules.forEach(r => {
          if (r.from === p.from && r.to === p.to) { r.note = v; touched = true; }
        });
        if (touched) gmSet(STORE_KEY, rules);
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
        gmSet(STORE_KEY, rules);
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
      gmSet(STORE_KEY, []);
      location.reload();
    };
    ft.appendChild(allBtn);
    ft.appendChild(clearBtn);
    panel.appendChild(ft);

    document.body.appendChild(panel);
  }

  /* ---------- 启动 ---------- */
  function boot() {
    processRules();
    initUI();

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
