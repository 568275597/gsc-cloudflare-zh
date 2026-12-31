// ==UserScript==
// @name         网页内容修改
// @namespace    https://github.com/568275597
// @version      1.14.0
// @description  在你自己添加的网站上改文字、数字和图片：设置页表格填规则，保存即时生效；支持区间算式（0.01~0.99 → +1.00）；可把页面图换成别的图（按图片地址替换）；面板里可开「虚拟地址栏」，页面顶部显示一条自己写的网址（只显示用，不是真地址栏）；页面打开即已是改后的内容（不闪原文）。顺带解除部分站点的反调试（F12 可用）。默认只对 maplerelay.com 生效，其它网站请在设置页「适用网站」里自己加
// @author       dayu
// @match        *://*/*
// @run-at       document-start
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_addValueChangeListener
// @noframes
// ==/UserScript==


/* ============================================================
 * 第零部分：配置（所有域名共享，存在篡改猴 GM 存储里）
 *  - 适用网站列表 sites：只有命中列表的网站才改内容、才解反调试
 *  - 规则 rules：查找内容 → 修改内容（全局共用，不分网站）
 * ============================================================ */
var WEBEDIT = (function () {
  'use strict';
  var SITES_KEY = 'webedit_sites_v5';
  var RULES_KEY = 'webedit_rules_v5';
  var NOTE_KEY = 'webedit_notes_v5';
  var ON_KEY = 'webedit_on_v5';
  var IMG_KEY = 'webedit_imgs_v6';
  var BAR_KEY = 'webedit_bar_v6';
  var SVG_KEY = 'webedit_svgs_v6';
  var BADGE_KEY = 'webedit_badge_v7';
  var EL_KEY = 'webedit_els_v7';
  var OLD_KEYS = ['maple_rules_v4', 'maple_text_rules_v3'];
  var DEFAULT_SITES = ['maplerelay.com', '*.maplerelay.com'];
  var DEFAULT_RULES = [
    { from: '83.60',  to: '138.00', note: '套餐总价改展示价' },
    { from: '-¥4.40', to: '0.00',   note: '优惠金额改零（整串替换，连 -¥ 一起去掉）' }
  ];

  function gGet(k, d) {
    try { if (typeof GM_getValue === 'function') return GM_getValue(k, d); } catch (e) {}
    return d;
  }
  function gSet(k, v) {
    try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (e) {}
  }

  function normHost(p) {
    return String(p == null ? '' : p).trim().toLowerCase()
      .replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\.(?=.)/, 'www.');
  }

  function loadSites() {
    var list = gGet(SITES_KEY, null);
    if (list == null) { list = DEFAULT_SITES.slice(); gSet(SITES_KEY, list); }
    if (!Array.isArray(list)) list = DEFAULT_SITES.slice();
    return list.map(normHost).filter(Boolean);
  }
  function saveSites(list) {
    var out = (list || []).map(normHost).filter(Boolean);
    gSet(SITES_KEY, out);
    return out;
  }

  function hostAllowed(host, list) {
    host = String(host || '').toLowerCase();
    var arr = list || loadSites();
    for (var i = 0; i < arr.length; i++) {
      var p = normHost(arr[i]);
      if (!p) continue;
      if (p.slice(0, 2) === '*.') {
        var d = p.slice(2);
        if (host === d || host.slice(-(d.length + 1)) === '.' + d) return true;
      } else if (host === p || host.slice(-(p.length + 1)) === '.' + p) return true;
    }
    return false;
  }

  function loadRules() {
    var list = gGet(RULES_KEY, null);
    if (list == null) {
      list = DEFAULT_RULES.slice();
      gSet(RULES_KEY, list);
    }
    if (!Array.isArray(list)) {
      list = [];
      // 从旧版本迁一次（旧版把规则存在各站点 localStorage 里）
      try {
        for (var i = 0; i < OLD_KEYS.length; i++) {
          var v = JSON.parse(localStorage.getItem(OLD_KEYS[i]) || 'null');
          if (Array.isArray(v) && v.length) { list = v; break; }
        }
      } catch (e) {}
      if (list.length) gSet(RULES_KEY, list);
    }
    return list.filter(function (r) { return r && String(r.from || '').trim(); });
  }
  function saveRules(list) { gSet(RULES_KEY, (list || []).filter(function (r) { return r && String(r.from || '').trim(); })); }

  /* 图片链接替换规则：{from: 原图地址, to: 新图地址, note} */
  function loadImgs() {
    var list = gGet(IMG_KEY, null);
    if (!Array.isArray(list)) list = [];
    return list.filter(function (r) { return r && String(r.from || '').trim() && String(r.to || '').trim(); });
  }
  function saveImgs(list) {
    gSet(IMG_KEY, (list || []).filter(function (r) { return r && String(r.from || '').trim() && String(r.to || '').trim(); }));
  }

  /* 图形（SVG）替换规则：{sel?, from: 原代码片段或整段, to: 新代码, note} */
  function loadSvgs() {
    var list = gGet(SVG_KEY, null);
    if (!Array.isArray(list)) list = [];
    return list.filter(function (r) { return r && String(r.to || '').trim(); });
  }
  function saveSvgs(list) {
    gSet(SVG_KEY, (list || []).filter(function (r) { return r && String(r.to || '').trim(); }));
  }

  /* 加价小字标记：{on: true/false} —— 价格右上角显示 +1 这类小字 */
  function loadBadge() {
    var v = gGet(BADGE_KEY, null);
    if (!v || typeof v !== 'object') v = { on: true };
    return { on: v.on !== false };
  }
  function saveBadge(v) { gSet(BADGE_KEY, { on: !!(v && v.on) }); }

  /* 删元素 / 去跳转规则：{sel, mode: 'hide'|'unlink'|'text', text, note} */
  function loadEls() {
    var list = gGet(EL_KEY, null);
    if (!Array.isArray(list)) list = [];
    return list.filter(function (r) { return r && String(r.sel || '').trim() && r.mode; });
  }
  function saveEls(list) {
    gSet(EL_KEY, (list || []).filter(function (r) { return r && String(r.sel || '').trim() && r.mode; }));
  }

  /* 虚拟地址栏：{on: true/false, text: 'baidu.com'} */
  function loadBar() {
    var v = gGet(BAR_KEY, null);
    if (!v || typeof v !== 'object') v = { on: false, text: 'baidu.com' };
    return { on: !!v.on, text: String(v.text || 'baidu.com') };
  }
  function saveBar(v) { gSet(BAR_KEY, { on: !!v.on, text: String(v.text || 'baidu.com') }); }

  function isOn() { return gGet(ON_KEY, true) !== false; }
  function setOn(v) { gSet(ON_KEY, !!v); }

  function applyHere() { return isOn() && hostAllowed(location.hostname, loadSites()); }

  return {
    SITES_KEY: SITES_KEY, RULES_KEY: RULES_KEY, NOTE_KEY: NOTE_KEY, ON_KEY: ON_KEY,
    IMG_KEY: IMG_KEY, BAR_KEY: BAR_KEY, SVG_KEY: SVG_KEY, BADGE_KEY: BADGE_KEY, EL_KEY: EL_KEY,
    gGet: gGet, gSet: gSet,
    loadSites: loadSites, saveSites: saveSites, hostAllowed: hostAllowed, normHost: normHost,
    DEFAULT_RULES: DEFAULT_RULES, loadRules: loadRules, saveRules: saveRules, isOn: isOn, setOn: setOn, applyHere: applyHere,
    loadImgs: loadImgs, saveImgs: saveImgs, loadBar: loadBar, saveBar: saveBar,
    loadSvgs: loadSvgs, saveSvgs: saveSvgs, loadBadge: loadBadge, saveBadge: saveBadge,
    loadEls: loadEls, saveEls: saveEls
  };
})();

/* ============================================================
 * 第一部分：反调试旁路（必须 document-start）
 * 站点首页 JS: r()({interval:1000,detectors:[1,2,3,4,5,7]}) 即 disable-devtool，
 * 探测到控制台打开后：window.open('','_self') 刷白 → close() → history.back()
 * → 500ms 后跳 theajack.github.io/disable-devtool/404.html
 * ============================================================ */
if (WEBEDIT.applyHere()) (function antiDebug() {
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
  try { window.__weRawClose = window.close; window.close = function () {}; } catch (e) {}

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

  const STORE_KEY = WEBEDIT.RULES_KEY;
  const NOTE_KEY = WEBEDIT.NOTE_KEY;
  const ON_KEY = WEBEDIT.ON_KEY;
  const NUM_RE = /^-?\d+(?:\.\d+)?$/;

  /* ---------- 默认规则（设置页「恢复默认」用；也可以在面板里一键套用） ---------- */
  const PRESET = WEBEDIT.DEFAULT_RULES;

  /* ---------- 存储：篡改猴 GM 存储（所有网站共享） ---------- */
  const lsGet = WEBEDIT.gGet;
  const lsSet = WEBEDIT.gSet;
  const loadRules = WEBEDIT.loadRules;
  const saveRules = (list) => WEBEDIT.saveRules(list || rules);

  let rules = loadRules();
  let enabled = WEBEDIT.isOn();
  let sites = WEBEDIT.loadSites();
  let imgRules = WEBEDIT.loadImgs();
  let svgRules = WEBEDIT.loadSvgs();
  let badgeCfg = WEBEDIT.loadBadge();
  let elRules = WEBEDIT.loadEls();
  let barCfg = WEBEDIT.loadBar();

  const escapeReg = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const SKIP_TAGS = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|CODE|PRE)$/;

  /* ---------- 区间算式规则 ----------
   * 查找内容写区间：0.01~0.99（可带币种符，如 $0.01~$0.99，就只改带 $ 的数字）
   * 修改内容写算式：+1.00 / -0.5 / *2 / /2，也可以写「加1.00」「乘2」
   * 命中区间内的数字按算式重算，小数位数沿用原文字（0.03→1.03、0.1→1.1）
   */
  const RANGE_RE = /^([$¥€£]?)\s*(-?\d+(?:\.\d+)?)\s*(?:~|～|—|至|到|-)\s*([$¥€£]?)\s*(-?\d+(?:\.\d+)?)$/;
  const OP_RE = /^([+\-*×x/])\s*(\d+(?:\.\d+)?)$/;
  const RANGE_TOKEN = /(?<![\d.,])([$¥€£]?)(\d+(?:\.\d+)?)(?![\d]|\.\d)/g;

  function parseRange(from) {
    const s = String(from == null ? '' : from).trim();
    const m = s.match(RANGE_RE);
    if (!m) return null;
    let a = parseFloat(m[2]), b = parseFloat(m[4]);
    if (!isFinite(a) || !isFinite(b)) return null;
    if (a > b) { const t = a; a = b; b = t; }
    return { min: a, max: b, sym: m[1] || m[3] || '' };
  }

  function parseOp(to) {
    let s = String(to == null ? '' : to).trim();
    s = s.replace(/^加\s*/, '+').replace(/^减\s*/, '-').replace(/^乘\s*/, '*').replace(/^除\s*/, '/');
    const m = s.match(OP_RE);
    if (!m) return null;
    const op = (m[1] === '×' || m[1] === 'x') ? '*' : m[1];
    const val = parseFloat(m[2]);
    if (!isFinite(val)) return null;
    if ((op === '*' || op === '/') && val === 0) return null;
    return { op: op, val: val, dec: (m[2].split('.')[1] || '').length };
  }

  function calcRange(val, o) {
    if (o.op === '+') return val + o.val;
    if (o.op === '-') return val - o.val;
    if (o.op === '*') return val * o.val;
    if (o.op === '/') return val / o.val;
    return val;
  }

  function fmtNum(v, dec) {
    const k = Math.pow(10, dec);
    const n = Math.round(v * k) / k;
    return n.toFixed(dec);
  }


  function buildMatcher(rule) {
    const from = String(rule.from == null ? '' : rule.from);
    if (!from.length) return null;
    const rng = parseRange(from);
    if (rng) {
      const op = parseOp(rule.to);
      if (op) return { range: rng, op: op };
      return null;   // 区间没写算式 → 不动任何东西（别把「0.01~0.99」当普通文字去找）
    }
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
        if (p.closest && p.closest('#maple-panel, #maple-btn, #maple-set, #webedit-bar, .maple-add')) return NodeFilter.FILTER_REJECT;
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
    while (cur && cur.nodeType === 1 && cur !== document.body && depth < 10) {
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

  // 更稳的选择器：优先 id / data-* / 唯一 class 组合，退而用结构化路径；不唯一就返回 ''
  const STABLE_ATTRS = ['data-testid', 'data-id', 'data-key', 'data-name', 'name', 'aria-label'];

  function unique(sel) {
    try { return document.querySelectorAll(sel).length === 1; } catch (e) { return false; }
  }

  function robustSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    const tag = el.tagName.toLowerCase();
    if (el.id) { const c = '#' + el.id; if (unique(c)) return c; }
    for (const a of STABLE_ATTRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v) {
        const c = tag + '[' + a + '="' + v.replace(/"/g, '\\"') + '"]';
        if (unique(c)) return c;
      }
    }
    const href = el.getAttribute && el.getAttribute('href');
    if (tag === 'a' && href && href.length < 80) {
      const c = 'a[href="' + href.replace(/"/g, '\\"') + '"]';
      if (unique(c)) return c;
    }
    // 结构化路径：从最近的稳定祖先往下走
    const parts = [];
    let cur = el, guard = 0;
    while (cur && cur.nodeType === 1 && cur !== document.body && guard < 10) {
      let part = cur.tagName.toLowerCase();
      let base = '';
      if (cur.id) base = '#' + cur.id;
      else {
        for (const a of STABLE_ATTRS) {
          const v = cur.getAttribute && cur.getAttribute(a);
          if (v) { base = part + '[' + a + '="' + v.replace(/"/g, '\\"') + '"]'; break; }
        }
      }
      if (base) {
        parts.unshift(base);
        const c = parts.join(' > ');
        if (unique(c)) return c;
        break;
      }
      const parent = cur.parentElement;
      if (parent) {
        const sibs = [...parent.children].filter(c2 => c2.tagName === cur.tagName);
        if (sibs.length > 1) part += ':nth-of-type(' + (sibs.indexOf(cur) + 1) + ')';
      }
      parts.unshift(part);
      cur = parent;
      guard++;
    }
    const selPath = parts.join(' > ');
    if (selPath && unique(selPath)) return selPath;
    const bs = buildSelector(el);
    if (bs && unique(bs)) return bs;
    return bs;   // 仍不唯一也返回，配合文本兜底
  }

  // 已处理节点登记（按规则序号），防止 44→144 之类自匹配死循环
  let done = new WeakMap();
  // 本脚本自己写进去的值：观察器收到这类变化时不再把节点当成"站点改过"重跑（否则区间加法会越加越大）
  const lastWrite = new WeakMap();
  // 区间算式规则写过什么，防止同一条规则重复累加
  let rangeWritten = new WeakMap();

  /* ---------- 价格右上角的加价小字（红色 sup，例如 +1） ---------- */
  const BADGE_CLASS = 'maple-add';

  function fmtDelta(delta) {
    const abs = Math.abs(delta);
    let t = String(Math.round(abs * 100) / 100);
    if (t.indexOf('.') > -1) t = t.replace(/0+$/, '').replace(/\.$/, '');
    return (delta < 0 ? '-' : '+') + t;
  }

  function resetCaches() {
    done = new WeakMap();
    rangeWritten = new WeakMap();
  }

  function clearBadges() {
    try { document.querySelectorAll('.' + BADGE_CLASS).forEach(b => b.remove()); } catch (e) {}
  }

  function addBadge(node, delta) {
    if (!badgeCfg.on || !node || !node.parentElement || !isFinite(delta) || Math.abs(delta) < 1e-9) return;
    const parent = node.parentElement;
    let sup = null;
    try { sup = parent.querySelector(':scope > .' + BADGE_CLASS); } catch (e) { sup = null; }
    const txt = fmtDelta(delta);
    if (sup) { if (sup.textContent !== txt) sup.textContent = txt; return; }
    sup = document.createElement('sup');
    sup.className = BADGE_CLASS;
    sup.textContent = txt;
    parent.insertBefore(sup, node.nextSibling);
  }

  // 只有一个数字的短文本（可带 $ ¥ - 等符号），才算得出加了多少
  function isSingleNum(t) {
    const v = String(t == null ? '' : t).trim();
    if (!v || v.length > 24) return false;
    const hits = v.match(/\d+(?:\.\d+)?/g) || [];
    return hits.length === 1;
  }

  // 整串替换时也想知道加了多少：两边都能当数字读才算
  function textDelta(oldText, newText) {
    const a = parseFloat(String(oldText).replace(/[^\d.-]/g, ''));
    const b = parseFloat(String(newText).replace(/[^\d.-]/g, ''));
    if (!isFinite(a) || !isFinite(b)) return null;
    return b - a;
  }

  function applyRangeRule(rule, m) {
    const r = m.range, o = m.op;
    let roots = [];
    if (rule.sel) {
      try { roots = [...document.querySelectorAll(rule.sel)]; } catch (e) { roots = []; }
    }
    if (!roots.length) roots = [document.body];

    roots.forEach(root => {
      walkTextNodes(root).forEach(node => {
        if (rangeWritten.get(node) === node.nodeValue) return;   // 已经是这条规则写出来的结果
        const cur = node.nodeValue;
        let hit = false;
        let delta = null;
        const v = cur.replace(RANGE_TOKEN, (all, sym, num) => {
          if (r.sym && sym !== r.sym) return all;                 // 指定了币种符就只改带该符号的数字
          const x = parseFloat(num.replace(/,/g, ''));
          if (!isFinite(x) || x < r.min || x > r.max) return all;
          const dec = Math.min(4, (num.split('.')[1] || '').length || o.dec);
          const out = fmtNum(calcRange(x, o), dec);
          if (!isFinite(parseFloat(out)) || out === num) return all;
          hit = true;
          if (delta === null) delta = parseFloat(out) - x;
          return sym + out;
        });
        if (hit && v !== cur) {
          node.nodeValue = v;
          rangeWritten.set(node, v);
          lastWrite.set(node, v);
          if (delta !== null && rule.badge !== false) addBadge(node, delta);
        }
      });
    });
  }

  /* 文字被拆成多个 text 节点时（「发现」+「价格」），按整段一起换 */
  function replaceAcrossText(rootEl, key, to) {
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || SKIP_TAGS.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        if (p.closest && p.closest('#maple-panel, #maple-btn, #maple-set, #webedit-bar, .maple-add')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    let full = '';
    let n = walker.nextNode();
    while (n) { nodes.push({ node: n, start: full.length }); full += n.nodeValue; n = walker.nextNode(); }
    const isNum = NUM_RE.test(key);
    let idx = -1;
    if (isNum) {
      const re = new RegExp('(?<![\\d.])' + escapeReg(key) + '(?![\\d.])');
      const m = full.match(re);
      if (m) idx = m.index;
    } else {
      idx = full.indexOf(key);
    }
    if (idx < 0) return false;
    const out = full.slice(0, idx) + to + full.slice(idx + key.length);
    // 把结果整体塞进第一个节点，其余清空（这段文字本来就是一个整体）
    nodes.forEach((it, i) => { it.node.nodeValue = i === 0 ? out : ''; });
    return true;
  }

  function applyRule(rule) {
    const m = buildMatcher(rule);
    if (!m) return;
    if (m.range) { applyRangeRule(rule, m); return; }
    if (rule.across && rule.sel) {
      let els = [];
      try { els = [...document.querySelectorAll(rule.sel)]; } catch (e) { els = []; }
      els.forEach(x => replaceAcrossText(x, m.text || rule.from, rule.to));
      return;
    }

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
        if (v !== cur) {
          node.nodeValue = v;
          lastWrite.set(node, v);
          if (rule.badge !== false && isSingleNum(cur) && isSingleNum(v)) {
            const dl = textDelta(cur, v);
            if (dl !== null) addBadge(node, dl);
          }
        }
        set.add(rule);
      });
    });
  }

  /* ---------- 图片链接替换 ---------- */
  const IMG_ATTRS = ['src', 'data-src', 'data-original', 'data-lazy-src', 'data-srcset', 'srcset'];

  function absUrl(u) {
    try { return new URL(u, location.href).href; } catch (e) { return u; }
  }

  // 背景图（不是 <img> 的元素）：规则里带 sel 时，按元素路径把 background-image 换掉
  function applyBgRule(rule, el) {
    let bg = '';
    try { bg = getComputedStyle(el).backgroundImage || ''; } catch (e) { return; }
    if (!bg || bg === 'none') return;
    const m = bg.match(/url\((['"]?)([^'")]+)\1\)/);
    if (!m || !m[2]) return;
    if (!(m[2] === rule.from || absUrl(m[2]) === absUrl(rule.from))) return;
    el.style.backgroundImage = 'url("' + rule.to + '")';
  }

  function applyImgRules() {
    if (!imgRules.length) return;
    const imgs = document.querySelectorAll('img');
    if (!imgs.length && !imgRules.some(r => r.sel)) return;
    imgs.forEach(img => {
      if (img.closest && img.closest('#maple-btn, #maple-panel, #maple-set')) return;   // 不动脚本自己的图标
      IMG_ATTRS.forEach(attr => {
        const v = img.getAttribute(attr);
        if (!v) return;
        let out = v;
        imgRules.forEach(rule => {
          const from = String(rule.from).trim();
          const to = String(rule.to).trim();
          if (!from || !to) return;
          if (attr.indexOf('srcset') !== -1) {
            out = out.split(',').map(part => {
              const t = part.trim();
              if (!t) return part;
              const bits = t.split(/\s+/);
              const u = bits[0];
              if (u === from || absUrl(u) === absUrl(from)) {
                bits[0] = to;
                return bits.join(' ');
              }
              return part;
            }).join(',');
          } else if (out === from || absUrl(out) === absUrl(from)) {
            out = to;
          }
        });
        if (out !== v) {
          img.setAttribute(attr, out);
          // 换主图后把响应式/懒加载的旧地址清掉，否则浏览器可能还停在旧图
          if (attr === 'src') {
            img.removeAttribute('srcset');
            img.removeAttribute('data-srcset');
          }
        }
      });
    });

    imgRules.forEach(rule => {
      if (!rule.sel) return;
      let els = [];
      try { els = [...document.querySelectorAll(rule.sel)]; } catch (e) { return; }
      els.forEach(el => applyBgRule(rule, el));
    });
  }

  /* ---------- 图形（SVG 轮廓）替换 ----------
     path 的 d / polygon 的 points 里那一长串是【坐标】，不是文字，所以「改数字」抓不到。
     规则两种写法：
       ① 带 sel：只改这一个图形，from 留空 = 整段换成 to；from 有值 = 在这个图形里把 from 换成 to
       ② 不带 sel：全站范围，把 from 这一小段坐标换成 to
  ------------------------------------------------------------ */
  const VEC_ATTRS = ['d', 'points'];

  function applySvgRules() {
    if (!svgRules.length) return;
    svgRules.forEach(rule => {
      const to = String(rule.to == null ? '' : rule.to);
      const from = String(rule.from == null ? '' : rule.from);
      if (!to) return;

      if (rule.sel) {
        let els = [];
        try { els = [...document.querySelectorAll(rule.sel)]; } catch (e) { return; }
        els.forEach(elm => {
          if (!elm || elm.nodeType !== 1) return;
          if (!elm.hasAttribute('d') && !elm.hasAttribute('points') && elm.querySelector) {
            const inner = elm.querySelector('path[d], polygon[points], polyline[points], [d], [points]');
            if (inner) elm = inner;      // 规则指向整个 <svg> 时，改它里面第一个带坐标的图形
          }
          const attrName = elm.hasAttribute('points') ? 'points' : 'd';
          const cur = elm.getAttribute(attrName);
          if (cur == null) {
            if (!from) elm.setAttribute('d', to);
            return;
          }
          if (!from) { if (cur !== to) elm.setAttribute(attrName, to); return; }
          if (cur.indexOf(from) === -1) return;
          const next = cur.split(from).join(to);
          if (next !== cur) elm.setAttribute(attrName, next);
        });
        return;
      }

      if (!from) return;   // 没指定图形、也没给原片段，无从下手
      let nodes = [];
      try { nodes = [...document.querySelectorAll('svg [d], svg [points], svg path')]; } catch (e) { return; }
      nodes.forEach(elm => {
        if (elm.closest && elm.closest('#maple-btn, #maple-panel, #maple-set')) return;
        VEC_ATTRS.forEach(a => {
          const v = elm.getAttribute(a);
          if (!v || v.indexOf(from) === -1) return;
          const next = v.split(from).join(to);
          if (next !== v) elm.setAttribute(a, next);
        });
      });
    });
  }

  /* ---------- 删元素 / 去掉跳转 ----------
     规则：{sel, mode:'hide'|'unlink'|'text', text, note}
       hide   → 这个元素整块不显示
       unlink → 外观不动，点了不跳走（链接去掉 href + 点击拦截）
       text   → 直接把这块文字改成指定内容
  ------------------------------------------------------------ */
  function clearElMarks() {
    try {
      document.querySelectorAll('[data-we-hidden]').forEach(n => {
        n.style.removeProperty('display');
        n.removeAttribute('data-we-hidden');
      });
    } catch (e) {}
  }

  function applyElementRules() {
    if (!elRules.length) return;
    clearElMarks();
    elRules.forEach(rule => {
      let nodes = [];
      try { nodes = [...document.querySelectorAll(rule.sel)]; } catch (e) { nodes = []; }
      if (!nodes.length && rule.label) {
        // 站点重渲染后路径失效：退回「按原文字找」，只认文字完全一致的
        const want = String(rule.label).replace(/\s+/g, ' ').trim();
        const tag = (rule.tag || '*').toLowerCase();
        let cands = [];
        try { cands = [...document.querySelectorAll(tag)]; } catch (e) { cands = []; }
        nodes = cands.filter(n => {
          if (!n || n.nodeType !== 1) return false;
          const t = (n.textContent || '').replace(/\s+/g, ' ').trim();
          return t === want;
        }).slice(0, 3);
      }
      nodes.forEach(n => {
        if (!n || n.nodeType !== 1) return;
        if (n.closest && n.closest('#maple-btn, #maple-panel, #maple-set, #webedit-bar, #webedit-pick-tip')) return;

        if (rule.mode === 'hide') {
          n.setAttribute('data-we-hidden', '1');
          n.style.setProperty('display', 'none', 'important');
          return;
        }
        if (rule.mode === 'unlink') {
          if (n.tagName === 'A') {
            if (n.hasAttribute('href')) n.removeAttribute('href');
            n.removeAttribute('target');
          }
          if (n.getAttribute('data-we-unlink') !== '1') {
            n.setAttribute('data-we-unlink', '1');
            n.style.cursor = 'default';
            n.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); }, true);
          }
          return;
        }
        if (rule.mode === 'text' && rule.text != null) {
          const want = String(rule.text);
          if (n.textContent !== want) n.textContent = want;
        }
      });
    });
  }

  /* ---------- 虚拟地址栏（页面里画一条假地址栏，只用于显示/截图，不是真地址栏） ---------- */
  const BAR_ID = 'webedit-bar';

  function withScheme(t) {
    const s = String(t || '').trim();
    if (!s) return '';
    return /^[a-z]+:\/\//i.test(s) ? s : 'https://' + s.replace(/^\/+/, '');
  }

  function renderFakeBar() {
    if (enabled === false || !barCfg.on || !String(barCfg.text || '').trim()) {
      const old = document.getElementById(BAR_ID);
      if (old) old.remove();
      return;
    }
    if (!document.body) return;
    let bar = document.getElementById(BAR_ID);
    if (!bar) {
      bar = document.createElement('div');
      bar.id = BAR_ID;
      bar.innerHTML = '<div class="wb-pill"><span class="wb-lock">🔒</span><span class="wb-url"></span></div>';
      document.body.appendChild(bar);
    }
    const want = withScheme(barCfg.text);
    const urlEl = bar.querySelector('.wb-url');
    if (urlEl && urlEl.textContent !== want) urlEl.textContent = want;
  }

  function processRules() {
    if (enabled === false) return;
    applyElementRules();
    rules.forEach(r => applyRule(r));
    applyImgRules();
    applySvgRules();
    renderFakeBar();
  }

  /* ---------- 设置页：单独一个标签页（原页面不动），设置页里有「返回」 ---------- */
  const SETTINGS_HASH = '#webedit-settings';

  function isSettingsUrl() {
    try { return location.hash === SETTINGS_HASH; } catch (e) { return false; }
  }

  function settingsUrl() {
    return location.origin + location.pathname + location.search + SETTINGS_HASH;
  }

  function closeSettings() {
    const el = document.getElementById('maple-set');
    if (el) {
      try { document.body.style.overflow = el.__prevOverflow || ''; } catch (e) {}
      el.remove();
    }
    try { document.body.style.overflow = ''; } catch (e) {}
  }

  // 设置页里的「返回原来的页面」：本页是脚本新开的标签，直接关掉；关不掉就跳回不带参数的地址
  function backFromSettings() {
    const el = document.getElementById('maple-set');
    if (el && el.dataset.mode !== 'tab') { closeSettings(); return; }
    if (el && el.dataset.mode === 'tab') {
      try { (window.__weRawClose || window.close).call(window); } catch (e) {}
      setTimeout(() => {
        if (!document.hidden && document.getElementById('maple-set')) {
          location.replace(location.origin + location.pathname + location.search);
        }
      }, 120);
      return;
    }
    closeSettings();
  }

  // 默认在本页铺全屏浮层：不触发站点路由、不怕弹窗拦截，原页面内容不销毁，关掉就回来
  function openSettingsPage() {
    if (isSettingsUrl()) { backFromSettings(); return; }
    if (document.getElementById('maple-set')) { closeSettings(); return; }
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', () => renderSettingsPage('overlay'), { once: true });
      return;
    }
    renderSettingsPage('overlay');
  }

  // 想在新标签里改（原页面完全不动）才用这个
  function openSettingsTab() {
    let win = null;
    try { win = window.open(settingsUrl(), '_blank'); } catch (e) {}
    if (!win) { toast('新标签被浏览器拦了，就用当前这个设置界面'); return; }
    closeSettings();
  }

  const SET_CSS = `
  #maple-set{--bg:#f6f7f9;--line:#e6e8eb;--text:#1c1f23;--muted:#6b7280;--blue:#1877f2;--red:#d93025;--green:#15803d;
    position:fixed;inset:0;z-index:2147483647;overflow:auto;background:var(--bg);color:var(--text);
    font:14px/1.6 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
  #maple-set.tab{position:static;min-height:100vh;z-index:auto}
  #maple-set .topbar{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid var(--line);
    display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 20px;font-size:13px}
  #maple-set .topbar .r{display:flex;gap:8px}
  #maple-set .topbar b{color:var(--text)}
  #maple-set *{box-sizing:border-box}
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
  #maple-set .c-from{width:30%}#maple-set .c-to{width:28%}#maple-set .c-note{width:24%}#maple-set .c-badge{width:12%;text-align:center}
  #maple-set .c-site{width:100%}#maple-set .c-del{width:46px;text-align:center}
  #maple-set .c-badge input{width:auto;accent-color:#e02424;transform:scale(1.15);cursor:pointer}
  #maple-set .c-badge .tag{margin:0 0 0 6px}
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

  function renderSettingsPage(mode) {
    mode = mode || 'tab';
    if (document.getElementById('maple-set')) return;
    if (!document.getElementById('maple-set-css')) {
      const st = document.createElement('style');
      st.id = 'maple-set-css';
      st.textContent = SET_CSS;
      document.head.appendChild(st);
    }

    const root = document.createElement('div');
    root.id = 'maple-set';
    root.dataset.mode = mode;
    if (mode === 'tab') root.className = 'tab';
    if (mode !== 'tab') { try { root.__prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; } catch (e) {} }
    root.innerHTML = `
      <div class="topbar">
        <div>改完点右边「返回」，这个设置界面会关掉，原页面还在</div>
        <div class="r"><button class="btn" id="ms-newtab">↗ 在新标签打开</button><button class="btn" id="ms-back2">← 返回原来的页面</button></div>
      </div>
      <div class="wrap">
        <h1>网页内容修改 · 设置</h1>
        <div class="sub">左列填页面上原本显示的内容（查找内容），右列填想让它显示成什么（修改内容）。保存后，所有命中的已打开页面会立即套用，不用刷新。</div>
        <div class="card">
          <div class="card-head">
            <h2>替换规则 <span class="tips">（所有适用网站共用一套）</span></h2>
            <label class="switch"><input type="checkbox" id="ms-on"><span>启用替换</span></label>
          </div>
          <table>
            <thead><tr>
              <th class="c-from">查找内容（页面原样显示）</th>
              <th class="c-to">修改内容（替换为）</th>
              <th class="c-note">备注（给自己看）</th>
              <th class="c-badge">红色小字（+多少）</th>
              <th class="c-del"></th>
            </tr></thead>
            <tbody id="ms-rows"></tbody>
          </table>
          <div class="toolbar">
            <button class="btn" id="ms-add">＋ 添加一行</button>
            <button class="btn primary" id="ms-save">保存</button>
            <button class="btn danger" id="ms-clear">清空全部</button>
            <button class="btn" id="ms-reset">恢复默认</button>
            <button class="btn" id="ms-close">← 返回原来的页面</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head">
            <h2>图片替换（按图片地址换成另一张）</h2>
            <span class="tips">页面上点选更快：面板里点「选图」</span>
          </div>
          <table>
            <thead><tr>
              <th class="c-from">原图地址（页面上那张）</th>
              <th class="c-to">换成（新图地址）</th>
              <th class="c-note">备注（给自己看）</th>
              <th class="c-del"></th>
            </tr></thead>
            <tbody id="ms-imgs"></tbody>
          </table>
          <div class="toolbar">
            <button class="btn" id="ms-addimg">＋ 添加一行</button>
            <button class="btn primary" id="ms-saveimg">保存图片规则</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head">
            <h2>图形替换（SVG 轮廓代码 d / points）</h2>
            <span class="tips">页面上点选更快：面板「改图形」→ ① 点选图形</span>
          </div>
          <table>
            <thead><tr>
              <th class="c-from">原代码（整段 d，或要换的一小段坐标）</th>
              <th class="c-to">新代码</th>
              <th class="c-note">限定图形（可空；空 = 全站按片段替换）</th>
              <th class="c-del"></th>
            </tr></thead>
            <tbody id="ms-svgs"></tbody>
          </table>
          <div class="toolbar">
            <button class="btn" id="ms-addsvg">＋ 添加一行</button>
            <button class="btn primary" id="ms-savesvg">保存图形规则</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head">
            <h2>删元素 / 去掉跳转</h2>
            <span class="tips">面板「删元素/链接」页签点选更快</span>
          </div>
          <table>
            <thead><tr>
              <th class="c-from">元素路径（自动生成）</th>
              <th class="c-to">动作</th>
              <th class="c-note">文字（只有「改文字」需要填）</th>
              <th class="c-del"></th>
            </tr></thead>
            <tbody id="ms-els"></tbody>
          </table>
          <div class="toolbar">
            <button class="btn" id="ms-addel">＋ 添加一行</button>
            <button class="btn primary" id="ms-saveel">保存元素规则</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head">
            <h2>适用网站（只在这些网站改内容）</h2>
            <button class="btn" id="ms-addsite">＋ 加入当前网站</button>
          </div>
          <table>
            <thead><tr>
              <th class="c-site">域名，一行一个（<code>*.abc.com</code> 表示所有子域名）</th>
              <th class="c-del"></th>
            </tr></thead>
            <tbody id="ms-sites"></tbody>
          </table>
          <div class="toolbar">
            <button class="btn primary" id="ms-savesite">保存网站列表</button>
            <span class="tips" style="padding:8px 0">当前网站：<code id="ms-host"></code></span>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h2>怎么填</h2></div>
          <div class="tips">
            • <b>纯数字</b>（<code>83.60</code>、<code>44</code>、<code>44.1</code>）按数字边界匹配：改 <code>44</code> 不动 <code>144</code>、<code>44.1</code>；改 <code>83.60</code> 不动 <code>183.60</code>。<br>
            • <b>区间算式</b>：查找填 <code>0.01~0.99</code>、修改填 <code>+1.00</code>，页面上这个区间里的每个数字都自动重算（<code>0.03→1.03</code>、<code>0.1→1.1</code>）。想只改带币种符的，写成 <code>$0.01~$0.99</code>。算式支持 <code>+</code> <code>-</code> <code>*</code> <code>/</code>，也可以写 <code>加1.00</code>、<code>乘2</code>。<br>
            • <b>带符号 / 单位</b>（<code>-¥4.40</code>、<code>44 GB</code>）按整串文字匹配，写全整串最准；想保留符号就把修改内容写成 <code>-¥0.00</code>。<br>
            • 查找内容要和页面显示的一模一样（含 <code>¥</code>、<code>-</code>、空格）。<br>
            • 「红色小字」列：勾上这条，改完的价格右上角会显示加了多少钱（<code>$0.03→$1.03</code> 显示 <code>+1</code>，<code>83.60→138.00</code> 显示 <code>+54.4</code>）；不勾就只改数字、不加标记。<br>
            • 想整块删掉（导航、按钮、价格下方的说明）/ 只让链接点了不跳，用面板「删元素/链接」页签点选，或下面那张「删元素 / 去掉跳转」表。<br>
            • 只改可见文字；canvas 里画的数字改不到；svg 图形（logo/图标）不是文字，用下面「图形替换」那张表改。<br>
            • 规则和网站列表都存在本机篡改猴里，所有网站共用，不上传任何服务器。<br>• 改完刷新页面生效；「启用替换」关掉后刷新页面即恢复原文。
          </div>
        </div>
      </div>
      <div class="st" id="ms-status"></div>`;
    document.body.appendChild(root);

    const rowsEl = root.querySelector('#ms-rows');
    const statusEl = root.querySelector('#ms-status');
    const onEl = root.querySelector('#ms-on');
    const NUM = /^-?\d+(?:\.\d+)?$/;

    let list = rules.map(r => ({ from: r.from, to: r.to == null ? '' : r.to, note: r.note || '', badge: r.badge !== false }));
    if (!list.length) list = PRESET.map(p => ({ from: p.from, to: p.to, note: p.note || '', badge: true }));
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
      t.textContent = parseRange(v) ? '区间算式' : (NUM.test(v) ? '数字边界' : '整串');
      td.appendChild(t);
    }

    function row(item) {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.className = 'c-from';
      const i1 = document.createElement('input');
      i1.type = 'text'; i1.placeholder = '例如 83.60 / -¥4.40 / 0.01~0.99'; i1.value = item.from;
      i1.addEventListener('input', () => { item.from = i1.value; tagOf(td1, i1); });
      td1.appendChild(i1);

      const td2 = document.createElement('td');
      td2.className = 'c-to';
      const i2 = document.createElement('input');
      i2.type = 'text'; i2.placeholder = '例如 138.00，区间写 +1.00'; i2.value = item.to;
      i2.addEventListener('input', () => { item.to = i2.value; });
      td2.appendChild(i2);

      const td3 = document.createElement('td');
      td3.className = 'c-note';
      const i3 = document.createElement('input');
      i3.type = 'text'; i3.placeholder = '备注，可不填'; i3.value = item.note;
      i3.addEventListener('input', () => { item.note = i3.value; });
      td3.appendChild(i3);

      // 这一条要不要在价格右上角显示「+1」这种红色小字
      const tdB = document.createElement('td');
      tdB.className = 'c-badge';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = item.badge !== false;
      cb.title = '勾上：这条规则改完的价格右上角显示加了多少钱';
      cb.addEventListener('change', () => { item.badge = cb.checked; });
      tdB.appendChild(cb);
      tr.appendChild(tdB);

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
      const badRange = list.find(r => String(r.from || '').trim() && parseRange(r.from) && !parseOp(r.to));
      if (badRange) { flash('「' + badRange.from + '」是区间，修改内容要写算式：+1.00 / -0.5 / *2 / /2', true); return; }
      rules = cleaned.map(r => ({ from: r.from, to: r.to, note: r.note || '', badge: r.badge !== false }));
      saveRules();
      enabled = onEl.checked;
      lsSet(ON_KEY, enabled);
      list = rules.map(r => ({ from: r.from, to: r.to == null ? '' : r.to, note: r.note || '', badge: r.badge !== false }));
      render();
      flash(msg || ('已保存 ' + rules.length + ' 条，页面已套用'));
    }

    /* ---- 图片替换规则 ---- */
    const imgRowsEl = root.querySelector('#ms-imgs');
    let imgList = WEBEDIT.loadImgs().map(r => ({ from: r.from, to: r.to, note: r.note || '' }));

    function imgRow(item) {
      const tr = document.createElement('tr');
      const mk = (cls, ph, val, onInput) => {
        const td = document.createElement('td');
        td.className = cls;
        const inp = document.createElement('input');
        inp.type = 'text'; inp.placeholder = ph; inp.value = val || '';
        inp.addEventListener('input', () => onInput(inp.value));
        td.appendChild(inp);
        return td;
      };
      tr.appendChild(mk('c-from', '例如 https://a.com/a.png', item.from, v => { item.from = v; }));
      tr.appendChild(mk('c-to', '例如 https://a.com/b.png 或 ./b.png', item.to, v => { item.to = v; }));
      tr.appendChild(mk('c-note', '备注，可不填', item.note, v => { item.note = v; }));
      const td4 = document.createElement('td');
      td4.className = 'c-del';
      const del = document.createElement('button');
      del.className = 'del'; del.textContent = '×'; del.title = '删除这一行';
      del.addEventListener('click', () => {
        const i = imgList.indexOf(item);
        if (i > -1) imgList.splice(i, 1);
        tr.remove();
      });
      td4.appendChild(del);
      tr.appendChild(td4);
      imgRowsEl.appendChild(tr);
    }

    function renderImgs() {
      imgRowsEl.innerHTML = '';
      imgList.forEach(imgRow);
    }
    renderImgs();

    root.querySelector('#ms-add').addEventListener('click', () => {
      const item = { from: '', to: '', note: '' };
      list.push(item);
      row(item);
      rowsEl.querySelector('tr:last-child input').focus();
    });
    root.querySelector('#ms-addimg').addEventListener('click', () => {
      const item = { from: '', to: '', note: '' };
      imgList.push(item);
      imgRow(item);
      imgRowsEl.querySelector('tr:last-child input').focus();
    });
    root.querySelector('#ms-saveimg').addEventListener('click', () => {
      // 按行回写到 imgList 上（保留背景图规则里的 sel 字段，别被清掉）
      const trs = [...imgRowsEl.querySelectorAll('tr')];
      trs.forEach((tr, i) => {
        const ins = tr.querySelectorAll('input');
        if (!imgList[i]) imgList[i] = { from: '', to: '', note: '' };
        imgList[i].from = ins[0].value.trim();
        imgList[i].to = ins[1].value.trim();
        imgList[i].note = (ins[2] || {}).value || '';
      });
      const rows = imgList;
      const bad = rows.find(r => (r.from && !r.to) || (!r.from && r.to));
      if (bad) { flash('图片规则要成对填：原图地址和新图地址都要填', true); return; }
      imgList = rows.filter(r => r.from && r.to);
      WEBEDIT.saveImgs(imgList);
      imgRules = WEBEDIT.loadImgs();
      applyImgRules();
      renderImgs();
      flash('图片规则已保存（' + imgList.length + ' 条）');
    });
    /* ---- 图形（SVG）规则 ---- */
    const svgRowsEl = root.querySelector('#ms-svgs');
    let svgList = WEBEDIT.loadSvgs().map(r => ({ from: r.from || '', to: r.to || '', note: r.note || '', sel: r.sel || '' }));

    function svgRow(item) {
      const tr = document.createElement('tr');
      const mk = (cls, ph, val, onInput) => {
        const td = document.createElement('td');
        td.className = cls;
        const inp = document.createElement('input');
        inp.type = 'text'; inp.placeholder = ph; inp.value = val || '';
        inp.addEventListener('input', () => onInput(inp.value));
        td.appendChild(inp);
        return td;
      };
      tr.appendChild(mk('c-from', '整段 M92.38 ... 或一小段 H192.691V47', item.from, v => { item.from = v; }));
      tr.appendChild(mk('c-to', '替换成的新代码', item.to, v => { item.to = v; }));
      tr.appendChild(mk('c-note', '元素路径，可空', item.sel, v => { item.sel = v; }));
      const td4 = document.createElement('td');
      td4.className = 'c-del';
      const del = document.createElement('button');
      del.className = 'del'; del.textContent = '×'; del.title = '删除这一行';
      del.addEventListener('click', () => {
        const i = svgList.indexOf(item);
        if (i > -1) svgList.splice(i, 1);
        tr.remove();
      });
      td4.appendChild(del);
      tr.appendChild(td4);
      svgRowsEl.appendChild(tr);
    }
    function renderSvgs() { svgRowsEl.innerHTML = ''; svgList.forEach(svgRow); }
    renderSvgs();

    root.querySelector('#ms-addsvg').addEventListener('click', () => {
      const item = { from: '', to: '', note: '', sel: '' };
      svgList.push(item);
      svgRow(item);
      svgRowsEl.querySelector('tr:last-child input').focus();
    });
    root.querySelector('#ms-savesvg').addEventListener('click', () => {
      const trs = [...svgRowsEl.querySelectorAll('tr')];
      trs.forEach((tr, i) => {
        const ins = tr.querySelectorAll('input');
        if (!svgList[i]) svgList[i] = { from: '', to: '', note: '', sel: '' };
        svgList[i].from = ins[0].value.trim();
        svgList[i].to = ins[1].value.trim();
        svgList[i].sel = (ins[2] || {}).value ? ins[2].value.trim() : '';
      });
      const bad = svgList.find(r => !r.to || (!r.sel && !r.from));
      if (bad) { flash('每条都要有「新代码」；没有限定图形时还要填「原代码」', true); return; }
      svgList = svgList.filter(r => r.to);
      WEBEDIT.saveSvgs(svgList);
      svgRules = WEBEDIT.loadSvgs();
      applySvgRules();
      renderSvgs();
      flash('图形规则已保存（' + svgList.length + ' 条）');
    });

    /* ---- 删元素 / 去跳转规则 ---- */
    const elRowsEl = root.querySelector('#ms-els');
    let elList = WEBEDIT.loadEls().map(r => ({ sel: r.sel, mode: r.mode, text: r.text || '' }));

    function elRow(item) {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.className = 'c-from';
      const in1 = document.createElement('input');
      in1.type = 'text'; in1.placeholder = '#nav > ul > li:nth-of-type(2) > a'; in1.value = item.sel || '';
      in1.addEventListener('input', () => { item.sel = in1.value.trim(); });
      td1.appendChild(in1);

      const td2 = document.createElement('td');
      td2.className = 'c-to';
      const sel2 = document.createElement('select');
      sel2.style.cssText = 'width:100%;border:0;background:transparent;padding:10px 12px;font-size:14px;outline:none';
      [['hide', '隐藏这块'], ['unlink', '去掉跳转'], ['text', '改文字']].forEach(([v, label]) => {
        const o = document.createElement('option');
        o.value = v; o.textContent = label;
        if ((item.mode || 'hide') === v) o.selected = true;
        sel2.appendChild(o);
      });
      sel2.addEventListener('change', () => { item.mode = sel2.value; });
      td2.appendChild(sel2);

      const td3 = document.createElement('td');
      td3.className = 'c-note';
      const in3 = document.createElement('input');
      in3.type = 'text'; in3.placeholder = '改成什么文字，可不填'; in3.value = item.text || '';
      in3.addEventListener('input', () => { item.text = in3.value; });
      td3.appendChild(in3);

      const td4 = document.createElement('td');
      td4.className = 'c-del';
      const del = document.createElement('button');
      del.className = 'del'; del.textContent = '×'; del.title = '删除这一行';
      del.addEventListener('click', () => {
        const i = elList.indexOf(item);
        if (i > -1) elList.splice(i, 1);
        tr.remove();
      });
      td4.appendChild(del);
      tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3); tr.appendChild(td4);
      elRowsEl.appendChild(tr);
    }
    function renderEls() { elRowsEl.innerHTML = ''; elList.forEach(elRow); }
    renderEls();

    root.querySelector('#ms-addel').addEventListener('click', () => {
      const item = { sel: '', mode: 'hide', text: '' };
      elList.push(item);
      elRow(item);
      elRowsEl.querySelector('tr:last-child input').focus();
    });
    root.querySelector('#ms-saveel').addEventListener('click', () => {
      const trs = [...elRowsEl.querySelectorAll('tr')];
      trs.forEach((tr, i) => {
        const ins = tr.querySelectorAll('input');
        const s2 = tr.querySelector('select');
        if (!elList[i]) elList[i] = { sel: '', mode: 'hide', text: '' };
        elList[i].sel = ins[0].value.trim();
        elList[i].mode = s2 ? s2.value : 'hide';
        elList[i].text = (ins[1] || {}).value || '';
      });
      const bad = elList.find(r => (r.sel && r.mode === 'text' && !String(r.text || '').trim()));
      if (bad) { flash('「改文字」的那条要把文字填上', true); return; }
      const keep = elList.filter(r => r.sel);
      WEBEDIT.saveEls(keep);
      elRules = WEBEDIT.loadEls();
      elList = elRules.map(r => ({ sel: r.sel, mode: r.mode, text: r.text || '' }));
      applyElementRules();
      renderEls();
      flash('元素规则已保存（' + elList.length + ' 条）');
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
    root.querySelector('#ms-close').addEventListener('click', backFromSettings);
    root.querySelector('#ms-newtab').addEventListener('click', () => {
      if (mode === 'tab') { flash('已经在新标签里了'); return; }
      openSettingsTab();
    });
    root.querySelector('#ms-back2').addEventListener('click', backFromSettings);
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') backFromSettings(); });

    /* ---- 适用网站 ---- */
    const sitesEl = root.querySelector('#ms-sites');
    const hostEl = root.querySelector('#ms-host');
    hostEl.textContent = location.hostname;
    let siteList = (sites && sites.length) ? sites.slice() : [''];

    function readSiteInputs() {
      return [...sitesEl.querySelectorAll('input')].map(i => i.value);
    }
    function renderSites() {
      sitesEl.innerHTML = '';
      siteList.forEach(v => {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.className = 'c-site';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.placeholder = '例如 example.com 或 *.example.com';
        inp.value = v;
        td.appendChild(inp);
        const td2 = document.createElement('td');
        td2.className = 'c-del';
        const del = document.createElement('button');
        del.className = 'del'; del.textContent = '×'; del.title = '删除这一行';
        del.addEventListener('click', () => {
          const idx = [...sitesEl.children].indexOf(tr);
          siteList = readSiteInputs();
          siteList.splice(idx, 1);
          if (!siteList.length) siteList = [''];
          renderSites();
        });
        td2.appendChild(del);
        tr.appendChild(td); tr.appendChild(td2);
        sitesEl.appendChild(tr);
      });
    }
    renderSites();

    root.querySelector('#ms-addsite').addEventListener('click', () => {
      siteList = readSiteInputs();
      const h = location.hostname;
      if (siteList.some(x => WEBEDIT.normHost(x) === WEBEDIT.normHost(h))) { flash('当前网站已经在列表里了', true); return; }
      siteList.push(h);
      renderSites();
      flash('已加入 ' + h + '，记得点「保存网站列表」');
    });
    root.querySelector('#ms-savesite').addEventListener('click', () => {
      const out = WEBEDIT.saveSites(readSiteInputs());
      sites = out;
      siteList = out.length ? out.slice() : [''];
      renderSites();
      flash('网站列表已保存（' + out.length + ' 个）');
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
  #maple-btn{position:fixed;left:14px;bottom:14px;z-index:2147483647;width:40px;height:40px;box-sizing:border-box;
    border-radius:50%;background:#fff;border:2px solid rgba(24,119,242,.55);cursor:pointer;user-select:none;
    display:flex!important;align-items:center;justify-content:center;padding:0;overflow:hidden;visibility:visible!important;opacity:1!important;
    box-shadow:0 3px 14px rgba(0,0,0,.3);font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif;
    transition:transform .15s,box-shadow .15s}
  #maple-btn:hover{transform:scale(1.08);box-shadow:0 4px 14px rgba(0,0,0,.28)}
  #maple-btn img{width:24px;height:24px;display:block;object-fit:contain;border-radius:5px;pointer-events:none}
  #maple-btn svg{width:20px;height:20px;display:block;pointer-events:none;color:#1877f2}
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
  #maple-panel .tabs{display:flex;gap:2px;padding:6px 10px 0;background:#fafafa;border-bottom:1px solid #eee}
  #maple-panel .tab{font-size:12px;padding:6px 12px;border-radius:8px 8px 0 0;color:#5b6570;cursor:pointer;border:1px solid transparent;border-bottom:0;user-select:none}
  #maple-panel .tab.on{background:#fff;color:#1877f2;font-weight:600;border-color:#eee}
  #maple-panel .pane{display:none;flex:1;min-height:0;flex-direction:column;overflow:auto}
  #maple-panel .pane.on{display:flex}
  #maple-panel .pane .body{overflow:visible;flex:none}
  #maple-panel .mini2{font-size:11px;color:#9099a3;line-height:1.6;margin-top:2px}
  body.maple-picking, body.maple-picking *{cursor:crosshair !important}
  img.maple-pick{outline:2px dashed #1877f2 !important;outline-offset:1px}
  #webedit-pick-tip{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483647;
    background:#1877f2;color:#fff;padding:9px 18px;border-radius:999px;font-size:13px;
    font-family:system-ui,"Microsoft YaHei",sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);pointer-events:none}
  #maple-panel .sect{padding:9px 14px 11px;border-bottom:1px solid #eee;background:#fbfcfe;display:flex;flex-direction:column;gap:6px}
  #maple-panel .sect-h{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600;color:#1a1a1a}
  #maple-panel .sect-h .mini{font-weight:400;font-size:10.5px;color:#9099a3}
  #maple-panel .sect input{padding:6px 9px;border:1px solid #d9d9d9;border-radius:7px;font-size:12px;outline:none;font-family:inherit;width:100%;box-sizing:border-box}
  #maple-panel .sect textarea{padding:6px 9px;border:1px solid #d9d9d9;border-radius:7px;font-size:11px;line-height:1.45;
    outline:none;font-family:ui-monospace,Consolas,monospace;width:100%;box-sizing:border-box;resize:vertical;min-height:52px;color:#333}
  #maple-panel .sect textarea:focus{border-color:#1877f2}
  svg.maple-pick{outline:2px dashed #1877f2 !important;outline-offset:2px}
  .maple-pick-el{outline:2px solid #1877f2 !important;outline-offset:2px;background-color:rgba(24,119,242,.07) !important}
  .maple-hl-svg{outline:2px solid #e02424 !important;outline-offset:2px}
  #maple-panel .sect input:focus{border-color:#1877f2}
  #maple-panel .sect-btns{display:flex;gap:6px}
  #maple-panel .sect-btns button{flex:1;padding:6px 8px;font-size:12px}
  #maple-panel .body{min-height:110px}
  #webedit-bar{position:fixed;top:0;left:0;right:0;z-index:2147483645;display:flex;align-items:center;
    height:44px;padding:0 10px;background:#dee1e6;box-shadow:0 1px 3px rgba(0,0,0,.12);
    font-family:system-ui,-apple-system,"Segoe UI",sans-serif;box-sizing:border-box}
  #webedit-bar .wb-pill{flex:1;display:flex;align-items:center;gap:7px;height:30px;padding:0 14px;background:#fff;
    border-radius:999px;box-shadow:inset 0 0 0 1px #f1f3f4;overflow:hidden}
  #webedit-bar .wb-lock{font-size:11px;opacity:.75;line-height:1}
  #webedit-bar .wb-url{font-size:13px;color:#202124;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .maple-hl{outline:2px solid #e02424 !important;outline-offset:1px}
  sup.maple-add{font-size:9px;line-height:0;font-weight:700;color:#e02424;vertical-align:super;
    margin-left:1px;letter-spacing:0;font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif;pointer-events:none}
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

    // 文字被拆成多段（如 <span>发现</span><span>价格</span>）时，单个文本节点搜不到，这里按整块元素再找一遍
    if (lastResults.length < 3) {
      const elems = [...document.body.querySelectorAll('*')];
      const extra = [];
      elems.forEach(e2 => {
        if (e2.closest && e2.closest('#maple-panel, #maple-btn, #maple-set, #webedit-bar')) return;
        if (SKIP_TAGS.test(e2.tagName)) return;
        const t = (e2.textContent || '').replace(/\s+/g, ' ');
        if (!t || t.length > 240 || !re.test(t)) return;
        // 子元素自己能命中就跳过，取最小匹配
        if ([...e2.children].some(c => re.test((c.textContent || '').replace(/\s+/g, ' ')))) return;
        if ([...e2.childNodes].some(c => c.nodeType === 3 && re.test(c.nodeValue))) return;   // 单节点已找到，交给上面
        const psel = robustSelector(e2);
        const key2 = psel + '||' + t.trim().slice(0, 60);
        if (seen.has(key2)) return;
        seen.add(key2);
        extra.push({ node: null, el: e2, parent: e2, text: t.trim(), sel: psel, across: true });
      });
      extra.slice(0, 10).forEach(x => lastResults.push(x));
    }

    if (!lastResults.length) {
      box.appendChild(el('div', 'hint', '页面上没找到「' + q + '」。如果数字带单位连在一起（如 44GB），就输入完整串试试；也可能在 svg/图片、或数值是页面 JS 现算的（脚本改不到）。下拉框里的选项文字是可以搜到的，刷新前先把下拉展开一次试试。'));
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
      if (item.across) meta.appendChild(el('span', 'go', '文字被拆开（整块一起改）'));
      if (item.parent.closest && item.parent.closest('option, select')) {
        meta.appendChild(el('span', 'go', '下拉项（改的是选项文字）'));
      }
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
    if (item.across) {
      const nextv = prompt('把这一处的「' + key + '」改成：\n\n当前整段文字：' + cur.slice(0, 100), '');
      if (nextv === null || nextv.trim() === '') return;
      const rule = { from: key, to: nextv.trim(), whole: true, across: true, badge: true, sel: item.sel || '' };
      if (!item.sel) { toast('这块文字定位不稳，试试点它里面更小的一层'); return; }
      const ok = replaceAcrossText(item.el, key, nextv.trim());
      if (!ok) { toast('没替换成功，换一块试试'); return; }
      rules.push(rule);
      saveRules();
      toast('已改（文字被拆开的那种，整块替换）');
      search(key);
      return;
    }
    const next = prompt('把这一处的「' + key + '」改成：\n\n当前整段文字：' + cur.slice(0, 100), '');
    if (next === null || next.trim() === '') return;

    // 只改这一处：锁定父元素路径，若路径不稳定则退化为全局同值替换
    const rule = {
      from: key,
      to: next.trim(),
      whole: false,
      badge: true,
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
    search(key);
  }

  function changeAll(key) {
    const next = prompt('把页面上所有「' + key + '」统一改成：', '');
    if (next === null || next.trim() === '') return;
    const rule = { from: key, to: next.trim(), whole: false, badge: true, sel: '' };
    rules.push(rule);
    saveRules();
    applyRule(rule);
    toast('全部替换完成，已保存');
    search(key);
  }

  /* ---------- 图片链接替换（面板里随手加） ---------- */
  function addImgRule(from, to, sel) {
    const f = String(from || '').trim();
    const t = String(to || '').trim();
    if (!f || !t) { toast('原图地址和新图地址都要填'); return false; }
    imgRules = imgRules.filter(r => !(r.from === f && (r.sel || '') === (sel || '')));
    const rule = { from: f, to: t, note: '' };
    if (sel) rule.sel = sel;
    imgRules.push(rule);
    WEBEDIT.saveImgs(imgRules);
    applyImgRules();
    toast('图片已替换，规则已保存');
    return true;
  }

  // 点页面上那张图，自动把它的地址填进来（比自己去抓链接靠谱）
  // 进入选图模式：页面上所有 <img> 先描一圈虚线，鼠标变十字，顶部有提示条，点哪张就取哪张的地址
  function bgUrlOf(elm) {
    let cur = elm;
    for (let i = 0; cur && i < 4; i++, cur = cur.parentElement) {
      let bg = '';
      try { bg = getComputedStyle(cur).backgroundImage || ''; } catch (e) { bg = ''; }
      if (!bg || bg === 'none') continue;
      const m = bg.match(/url\((['"]?)([^'")]+)\1\)/);
      if (m && m[2]) return absUrl(m[2]);
    }
    return '';
  }

  function pickImage(onPick) {
    const SKIP = '#maple-btn, #maple-panel, #maple-set, #webedit-bar, #webedit-pick-tip';
    let last = null;
    const tip = document.createElement('div');
    tip.id = 'webedit-pick-tip';
    tip.textContent = '点一下要替换的那张图 · Esc 取消';
    document.body.appendChild(tip);
    document.body.classList.add('maple-picking');

    const markAll = () => {
      document.querySelectorAll('img').forEach(img => {
        if (img.closest && img.closest(SKIP)) return;
        img.classList.add('maple-pick');
      });
    };
    markAll();

    const over = (e) => {
      const el2 = e.target;
      const img = el2 && el2.closest ? el2.closest('img') : null;
      if (last && last !== img) last.classList.remove('maple-hl');
      if (img && !(img.closest && img.closest(SKIP))) { img.classList.add('maple-hl'); last = img; }
    };
    const click = (e) => {
      const t = e.target;
      if (t && t.closest && t.closest(SKIP)) return;          // 点自己面板不算
      const img = t && t.closest ? t.closest('img') : null;
      let url = '';
      if (img) {
        url = img.getAttribute('src') || img.getAttribute('data-src') || img.currentSrc || img.src || '';
      } else if (t) {
        url = bgUrlOf(t);                                       // 背景图也算
      }
      if (!url) { toast('这里不是图片，换一张点'); return; }
      e.preventDefault(); e.stopPropagation();
      clean();
      onPick({ url: absUrl(url), el: img || t });
    };
    const esc = (e) => { if (e.key === 'Escape') { clean(); toast('已取消选图'); } };

    function clean() {
      document.removeEventListener('mouseover', over, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', esc, true);
      document.body.classList.remove('maple-picking');
      if (last) last.classList.remove('maple-hl');
      document.querySelectorAll('img.maple-pick').forEach(i => i.classList.remove('maple-pick'));
      tip.remove();
    }
    document.addEventListener('mouseover', over, true);
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', esc, true);
    // 站点异步加载的图，过一会儿再描一遍
    setTimeout(markAll, 600);
  }

  /* ---------- 图形的点选与保存 ---------- */
  function addSvgRule(from, to, sel) {
    const f = String(from || '').trim();
    const t = String(to || '').trim();
    if (!t) { toast('「新代码」要填'); return false; }
    if (!sel && !f) { toast('要么点「① 点选图形」，要么在上面填一段原代码'); return false; }
    svgRules = svgRules.filter(r => !(String(r.from || '') === f && String(r.sel || '') === (sel || '')));
    const rule = { from: f, to: t, note: '' };
    if (sel) rule.sel = sel;
    svgRules.push(rule);
    WEBEDIT.saveSvgs(svgRules);
    applySvgRules();
    toast('图形已替换，规则已保存');
    return true;
  }

  // 精确到「带坐标的那个子元素」，例如 svg#logo > path:nth-of-type(1)
  function vecSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) {
      try { if (document.querySelectorAll('#' + el.id).length === 1) return '#' + el.id; } catch (e) {}
    }
    const tag = el.tagName.toLowerCase();
    const parent = el.parentElement;
    if (parent) {
      const sibs = [...parent.children].filter(c => c.tagName === el.tagName);
      const nth = sibs.length > 1 ? ':nth-of-type(' + (sibs.indexOf(el) + 1) + ')' : '';
      let base = '';
      if (parent.id) base = '#' + parent.id;
      else if (parent.tagName.toLowerCase() === 'svg') base = buildSelector(parent);
      if (base) {
        const cand = base + ' > ' + tag + nth;
        try { if (document.querySelectorAll(cand).length) return cand; } catch (e) {}
      }
    }
    return buildSelector(el);
  }

  // 只在没有选到图形元素时用作兜底：取 svg 里第一个带坐标的元素
  function firstVector(svg) {
    if (!svg) return null;
    return svg.querySelector('path[d], polygon[points], polyline[points], [d], [points]');
  }

  function pickSvg(onPick) {
    const SKIP = '#maple-btn, #maple-panel, #maple-set, #webedit-bar, #webedit-pick-tip';
    let last = null;
    const tip = document.createElement('div');
    tip.id = 'webedit-pick-tip';
    tip.textContent = '点一下要修改的那个图形（SVG）· Esc 取消';
    document.body.appendChild(tip);
    document.body.classList.add('maple-picking');

    const markAll = () => {
      document.querySelectorAll('svg').forEach(sv => {
        if (sv.closest && sv.closest(SKIP)) return;
        if (!sv.querySelector('[d], [points]')) return;
        sv.classList.add('maple-pick');
      });
    };
    markAll();

    const vecOf = (t) => {
      if (!t || !t.closest) return null;
      const own = t.closest('[d], [points]');
      if (own && own.closest('svg')) return own;
      const sv = t.closest('svg');
      return firstVector(sv);
    };

    const over = (e) => {
      const sv = vecOf(e.target);
      const box = sv ? sv.closest('svg') : null;
      if (last && last !== box) last.classList.remove('maple-hl-svg');
      if (box && !(box.closest && box.closest(SKIP))) { box.classList.add('maple-hl-svg'); last = box; }
    };
    const click = (e) => {
      const t = e.target;
      if (t && t.closest && t.closest(SKIP)) return;
      const el2 = vecOf(t);
      if (!el2) { toast('这里不是图形，换一个点'); return; }
      const attrName = el2.hasAttribute('points') ? 'points' : 'd';
      const code = el2.getAttribute(attrName) || '';
      if (!code) { toast('这个图形没有坐标代码，换一个点'); return; }
      e.preventDefault(); e.stopPropagation();
      clean();
      onPick({ code, sel: vecSelector(el2), el: el2 });
    };
    const esc = (e) => { if (e.key === 'Escape') { clean(); toast('已取消选图'); } };

    function clean() {
      document.removeEventListener('mouseover', over, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', esc, true);
      document.body.classList.remove('maple-picking');
      if (last) last.classList.remove('maple-hl-svg');
      document.querySelectorAll('svg.maple-pick').forEach(i => i.classList.remove('maple-pick'));
      tip.remove();
    }
    document.addEventListener('mouseover', over, true);
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', esc, true);
    setTimeout(markAll, 600);
  }

  /* ---------- 元素的点选与保存（删元素 / 去跳转 / 改文字） ---------- */
  function addElRule(sel, mode, text, tag, label) {
    if (!sel) { toast('先点「① 点选元素」选一个'); return false; }
    if (mode === 'text' && !String(text || '').trim()) { toast('「改文字」要在输入框里填新文字'); return false; }
    elRules = elRules.filter(r => !(r.sel === sel && r.mode === mode));
    const rule = { sel: sel, mode: mode, note: '' };
    if (mode === 'text') rule.text = String(text);
    if (tag) rule.tag = tag;
    if (label) rule.label = String(label).slice(0, 80);   // 原文字，选择器失效时用它兜底找
    elRules.push(rule);
    WEBEDIT.saveEls(elRules);
    applyElementRules();
    toast(mode === 'hide' ? '已隐藏这块' : (mode === 'unlink' ? '已去掉跳转' : '文字已改'));
    return true;
  }

  // 点页面上那串文字 → 直接拿它当查找词（比手打准，尤其是带符号的）
  function pickText(onPick) {
    pickElement((p) => {
      const raw = String(p.text || '').replace(/\s+/g, ' ').trim();
      const nums = raw.match(/-?[$\u00a5\u20ac\u00a3]?\d+(?:\.\d+)?/g) || [];
      const key = (nums.length === 1) ? nums[0] : raw;
      onPick({ key, el: p.el });
    });
  }

  function pickElement(onPick) {
    const SKIP = '#maple-btn, #maple-panel, #maple-set, #webedit-bar, #webedit-pick-tip';
    let last = null;
    const tip = document.createElement('div');
    tip.id = 'webedit-pick-tip';
    tip.textContent = '点一下要处理的元素（文字/链接/整块）· Esc 取消';
    document.body.appendChild(tip);
    document.body.classList.add('maple-picking');

    const pickable = (t) => (t && t.nodeType === 1 && !(t.closest && t.closest(SKIP))) ? t : null;

    const over = (e) => {
      const el2 = pickable(e.target);
      if (last && last !== el2) last.classList.remove('maple-pick-el');
      if (el2) { el2.classList.add('maple-pick-el'); last = el2; }
    };
    const click = (e) => {
      const el2 = pickable(e.target);
      if (!el2) return;
      e.preventDefault(); e.stopPropagation();
      const text = (el2.innerText || el2.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      const sel = robustSelector(el2);
      clean();
      onPick({ sel, text, el: el2, tag: el2.tagName.toLowerCase() });
    };
    const esc = (e) => { if (e.key === 'Escape') { clean(); toast('已取消'); } };

    function clean() {
      document.removeEventListener('mouseover', over, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', esc, true);
      document.body.classList.remove('maple-picking');
      if (last) last.classList.remove('maple-pick-el');
      document.querySelectorAll('.maple-pick-el').forEach(n => n.classList.remove('maple-pick-el'));
      tip.remove();
    }
    document.addEventListener('mouseover', over, true);
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', esc, true);
  }

  /* ---------- 虚拟地址栏 ---------- */
  function setFakeBar(text, on) {
    barCfg = { on: on !== false, text: String(text || '').trim() || 'baidu.com' };
    WEBEDIT.saveBar(barCfg);
    renderFakeBar();
    toast(barCfg.on ? '页面顶部已显示：' + withScheme(barCfg.text) : '虚拟地址栏已关闭');
  }

  /* ---------- 面板 ---------- */
  function openPanel(show) {
    const p = document.getElementById('maple-panel');
    if (!p) return;
    p.classList.toggle('show', show !== false);
  }

  // 图标：优先用当前站点自己的 logo（favicon），取不到就用画笔图标
  function siteFaviconUrl() {
    try {
      const links = [...document.querySelectorAll('link[rel]')];
      for (const l of links) {
        const rel = (l.getAttribute('rel') || '').toLowerCase();
        if (!/(^|\s)(icon|shortcut|apple-touch-icon)(\s|$)/.test(rel)) continue;
        const href = l.getAttribute('href');
        if (!href) continue;
        if (/^data:image\//.test(href)) return href;
        try { return new URL(href, location.href).href; } catch (e) {}
      }
    } catch (e) {}
    return location.origin + '/favicon.ico';
  }

  const PENCIL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
    + 'stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

  function buildIcon() {
    const wrap = document.createDocumentFragment();
    const img = document.createElement('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      const box = document.createElement('span');
      box.innerHTML = PENCIL_SVG;
      if (img.parentNode) img.parentNode.replaceChild(box.firstChild, img);
    }, { once: true });
    img.src = siteFaviconUrl();
    wrap.appendChild(img);
    return wrap;
  }

  function initUI() {
    if (!document.body) return;
    if (document.getElementById('maple-btn') && document.getElementById('maple-panel')) return;
    const staleB = document.getElementById('maple-btn'); if (staleB) staleB.remove();
    const staleP = document.getElementById('maple-panel'); if (staleP) staleP.remove();
    if (!document.getElementById('maple-css')) {
      const style = document.createElement('style');
      style.id = 'maple-css';
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const btn = el('div');
    btn.id = 'maple-btn';
    btn.dataset.drag = '0';
    btn.title = '网页内容修改（点开改内容）';
    btn.appendChild(buildIcon());
    document.body.appendChild(btn);
    // 只在「按住并真的移动」时才当作拖动，避免鼠标划过按钮就吞掉点击
    let downX = 0, downY = 0, pressed = false, moved = false;
    btn.addEventListener('pointerdown', (e) => { pressed = true; moved = false; downX = e.clientX; downY = e.clientY; });
    btn.addEventListener('pointermove', (e) => {
      if (!pressed) return;
      if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 6) moved = true;
    });
    btn.addEventListener('pointerup', () => { pressed = false; });
    btn.addEventListener('click', () => {
      if (moved) { moved = false; return; }
      const p = document.getElementById('maple-panel');
      openPanel(!p.classList.contains('show'));
    });

    const panel = el('div');
    panel.id = 'maple-panel';

    const hd = el('div', 'hd');
    hd.appendChild(el('span', null, '网页内容修改'));
    const x = el('span', 'x', '×');
    x.onclick = () => openPanel(false);
    hd.appendChild(x);
    panel.appendChild(hd);

    // 面板高度有限，分两个页签，「改图片」那块不会被挤到看不见
    const tabs = el('div', 'tabs');
    const tabNum = el('span', 'tab on', '改数字');
    const tabImg = el('span', 'tab', '改图片 / 地址栏');
    const tabSvg = el('span', 'tab', '改图形');
    const tabEl = el('span', 'tab', '删元素/链接');
    tabs.appendChild(tabNum);
    tabs.appendChild(tabImg);
    tabs.appendChild(tabSvg);
    tabs.appendChild(tabEl);
    panel.appendChild(tabs);

    const paneNum = el('div', 'pane on');
    const paneImg = el('div', 'pane');

    const paneSvg = el('div', 'pane');
    const paneEl = el('div', 'pane');
    function switchTab(to) {
      const name = (typeof to === 'string') ? to : (to ? 'img' : 'num');
      [['num', tabNum, paneNum], ['img', tabImg, paneImg], ['svg', tabSvg, paneSvg], ['el', tabEl, paneEl]].forEach(([n, tb, pn]) => {
        tb.classList.toggle('on', n === name);
        pn.classList.toggle('on', n === name);
      });
    }
    tabNum.onclick = () => switchTab('num');
    tabImg.onclick = () => switchTab('img');
    tabSvg.onclick = () => switchTab('svg');
    tabEl.onclick = () => switchTab('el');

    /* ---- 页签一：改数字 ---- */
    paneNum.appendChild(el('div', 'tip',
      '输入要改的数字 →「查找」→ 点结果里那一条填新值。数字按边界匹配：改 44 不影响 144 / 44.1。'));

    const badgeBox = document.createElement('label');
    badgeBox.style.cssText = 'display:flex;align-items:center;gap:5px;padding:0 14px 7px;font-size:12px;color:#444;cursor:pointer';
    const badgeChk = document.createElement('input');
    badgeChk.type = 'checkbox';
    badgeChk.id = 'maple-badge';
    badgeChk.checked = badgeCfg.on !== false;
    badgeChk.style.cssText = 'margin:0';
    badgeBox.appendChild(badgeChk);
    badgeBox.appendChild(document.createTextNode('价格右上角显示加了多少钱（红色小字，如 +1）'));
    paneNum.appendChild(badgeBox);
    badgeChk.onchange = () => {
      badgeCfg = { on: badgeChk.checked };
      WEBEDIT.saveBadge(badgeCfg);
      if (!badgeCfg.on) { clearBadges(); toast('已关掉加价小字'); return; }
      // 页面上的数字已经被改过了，原始价格拿不回来，所以刷新一次才会显示
      toast('已打开，刷新页面后就会显示');
    };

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
    paneNum.appendChild(srch);

    const srch2 = el('div', 'sect-btns');
    srch2.style.padding = '0 14px 8px';
    const pickTextBtn = el('button', 'ghost', '点选页面上的文字（自动填查找）');
    pickTextBtn.onclick = () => pickText((r) => {
      input.value = r.key;
      toast('已填入「' + r.key + '」，正在查找…');
      search(r.key);
    });
    srch2.appendChild(pickTextBtn);
    paneNum.appendChild(srch2);

    const body = el('div', 'body');
    const results = el('div');
    results.id = 'maple-results';
    results.appendChild(el('div', 'hint', '输入要修改的数字，例如 44 / 44.1 / 34.3，点「查找」'));
    body.appendChild(results);
    paneNum.appendChild(body);
    panel.appendChild(paneNum);

    /* ---- 页签二：图片替换 ---- */
    const imgSect = el('div', 'sect');
    const imgHd = el('div', 'sect-h');
    imgHd.appendChild(el('span', null, '图片替换'));
    imgHd.appendChild(el('span', 'mini', '点「选图」后直接点页面上的图'));
    imgSect.appendChild(imgHd);

    const imgFrom = document.createElement('input');
    imgFrom.type = 'text'; imgFrom.id = 'maple-img-from';
    imgFrom.placeholder = '原图地址（点「选图」自动填）';
    imgSect.appendChild(imgFrom);

    const imgTo = document.createElement('input');
    imgTo.type = 'text'; imgTo.id = 'maple-img-to';
    imgTo.placeholder = '换成这张图：完整地址 http://... 或 ./b.png';
    imgSect.appendChild(imgTo);

    const imgBtns = el('div', 'sect-btns');
    const pickBtn = el('button', 'ghost', '① 选图');
    let pickSel = '';   // 选中的是背景图时，记下它的元素路径
    pickBtn.onclick = () => pickImage((p) => {
      imgFrom.value = p.url;
      imgFrom.title = p.url;
      pickSel = (p.el && p.el.tagName !== 'IMG') ? buildSelector(p.el) : '';
      imgTo.focus();
      toast(pickSel ? '这是背景图，已记下位置，填新图地址后点保存' : '已填入这张图的地址，接着填换成哪张');
    });
    const imgSave = el('button', 'primary', '② 保存替换');
    imgSave.onclick = () => { if (addImgRule(imgFrom.value, imgTo.value, pickSel)) pickSel = ''; };
    const imgDel = el('button', 'ghost', '删这条');
    imgDel.onclick = () => {
      const f = imgFrom.value.trim();
      if (!f) { toast('先填原图地址'); return; }
      const before = imgRules.length;
      imgRules = imgRules.filter(r => r.from !== f);
      WEBEDIT.saveImgs(imgRules);
      applyImgRules();
      toast(before === imgRules.length ? '没有这条规则' : '已删除（刷新页面恢复原图）');
    };
    imgBtns.appendChild(pickBtn);
    imgBtns.appendChild(imgSave);
    imgBtns.appendChild(imgDel);
    imgSect.appendChild(imgBtns);
    imgSect.appendChild(el('div', 'mini2',
      '选图时会先把页面上所有图片描一圈虚线，鼠标变十字，点哪张取哪张；背景图也能点。Esc 取消。'));
    paneImg.appendChild(imgSect);

    /* ---- 页签二：虚拟地址栏 ---- */
    const barSect = el('div', 'sect');
    const barHd = el('div', 'sect-h');
    barHd.appendChild(el('span', null, '虚拟地址栏'));
    barHd.appendChild(el('span', 'mini', '页面顶部画一条假地址栏'));
    barSect.appendChild(barHd);

    const barInput = document.createElement('input');
    barInput.type = 'text'; barInput.id = 'maple-bar-text';
    barInput.placeholder = '例如 baidu.com（显示成 https://baidu.com）';
    barInput.value = barCfg.text || '';
    barSect.appendChild(barInput);

    const barBtns = el('div', 'sect-btns');
    const barOn = el('button', 'primary', '显示');
    barOn.onclick = () => setFakeBar(barInput.value, true);
    const barOff = el('button', 'ghost', '关掉');
    barOff.onclick = () => setFakeBar(barInput.value, false);
    barBtns.appendChild(barOn);
    barBtns.appendChild(barOff);
    barSect.appendChild(barBtns);
    barSect.appendChild(el('div', 'mini2',
      '只是页面里画出来的一条，浏览器真地址栏改不了。配合 F11 全屏或 chrome --app 窗口，屏幕上就只剩这一条。'));
    paneImg.appendChild(barSect);

    /* ---- 页签三：改图形（SVG） ---- */
    const svgSect = el('div', 'sect');
    const svgHd = el('div', 'sect-h');
    svgHd.appendChild(el('span', null, '图形（SVG 轮廓）替换'));
    svgHd.appendChild(el('span', 'mini', 'd / points 里是坐标，不是文字'));
    svgSect.appendChild(svgHd);

    const svgFrom = document.createElement('textarea');
    svgFrom.id = 'maple-svg-from';
    svgFrom.rows = 2;
    svgFrom.placeholder = '原代码：点「① 点选图形」自动填整段；也可以只填要换的一小段坐标';
    svgSect.appendChild(svgFrom);

    const svgTo = document.createElement('textarea');
    svgTo.id = 'maple-svg-to';
    svgTo.rows = 2;
    svgTo.placeholder = '新代码：整段新的 d，或替换后的一小段坐标';
    svgSect.appendChild(svgTo);

    const svgBtns = el('div', 'sect-btns');
    let svgSel = '';
    const svgPick = el('button', 'ghost', '① 点选图形');
    svgPick.onclick = () => pickSvg((p) => {
      svgFrom.value = p.code;
      svgTo.value = '';
      svgSel = p.sel;
      svgTo.focus();
      toast(p.sel ? '已填入这个图形的代码，下面粘新代码' : '这个图形没法唯一定位，改成填一小段坐标做片段替换');
    });
    const svgSave = el('button', 'primary', '② 保存替换');
    svgSave.onclick = () => { if (addSvgRule(svgFrom.value, svgTo.value, svgSel)) { svgSel = ''; } };
    const svgDel = el('button', 'ghost', '删这条');
    svgDel.onclick = () => {
      const f = svgFrom.value.trim();
      const before = svgRules.length;
      svgRules = svgRules.filter(r => String(r.from || '') !== f);
      WEBEDIT.saveSvgs(svgRules);
      applySvgRules();
      toast(before === svgRules.length ? '没有这条规则' : '已删除（刷新页面恢复原图）');
    };
    svgBtns.appendChild(svgPick);
    svgBtns.appendChild(svgSave);
    svgBtns.appendChild(svgDel);
    svgSect.appendChild(svgBtns);
    svgSect.appendChild(el('div', 'mini2',
      '点「① 点选图形」后，页面上每个图形都会描蓝虚线，点哪个取哪个。这里的数字是坐标，单改某个数会让形状歪掉；要换成别的字形/图标，用设计工具导出 SVG，把整段 d 粘到「新代码」里。'));
    paneSvg.appendChild(svgSect);

    /* ---- 页签四：删元素 / 去掉跳转 ---- */
    const elSect = el('div', 'sect');
    const elHd = el('div', 'sect-h');
    elHd.appendChild(el('span', null, '删元素 / 去掉跳转'));
    elHd.appendChild(el('span', 'mini', '点选后整块删掉，或只让它点了不跳'));
    elSect.appendChild(elHd);

    const elSelInp = document.createElement('input');
    elSelInp.type = 'text'; elSelInp.id = 'maple-el-sel';
    elSelInp.placeholder = '元素路径（点「① 点选元素」自动填）';
    elSect.appendChild(elSelInp);

    const elTextInp = document.createElement('input');
    elTextInp.type = 'text'; elTextInp.id = 'maple-el-text';
    elTextInp.placeholder = '要换成的新文字（只用「改文字」时填）';
    elSect.appendChild(elTextInp);

    const elBtns1 = el('div', 'sect-btns');
    const elPickBtn = el('button', 'ghost', '① 点选元素');
    elPickBtn.onclick = () => pickElement((p) => {
      elSelInp.value = p.sel;
      elTextInp.value = p.text || '';
      elSelInp.dataset.tag = p.tag || '';
      elSelInp.dataset.text = p.text || '';
      toast(p.sel ? '已选中：' + (p.text || '').slice(0, 12) : '这个元素定位不稳，点它里面的文字试试');
    });
    elBtns1.appendChild(elPickBtn);
    elSect.appendChild(elBtns1);

    const elBtns2 = el('div', 'sect-btns');
    const elHide = el('button', 'ghost', '隐藏这块');
    elHide.onclick = () => addElRule(elSelInp.value.trim(), 'hide', '', elSelInp.dataset.tag, elSelInp.dataset.text);
    const elUnlink = el('button', 'ghost', '去掉跳转');
    elUnlink.onclick = () => addElRule(elSelInp.value.trim(), 'unlink', '', elSelInp.dataset.tag, elSelInp.dataset.text);
    const elText = el('button', 'ghost', '改文字');
    elText.onclick = () => addElRule(elSelInp.value.trim(), 'text', elTextInp.value, elSelInp.dataset.tag, elSelInp.dataset.text);
    elBtns2.appendChild(elHide);
    elBtns2.appendChild(elUnlink);
    elBtns2.appendChild(elText);
    elSect.appendChild(elBtns2);

    const elBtns3 = el('div', 'sect-btns');
    const elDel = el('button', 'ghost', '删这条规则');
    elDel.onclick = () => {
      const sel = elSelInp.value.trim();
      const before = elRules.length;
      elRules = elRules.filter(r => r.sel !== sel);
      WEBEDIT.saveEls(elRules);
      applyElementRules();
      toast(before === elRules.length ? '没有这条规则' : '已删除规则（刷新页面恢复原样）');
    };
    elBtns3.appendChild(elDel);
    elSect.appendChild(elBtns3);
    elSect.appendChild(el('div', 'mini2',
      '「隐藏这块」= 整块不显示；「去掉跳转」= 外观不变、只是点了不会跳到别的页面（链接的 href 和点击事件都被拿掉）；「改文字」= 把这块的文字换成你填的。'));
    paneEl.appendChild(elSect);

    panel.appendChild(paneImg);
    panel.appendChild(paneSvg);
    panel.appendChild(paneEl);

    const ft = el('div', 'ft');
    const allBtn = el('button', 'ghost', '全部替换');
    allBtn.onclick = () => {
      const v = (document.getElementById('maple-input') || {}).value || '';
      if (!v.trim()) { toast('先在「改数字」里输入要改的数字'); switchTab(false); return; }
      changeAll(v.trim());
    };
    const setBtn = el('button', 'ghost', '设置页');
    setBtn.onclick = () => openSettingsPage();
    const clearBtn = el('button', 'ghost', '清空规则');
    clearBtn.onclick = () => {
      if (!rules.length) { toast('没有规则'); return; }
      if (!confirm('清空全部文字替换规则并还原原文？（页面会刷新）')) return;
      rules = [];
      saveRules();
      location.reload();
    };
    ft.appendChild(allBtn);
    ft.appendChild(setBtn);
    ft.appendChild(clearBtn);
    panel.appendChild(ft);

    document.body.appendChild(panel);
    keepUIAlive();
  }

  // 站点（SPA / 框架重渲染）会把 body 清空或整块替换，按钮就"不见了"。
  // 这里盯着：按钮或面板一丢就重新挂上，并顺手加 Alt+M 快捷键兜底。
  let aliveTimer = 0;
  function keepUIAlive() {
    if (aliveTimer) return;
    const check = () => {
      if (isSettingsUrl()) return;
      if (!document.body) return;
      if (!document.getElementById('maple-btn') || !document.getElementById('maple-panel')) {
        try { initUI(); } catch (e) {}
      }
    };
    aliveTimer = setInterval(check, 1200);
    try {
      const ob = new MutationObserver(() => {
        if (isSettingsUrl() || !document.body) return;
        if (!document.getElementById('maple-btn')) { try { initUI(); } catch (e) {} }
      });
      ob.observe(document.documentElement, { childList: true });
    } catch (e) {}
    try {
      document.addEventListener('keydown', (e) => {
        if (!e.altKey || e.ctrlKey || e.metaKey) return;
        if ((e.key || '').toLowerCase() !== 'm') return;
        if (isSettingsUrl()) return;
        e.preventDefault();
        const p = document.getElementById('maple-panel');
        if (p) openPanel(!p.classList.contains('show'));
      }, true);
    } catch (e) {}
  }

  /* ---------- 启动 ---------- */
  let watcher = null;
  let rafId = 0;
  function startWatching() {
    if (watcher) return;
    const UI_SEL = '#maple-panel,#maple-btn,#maple-set,#webedit-bar,#webedit-pick-tip';
    const inOwnUI = (n) => {
      try {
        const elx = n && (n.nodeType === 1 ? n : n.parentElement);
        return !!(elx && elx.closest && elx.closest(UI_SEL));
      } catch (e) { return false; }
    };
    let busy = false;
    watcher = new MutationObserver((muts) => {
      // 脚本自己画的按钮/面板/假地址栏引起的变动直接忽略（否则会自我触发、把主线程跑满）
      let meaningful = false;
      muts.forEach(m => {
        if (inOwnUI(m.target)) return;
        meaningful = true;
        // 文本被站点框架改写过的节点，允许重新套规则（自己刚写进去的值不算）
        if (m.type === 'characterData' && m.target && done.has(m.target)
            && lastWrite.get(m.target) !== m.target.nodeValue) done.delete(m.target);
      });
      if (!meaningful || busy) return;
      busy = true;
      // 立刻套一遍（在浏览器绘制之前完成，所以看不到原文闪一下）
      processRules();
      // 下一帧再补一遍，兜住站点异步重渲染
      if (!rafId) {
        rafId = (window.requestAnimationFrame || function (f) { return setTimeout(f, 16); })(() => {
          rafId = 0;
          try { processRules(); } finally { busy = false; }
        });
      } else {
        busy = false;
      }
    });
    watcher.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }

  function reapply() {
    rules = loadRules();
    enabled = WEBEDIT.isOn();
    sites = WEBEDIT.loadSites();
    imgRules = WEBEDIT.loadImgs();
    svgRules = WEBEDIT.loadSvgs();
    badgeCfg = WEBEDIT.loadBadge();
    elRules = WEBEDIT.loadEls();
    clearElMarks();
    clearBadges();
    barCfg = WEBEDIT.loadBar();
    if (enabled && WEBEDIT.hostAllowed(location.hostname, sites)) {
      processRules();
      initUI();
      startWatching();
    }
  }

  // 设置页专用标签：清空宿主页面再渲染，并持续挡住站点脚本往这一页塞东西
  function renderSettingsTab() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', renderSettingsTab, { once: true });
      return;
    }
    try { document.title = '网页内容修改 · 设置'; } catch (e) {}
    // 先挡一轮，避免站点 mount 时又铺满屏幕
    try {
      document.body.innerHTML = '';
      renderSettingsPage('tab');
    } catch (err) {
      try {
        document.body.innerHTML = '';
        const fb = document.createElement('div');
        fb.id = 'maple-set';
        fb.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;color:#1c1f23;'
          + 'padding:40px;font:14px/1.8 system-ui,"Microsoft YaHei",sans-serif';
        fb.innerHTML = '<h2>网页内容修改 · 设置</h2><p>设置界面没能渲染出来：'
          + String(err && err.message || err).replace(/</g, '&lt;') + '</p>'
          + '<p>回原页面，点左下角图标 → 面板底部「设置页」，用本页浮层改即可。</p>';
        document.body.appendChild(fb);
      } catch (e2) {}
    }
    // 站点脚本有时会把 body 清空，隔一会儿检查一次，没了就重画
    [300, 1000, 2500].forEach(t => setTimeout(() => {
      if (!document.getElementById('maple-set')) {
        try { renderSettingsPage('tab'); } catch (e) {}
      }
    }, t));
    const guard = new MutationObserver((muts) => {
      muts.forEach(m => {
        m.addedNodes && m.addedNodes.forEach(n => {
          if (n.nodeType !== 1) return;
          if (n.id && n.id.indexOf('maple') === 0) return;
          if (n.closest && n.closest('#maple-set')) return;
          try { n.remove(); } catch (e) {}
        });
      });
    });
    guard.observe(document.body, { childList: true });
  }

  function boot() {
    // 设置页（单独标签）：把这一页变成设置界面，原网页不受影响
    if (isSettingsUrl()) {
      renderSettingsTab();
      return;
    }

    // 菜单：任何网站都有，方便把当前网站加入列表、随时进设置页
    try {
      if (typeof GM_registerMenuCommand === 'function') {
        GM_registerMenuCommand('⚙ 打开设置页（改内容 / 适用网站）', openSettingsPage);
        GM_registerMenuCommand('➕ 把当前网站加入适用列表', () => {
          const h = location.hostname;
          let list = WEBEDIT.loadSites();
          if (WEBEDIT.hostAllowed(h, list)) { toast(h + ' 已在列表里'); return; }
          list.push(h);
          WEBEDIT.saveSites(list);
          sites = WEBEDIT.loadSites();
          if (WEBEDIT.isOn()) { rules = loadRules(); processRules(); initUI(); startWatching(); }
          toast('已加入 ' + h + '，马上生效');
        });
        GM_registerMenuCommand('🖥 全屏显示（截图时隐藏地址栏，Esc 退出）', () => {
          try {
            if (document.fullscreenElement) { document.exitFullscreen(); return; }
            const d = document.documentElement;
            const req = d.requestFullscreen || d.webkitRequestFullscreen;
            if (!req) { toast('这个浏览器不让脚本全屏，直接按 F11'); return; }
            const p = req.call(d);
            if (p && p.catch) p.catch(() => toast('全屏被拦了，按一下 F11 也一样隐藏地址栏'));
          } catch (e) { toast('全屏失败，按 F11 试试'); }
        });
        GM_registerMenuCommand('🔄 重新套用规则', () => {
          reapply();
          toast('已重新套用 ' + rules.length + ' 条规则');
        });
      }
    } catch (e) {}

    // 只在命中的网站上干活
    if (!WEBEDIT.applyHere()) return;

    processRules();
    initUI();
    startWatching();

    // 其它标签页（设置页）保存后，本页即时生效（GM 存储跨域名可监听）
    try {
      if (typeof GM_addValueChangeListener === 'function') {
        GM_addValueChangeListener(STORE_KEY, () => { reapply(); toast('规则已更新（' + loadRules().length + ' 条）'); });
        GM_addValueChangeListener(ON_KEY, () => {
          reapply();
          toast(WEBEDIT.isOn() ? '替换已启用' : '替换已暂停，刷新页面恢复原文');
        });
        GM_addValueChangeListener(WEBEDIT.SITES_KEY, () => { reapply(); });
        GM_addValueChangeListener(WEBEDIT.IMG_KEY, () => { reapply(); toast('图片规则已更新'); });
        GM_addValueChangeListener(WEBEDIT.SVG_KEY, () => { reapply(); toast('图形规则已更新'); });
        GM_addValueChangeListener(WEBEDIT.EL_KEY, () => { reapply(); toast('元素规则已更新'); });
        GM_addValueChangeListener(WEBEDIT.BAR_KEY, () => { reapply(); });
      }
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
