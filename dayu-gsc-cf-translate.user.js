// ==UserScript==
// @name         后台语言助手（GSC 参数切换 + Cloudflare 语言入口）
// @namespace    https://github.com/568275597/gsc-cloudflare-zh
// @version      5.0.1
// @description  GSC 通过 hl=zh-CN 参数切换官方中文/原文；Cloudflare 一键跳转 Profile 语言设置并定位下拉；不再内置词典替换
// @author       568275597
// @match        *://search.google.com/*
// @match        *://*.google.com/search-console/*
// @match        *://*.dash.cloudflare.com/*
// @connect      raw.githubusercontent.com
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @updateURL    https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/dayu-gsc-cf-translate.user.js
// @downloadURL  https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/dayu-gsc-cf-translate.user.js
// ==/UserScript==

(function () {
  'use strict';

  const SCRIPT_VERSION = '5.0.1';
  const DOWNLOAD_URL = 'https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/dayu-gsc-cf-translate.user.js';

  const HOST = location.host;
  const isGSC = /search\.google\.com/.test(HOST) || /\/search-console\//.test(location.pathname);
  const isCF = /dash\.cloudflare\.com/.test(HOST);

  /* ---------- 通用：版本自检 / 提示 ---------- */
  function parseVersion(v) { return String(v).split('.').map(n => parseInt(n, 10) || 0); }
  function isNewer(remote, local) {
    const r = parseVersion(remote), l = parseVersion(local);
    for (let i = 0; i < Math.max(r.length, l.length); i++) {
      if ((r[i] || 0) > (l[i] || 0)) return true;
      if ((r[i] || 0) < (l[i] || 0)) return false;
    }
    return false;
  }

  let updateTip = null;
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
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:999999;background:#1877f2;color:#fff;border-radius:16px;padding:8px 16px;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,.3);max-width:80vw;text-align:center;';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  /* ---------- 通用：可拖动悬浮按钮 ---------- */
  function makeButton(label, bg) {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:999999;background:' + (bg || '#888') + ';' +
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

    updateTip = document.createElement('div');
    updateTip.style.cssText = 'position:fixed;right:16px;bottom:60px;z-index:999999;background:#e8890c;color:#fff;border-radius:16px;padding:6px 12px;font-size:12px;cursor:pointer;display:none;box-shadow:0 2px 8px rgba(0,0,0,.3);';
    document.body.appendChild(updateTip);
    document.body.appendChild(btn);
    return btn;
  }

  /* ---------- GSC：hl 参数切换官方中文 / 原文 ---------- */
  function gscInit() {
    let enabled = false;
    try { enabled = GM_getValue('gsc_lang_on', false); } catch (e) {}
    const hl = new URL(location.href).searchParams.get('hl');
    if (hl === 'zh-CN') enabled = true;

    const btn = makeButton('语言: ' + (enabled ? '开' : '关'), enabled ? '#1877f2' : '#888');

    btn.onclick = () => {
      if (btn.dataset.drag === '1') return;
      const next = !enabled;
      enabled = next;
      try { GM_setValue('gsc_lang_on', next); } catch (e) {}
      const url = new URL(location.href);
      if (next) url.searchParams.set('hl', 'zh-CN');
      else url.searchParams.delete('hl');
      location.href = url.toString(); // 参数切换需刷新生效
    };
    // 拖动结束标记，避免误触点击
    btn.addEventListener('mouseup', () => {
      setTimeout(() => { btn.dataset.drag = '0'; }, 0);
    });
    btn.addEventListener('mousemove', (e) => {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 4) btn.dataset.drag = '1';
    });
  }

  /* ---------- Cloudflare：跳转 Profile 语言页并定位下拉 ---------- */
  const CF_PROFILE_URL = 'https://dash.cloudflare.com/profile';

  function cfInit() {
    const btn = makeButton('设置语言', '#1877f2');
    btn.onclick = () => {
      if (btn.dataset.drag === '1') return;
      location.href = CF_PROFILE_URL + '?openLang=1';
    };
    btn.addEventListener('mouseup', () => { setTimeout(() => { btn.dataset.drag = '0'; }, 0); });
    btn.addEventListener('mousemove', (e) => {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 4) btn.dataset.drag = '1';
    });

    // 从按钮跳转过来后，定位并尝试展开 Language 下拉
    if (new URL(location.href).searchParams.get('openLang') === '1') {
      setTimeout(locateLanguage, 800);
    }
  }

  function locateLanguage() {
    const finish = () => showToast('请在 Language 下拉中选择「简体中文」');
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      const all = [...document.querySelectorAll('div, section, label, button, select, span, p, td, th, h2, h3')];
      const label = all.find(n => n.offsetParent !== null && (n.textContent || '').trim() === 'Language');
      if (label) {
        clearInterval(iv);
        // 向上找包含下拉控件的整行容器
        let row = label;
        for (let i = 0; i < 5 && row; i++) {
          const ctrl = row.querySelector('select, button, [role="button"], [role="combobox"]');
          if (ctrl) break;
          row = row.parentElement;
        }
        (row || label).scrollIntoView({ block: 'center' });
        const ctrl = row && row.querySelector('select, button, [role="button"], [role="combobox"]');
        if (ctrl) { try { ctrl.click(); } catch (e) {} }
        finish();
      } else if (tries > 20) {
        clearInterval(iv);
        finish();
      }
    }, 400);
  }

  /* ---------- 启动 ---------- */
  function boot() {
    if (isGSC) gscInit();
    else if (isCF) cfInit();
    checkUpdate();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
