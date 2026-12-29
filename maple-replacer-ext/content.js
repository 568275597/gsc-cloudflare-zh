/**
 * 页面内替换（ISOLATED world）
 * 规则来自扩展设置页（chrome.storage.local.rules），改设置后页面无需刷新即时生效。
 */
(function () {
  'use strict';

  const NUM_RE = /^-?\d+(?:\.\d+)?$/;
  const SKIP_TAGS = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|CODE|PRE|OPTION)$/;

  let rules = [];
  let enabled = true;
  let gen = 0;
  const done = new WeakMap(); // node -> Set(rule)

  const escapeReg = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function buildMatcher(rule) {
    const from = String(rule.from == null ? '' : rule.from).trim();
    if (!from) return null;
    if (NUM_RE.test(from)) {
      // 纯数字/小数：前后不可紧邻数字或小数点（83.60 不命中 183.60 / 83.600）
      return { re: new RegExp('(?<![\\d.])' + escapeReg(from) + '(?![\\d.])', 'g'), to: rule.to };
    }
    // 带符号/单位的整串，如 -¥4.40，按原样文字匹配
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
        if (p.closest && p.closest('#maple-ext-bar, #maple-ext-tip')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) out.push(walker.currentNode);
    return out;
  }

  function applyRule(rule) {
    const m = buildMatcher(rule);
    if (!m) return;
    walkTextNodes(document.body).forEach((node) => {
      let set = done.get(node);
      if (!set) { set = new Set(); done.set(node, set); }
      if (set.has(rule)) return;

      const cur = node.nodeValue;
      m.re.lastIndex = 0;
      const next = cur.replace(m.re, m.to);
      set.add(rule);
      if (next !== cur) node.nodeValue = next;
    });
  }

  function applyAll() {
    if (!enabled) return;
    rules.forEach(applyRule);
  }

  function load(cb) {
    try {
      chrome.storage.local.get({ rules: [], enabled: true }, (data) => {
        rules = Array.isArray(data.rules) ? data.rules : [];
        enabled = data.enabled !== false;
        gen++;
        applyAll();
        if (cb) cb();
      });
    } catch (e) {}
  }

  /* ---------- 左下角入口按钮 ---------- */
  function buildBar() {
    if (document.getElementById('maple-ext-bar')) return;
    const bar = document.createElement('div');
    bar.id = 'maple-ext-bar';
    bar.textContent = '改数字';
    Object.assign(bar.style, {
      position: 'fixed', left: '12px', bottom: '12px', zIndex: '2147483647',
      padding: '7px 12px', borderRadius: '8px', background: '#1877f2', color: '#fff',
      fontSize: '12px', cursor: 'pointer', userSelect: 'none',
      boxShadow: '0 2px 10px rgba(0,0,0,.25)',
      fontFamily: 'system-ui,-apple-system,"Microsoft YaHei",sans-serif'
    });
    bar.title = '打开扩展设置页，填「查找内容 / 修改内容」';
    bar.addEventListener('click', () => {
      try { chrome.runtime.sendMessage({ type: 'openOptions' }); } catch (e) {}
    });
    document.body.appendChild(bar);
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.id = 'maple-ext-tip';
    t.textContent = msg;
    Object.assign(t.style, {
      position: 'fixed', left: '50%', bottom: '70px', transform: 'translateX(-50%)',
      zIndex: '2147483647', padding: '8px 14px', borderRadius: '8px', fontSize: '13px',
      background: 'rgba(0,0,0,.82)', color: '#fff', pointerEvents: 'none',
      fontFamily: 'system-ui,"Microsoft YaHei",sans-serif'
    });
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }

  /* ---------- 启动 ---------- */
  function start() {
    buildBar();
    load();

    let timer = null;
    const mo = new MutationObserver((muts) => {
      muts.forEach((m) => {
        if (m.type === 'characterData' && m.target && done.has(m.target)) done.delete(m.target);
      });
      if (timer) return;
      timer = setTimeout(() => { timer = null; applyAll(); }, 120);
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });

    // 设置页保存后立即生效，不用刷新
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (changes.rules || changes.enabled) {
          const prev = rules.length;
          load(() => toast('规则已更新（' + rules.length + ' 条），页面已套用'));
          if (!prev) toast('已载入 ' + rules.length + ' 条规则');
        }
      });
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
