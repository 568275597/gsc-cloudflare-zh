// ==UserScript==
// @name         AI中文化插件，Gemini / Designer
// @namespace    https://github.com/568275597/gsc-cloudflare-zh
// @version      1.3.0
// @description  Gemini 与 Microsoft Designer 网页界面菜单、按钮、提示中文化；按站点远程拉取词表；默认关闭，右下角按钮切换，可拖动
// @author       568275597
// @match        *://gemini.google.com/*
// @match        *://designer.microsoft.com/*
// @connect      raw.githubusercontent.com
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @updateURL    https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/gemini-translate.user.js
// @downloadURL  https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/gemini-translate.user.js
// ==/UserScript==

(function () {
  'use strict';

  const FALLBACK_DICT = {
    "New chat": "新对话",
    "Library": "资料库",
    "Images": "图片",
    "Scheduled": "定时",
    "Customize": "自定义",
    "More": "更多",
    "New notebook": "新建笔记本",
    "Notebooks": "笔记本",
    "Activity": "活动记录",
    "Ask Gemini": "向 Gemini 提问",
    "Auto": "自动",
    "Upgrade": "升级",
    "Get app": "获取应用",
    "Celebrate with images": "图生图",
    "You're in control of your settings": "你可以管理你的设置",
    "Dismiss": "忽略",
    "Manage Activity": "管理活动记录",
    "temporary chats": "临时对话",
    "Learn more": "了解更多",
    "Send": "发送",
    "Stop response": "停止生成",
    "Regenerate response": "重新生成",
    "Copy": "复制",
    "Share": "分享",
    "Download": "下载",
    "Delete": "删除",
    "Rename": "重命名",
    "Cancel": "取消",
    "Save": "保存",
    "Settings": "设置",
    "Search": "搜索",
    "Translate": "翻译",
    "Summarize": "总结",
    "Improve response": "优化回答",
    "From your IP address": "来自你的 IP 地址",
    "Not now": "暂不",
    "Close": "关闭",
    "Next": "下一步",
    "On": "开启",
    "Off": "关闭"
  };

  let DICT = Object.assign({}, FALLBACK_DICT);
  let DICT_LOWER = {};
  function rebuildLower() {
    DICT_LOWER = {};
    for (const k of Object.keys(DICT)) DICT_LOWER[k.toLowerCase()] = DICT[k];
  }
  rebuildLower();
  const IS_DESIGNER = /designer\.microsoft\.com/.test(location.hostname);
  const DICT_URL = IS_DESIGNER
    ? 'https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/designer-dict.json'
    : 'https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/gemini-dict.json';

  function loadRemoteDict(cb) {
    if (typeof GM_xmlhttpRequest !== 'function') { cb && cb(); return; }
    GM_xmlhttpRequest({
      method: 'GET',
      url: DICT_URL + '?t=' + Date.now(),
      onload(res) {
        try {
          const remote = JSON.parse(res.responseText);
          if (remote && typeof remote === 'object') {
            DICT = Object.assign({}, FALLBACK_DICT, remote);
            rebuildLower();
          }
        } catch (e) { /* 保留兜底词表 */ }
        cb && cb();
      },
      onerror() { cb && cb(); }
    });
  }

  const SCRIPT_VERSION = '1.3.0';
  const DOWNLOAD_URL = 'https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/gemini-translate.user.js';
  let updateTip = null;

  function parseVersion(v) { return String(v).split('.').map(n => parseInt(n, 10) || 0); }
  function isNewer(remote, local) {
    const r = parseVersion(remote), l = parseVersion(local);
    for (let i = 0; i < Math.max(r.length, l.length); i++) {
      if ((r[i] || 0) > (l[i] || 0)) return true;
      if ((r[i] || 0) < (l[i] || 0)) return false;
    }
    return false;
  }

  function checkUpdate() {
    if (typeof GM_xmlhttpRequest !== 'function') return;
    GM_xmlhttpRequest({
      method: 'GET',
      url: DOWNLOAD_URL + '?t=' + Date.now(),
      onload(res) {
        const m = String(res.responseText || '').match(/@version\s+(\S+)/);
        if (!m || !updateTip) return;
        if (isNewer(m[1], SCRIPT_VERSION)) {
          updateTip.style.display = 'block';
          updateTip.textContent = '脚本有更新 v' + m[1] + '，点击更新';
          updateTip.onclick = () => window.open(DOWNLOAD_URL, '_blank');
        }
      }
    });
  }

  function showToast(msg) {
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:999999;background:#1877f2;color:#fff;border-radius:16px;padding:8px 16px;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,.3);';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2500);
  }

  const ATTRS = ['aria-label', 'title', 'placeholder'];
  const SKIP_TAGS = ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'SVG'];
  let enabled = false;
  let scanning = false;
  let timer = null;

  // 翻译前备份被改动的原文，关闭时写回，做到不刷新还原
  const textBackup = new Map(); // TextNode -> 原始 data
  const attrBackup = new Map(); // Element -> { attr: 原始值 }

  function hasChinese(s) { return /[一-龥]/.test(s); }
  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function lookup(text) {
    const t = norm(text);
    if (!t || hasChinese(t)) return null;
    if (Object.prototype.hasOwnProperty.call(DICT, t)) return DICT[t];
    const tl = t.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(DICT_LOWER, tl)) return DICT_LOWER[tl];
    return null;
  }

  function translateAttrs(el) {
    ATTRS.forEach(attr => {
      const v = el.getAttribute && el.getAttribute(attr);
      if (!v) return;
      const zh = lookup(v);
      if (zh && zh !== v) {
        if (!attrBackup.has(el)) attrBackup.set(el, {});
        const b = attrBackup.get(el);
        if (!(attr in b)) b[attr] = v; // 只备份第一次的原值
        el.setAttribute(attr, zh);
      }
    });
  }

  function restore() {
    textBackup.forEach((orig, n) => { try { n.data = orig; } catch (e) {} });
    textBackup.clear();
    attrBackup.forEach((b, el) => {
      Object.keys(b).forEach(attr => { try { el.setAttribute(attr, b[attr]); } catch (e) {} });
    });
    attrBackup.clear();
  }

  function scan() {
    if (scanning) return;
    scanning = true;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!el) continue;
      if (SKIP_TAGS.includes(el.tagName)) continue;
      if (el.closest('svg')) continue;
      if (el.closest('[contenteditable]')) continue; // 不翻译输入框内已输入的内容
      const zh = lookup(n.textContent);
      if (zh !== null) {
        if (!textBackup.has(n)) textBackup.set(n, n.data);
        n.data = zh;
      }
    }

    // 属性翻译不按标签跳过：确保输入框 placeholder 等也能翻
    document.querySelectorAll('[aria-label], [title], [placeholder]').forEach(el => translateAttrs(el));
    document.querySelectorAll('button, a').forEach(el => translateAttrs(el));

    scanning = false;
  }

  function scheduleRescan() {
    if (!enabled) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => scan(), 300);
  }

  function addToggle() {
    const btn = document.createElement('button');
    btn.textContent = '译: 关';
    btn.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:999999;background:#888;' +
      'color:#fff;border:none;border-radius:20px;padding:8px 14px;font-size:13px;' +
      'cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);';

    let dragging = false, moved = false;
    let startX = 0, startY = 0, origLeft = 0, origTop = 0;

    btn.addEventListener('mousedown', (e) => {
      dragging = true; moved = false;
      const rect = btn.getBoundingClientRect();
      origLeft = rect.left; origTop = rect.top;
      startX = e.clientX; startY = e.clientY;
      btn.style.right = 'auto'; btn.style.bottom = 'auto';
      btn.style.left = rect.left + 'px';
      btn.style.top = rect.top + 'px';
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      btn.style.left = (origLeft + dx) + 'px';
      btn.style.top = (origTop + dy) + 'px';
    });

    document.addEventListener('mouseup', () => { dragging = false; });

    btn.onclick = () => {
      if (moved) return;
      enabled = !enabled;
      if (enabled) {
        btn.textContent = '译: 开';
        btn.style.background = '#1877f2';
        scan();
      } else {
        btn.textContent = '译: 关';
        btn.style.background = '#888';
        restore(); // 写回备份原文，不刷新页面还原
      }
    };
    updateTip = document.createElement('div');
    updateTip.style.cssText = 'position:fixed;right:16px;bottom:60px;z-index:999999;background:#e8890c;color:#fff;border-radius:16px;padding:6px 12px;font-size:12px;cursor:pointer;display:none;box-shadow:0 2px 8px rgba(0,0,0,.3);';
    document.body.appendChild(updateTip);
    document.body.appendChild(btn);
  }

  function boot() {
    try {
      const last = GM_getValue('gemini_last_ver', SCRIPT_VERSION);
      if (isNewer(SCRIPT_VERSION, last)) showToast('已更新到最新脚本 v' + SCRIPT_VERSION);
      GM_setValue('gemini_last_ver', SCRIPT_VERSION);
    } catch (e) {}
    loadRemoteDict(function () {
      addToggle();
      checkUpdate();
      if (enabled) scan();
    });
    const mo = new MutationObserver(muts => {
      if (!enabled) return;
      let hasNew = false;
      for (const m of muts) {
        if (m.addedNodes && m.addedNodes.length) { hasNew = true; break; }
      }
      if (hasNew) scheduleRescan();
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
