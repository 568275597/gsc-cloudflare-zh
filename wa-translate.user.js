// ==UserScript==
// @name         WA 双向翻译｜左侧可缩放面板｜Key本地保存｜版本自检
// @namespace    http://tampermonkey.net/
// @version      0.8
// @description  WhatsApp Web 左侧可折叠/拖拽缩放面板：翻译设置、代理端口、可编辑快速回复、版本信息、token 消耗；收到消息译中文，发送前译目标语言
// @author       You
// @match        https://web.whatsapp.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @connect      raw.githubusercontent.com
// @connect      ark.cn-beijing.volces.com
// @updateURL    https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js
// @downloadURL  https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js
// ==/UserScript==

(function() {
    'use strict';

    const VERSION = "0.8";
    const REMOTE_JS_URL = "https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js";
    const MODEL_ID = "doubao-seed-2-2-turbo-261215";
    const API_URL = "https://ark.cn-beijing.volces.com/api/v3/chat/completions";
    const DEFAULT_PANEL_WIDTH = 240;
    const MIN_PANEL_WIDTH = 180;
    const MAX_PANEL_WIDTH = 420;
    const COLLAPSED_WIDTH = 40;

    const LANG_MAP = {
        "en": "英文",
        "id": "印尼语",
        "hi": "印地语",
        "bn": "孟加拉语",
        "off": "关闭发送翻译"
    };
    const DEFAULT_SEND_TARGET = "en";

    const DEFAULT_QUICK_REPLIES = [
        "Hi, this is DAYU from China. We manufacture circular knitting machines. May I know your requirements?",
        "What machine type and cylinder size are you looking for? I can send the matching catalog.",
        "You can check our machines on our official website: https://fjdayumachine.xyz/",
        "Hi, just following up on my last message. Any questions about the machines? I'm glad to help.",
        "For the model you need, I'll quote the best factory price. Could you share your email for details?"
    ];

    // ---------- 本地存储 ----------
    function getApiKey() { return GM_getValue("wa_trans_api_key", ""); }
    function saveApiKey(key) { GM_setValue("wa_trans_api_key", key.trim()); }

    function getChatSetting(chatId) {
        const all = GM_getValue("wa_chat_settings", {});
        return all[chatId] || { sendTo: DEFAULT_SEND_TARGET };
    }
    function setChatSetting(chatId, sendTo) {
        const all = GM_getValue("wa_chat_settings", {});
        all[chatId] = { sendTo };
        GM_setValue("wa_chat_settings", all);
    }

    function getProxyStr() { return GM_getValue("wa_proxy", "").trim(); }
    function saveProxyStr(v) { GM_setValue("wa_proxy", v.trim()); }
    function parseProxy() {
        const v = getProxyStr();
        if (!v) return null;
        const parts = v.split(":");
        const host = parts[0];
        if (!host) return null;
        return { type: "http", host: host, port: parseInt(parts[1], 10) || 8080 };
    }

    function getQuickReplies() {
        const q = GM_getValue("wa_quick_replies", null);
        return Array.isArray(q) && q.length ? q.slice() : DEFAULT_QUICK_REPLIES.slice();
    }
    function saveQuickReplies(list) { GM_setValue("wa_quick_replies", list); }

    function getPanelWidth() { return parseInt(GM_getValue("wa_panel_width", DEFAULT_PANEL_WIDTH), 10) || DEFAULT_PANEL_WIDTH; }
    function savePanelWidth(w) { GM_setValue("wa_panel_width", w); }
    function isCollapsed() { return GM_getValue("wa_panel_collapsed", false) === true; }
    function setCollapsed(v) { GM_setValue("wa_panel_collapsed", v === true); }

    function promptKey() {
        const oldKey = getApiKey();
        const newKey = prompt("请输入火山方舟 API Key：", oldKey);
        if (newKey === null) return false;
        saveApiKey(newKey);
        return !!newKey;
    }

    // ---------- 版本自检 ----------
    function parseVersion(v) { return String(v).split('.').map(n => parseInt(n, 10) || 0); }
    function isNewer(remote, local) {
        const r = parseVersion(remote), l = parseVersion(local);
        for (let i = 0; i < Math.max(r.length, l.length); i++) {
            if ((r[i] || 0) > (l[i] || 0)) return true;
            if ((r[i] || 0) < (l[i] || 0)) return false;
        }
        return false;
    }
    let remoteVer = "";
    function checkVersion() {
        GM_xmlhttpRequest({
            method: "GET",
            url: REMOTE_JS_URL + '?t=' + Date.now(),
            onload(res) {
                const m = String(res.responseText || '').match(/@version\s+(\S+)/);
                if (!m) return;
                remoteVer = m[1];
                const verEl = document.getElementById("wa-ver-remote");
                if (verEl) verEl.textContent = "远程 v" + remoteVer;
                if (isNewer(remoteVer, VERSION)) {
                    if (confirm(`检测到新版本 v${remoteVer}，是否打开更新页面？`)) {
                        window.open(REMOTE_JS_URL, "_blank");
                    }
                }
            },
            onerror() { /* 版本检查失败不影响主功能 */ }
        });
    }

    function showUpgradeToastIfNeeded() {
        const last = GM_getValue("wa_last_ver", "");
        if (last && isNewer(VERSION, last)) {
            const t = document.createElement('div');
            t.textContent = `已更新到最新脚本 v${VERSION}`;
            t.style.cssText = 'position:fixed;left:50%;bottom:40px;transform:translateX(-50%);z-index:999999;background:#1a73e8;color:#fff;padding:8px 16px;border-radius:20px;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,.3);';
            document.body.appendChild(t);
            setTimeout(() => t.remove(), 4000);
        }
        GM_setValue("wa_last_ver", VERSION);
    }

    // ---------- 翻译 ----------
    function sysPromptFor(targetLang) {
        if (targetLang === "zh") return "外贸翻译，简洁准确，翻译成中文，不要多余文字。";
        if (targetLang === "en") return "针织机械外贸商务，简短地道英文。";
        if (targetLang === "id") return "针织机械外贸商务，翻译成地道印尼语。";
        if (targetLang === "hi") return "针织机械外贸商务，翻译成地道印地语。";
        if (targetLang === "bn") return "针织机械外贸商务，翻译成地道孟加拉语。";
        return "外贸商务翻译，只返回译文。";
    }

    // 返回 { text, usage:{ total_tokens } }
    function translateText(text, targetLang) {
        return new Promise((resolve, reject) => {
            const apiKey = getApiKey();
            if (!apiKey) { reject(new Error("未配置 API Key")); return; }
            const opts = {
                method: "POST",
                url: API_URL,
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`
                },
                data: JSON.stringify({
                    model: MODEL_ID,
                    messages: [
                        { role: "system", content: sysPromptFor(targetLang) },
                        { role: "user", content: text }
                    ],
                    temperature: 0.2
                }),
                timeout: 12000,
                onload(res) {
                    try {
                        const json = JSON.parse(res.responseText);
                        if (json.error) {
                            reject(new Error(json.error.message || ("接口错误 " + res.status)));
                            return;
                        }
                        const t = json.choices?.[0]?.message?.content?.trim();
                        const usage = json.usage || {};
                        if (t) { resolve({ text: t, usage: usage }); }
                        else { reject(new Error("返回内容为空 (" + res.status + ")")); }
                    } catch (e) { reject(e); }
                },
                onerror: reject,
                ontimeout: reject
            };
            const px = parseProxy();
            if (px) opts.proxy = px; // 仅 Firefox 生效；Chrome/Edge 需在浏览器/油猴全局代理中配置
            GM_xmlhttpRequest(opts);
        });
    }

    // ---------- 会话标识 ----------
    function getCurrentChatId() {
        const header = document.querySelector("header [data-testid='conversation-header'] span");
        return header?.innerText?.trim() || "default";
    }

    function getInputBox() {
        return document.querySelector("div[contenteditable][role='textbox'], [data-testid='compose-box'] div[contenteditable]");
    }
    function fillInput(text) {
        const inp = getInputBox();
        if (!inp) return;
        inp.innerText = text;
        inp.dispatchEvent(new Event("input", { bubbles: true }));
    }

    // ---------- 消息译文追加（不动原节点） ----------
    function alreadyTranslated(el) {
        let cur = el, depth = 0;
        while (cur && depth < 4) {
            if (cur.querySelector && cur.querySelector(".wa-trans-result")) return true;
            cur = cur.parentElement;
            depth++;
        }
        return false;
    }
    function appendTranslationEl(msgEl, transText, isError, usage) {
        if (msgEl.querySelector(".wa-trans-result")) return;
        const wrap = document.createElement("div");
        wrap.className = "wa-trans-result";
        const color = isError ? '#d93025' : '#666';
        const barColor = isError ? '#d93025' : '#4285f4';
        let suffix = "";
        if (!isError && usage && usage.total_tokens) {
            suffix = ` · 🔋${usage.total_tokens} tokens`;
        }
        wrap.style.cssText = `font-size:12px;padding:2px 6px;border-left:3px solid ${barColor};margin-top:4px;color:${color};`;
        wrap.innerText = `译：${transText}${suffix}`;
        msgEl.appendChild(wrap);
    }

    const seenMsg = new WeakSet();
    function observeMessages() {
        const obs = new MutationObserver(async () => {
            if (!getApiKey()) return;
            const items = document.querySelectorAll("[data-testid='selectable-text']");
            for (const el of items) {
                if (seenMsg.has(el)) continue;
                if (alreadyTranslated(el)) continue;
                seenMsg.add(el);
                const raw = el.innerText.trim();
                if (!raw) continue;
                try {
                    const r = await translateText(raw, "zh");
                    appendTranslationEl(el, r.text, false, r.usage);
                } catch (err) {
                    console.error("接收翻译失败", err);
                    appendTranslationEl(el, "失败：" + (err.message || err), true);
                }
            }
        });
        const msgBox = document.querySelector("#main, [data-testid='message-list']");
        obs.observe(msgBox || document.body, { childList: true, subtree: true });
    }

    // ---------- 拦截发送：回车发送，先翻译再发 ----------
    function hookSend() {
        document.addEventListener("keydown", async (ev) => {
            if (ev.key !== "Enter" || ev.shiftKey) return;
            const input = getInputBox();
            if (!input) return;
            const originalText = input.innerText.trim();
            if (!originalText) return;

            const setting = getChatSetting(getCurrentChatId());
            if (setting.sendTo === "off") return;

            ev.preventDefault();
            ev.stopPropagation();

            const resendEnter = () => {
                const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true });
                input.dispatchEvent(enter);
            };

            try {
                const r = await translateText(originalText, setting.sendTo);
                if (r.text) {
                    input.innerText = r.text;
                    input.dispatchEvent(new Event("input", { bubbles: true }));
                }
                resendEnter();
            } catch (e) {
                console.error("发送翻译失败", e);
                alert("发送翻译失败：" + (e.message || e));
                resendEnter();
            }
        }, true);
    }

    // ---------- 左侧可缩放控制面板 ----------
    function syncPanelMargin() {
        const bar = document.getElementById("wa-side-bar");
        const w = bar ? bar.offsetWidth : 0;
        const main = document.querySelector("#main");
        if (main) main.style.marginLeft = w + "px";
    }

    function buildPanel() {
        if (document.getElementById("wa-side-bar")) return;

        const collapsed = isCollapsed();
        const bar = document.createElement("div");
        bar.id = "wa-side-bar";
        bar.style.cssText = `position:fixed;top:0;left:0;bottom:0;width:${collapsed ? COLLAPSED_WIDTH : getPanelWidth()}px;background:#fff;border-right:1px solid #e0e0e0;z-index:999998;overflow-y:auto;box-shadow:2px 0 8px rgba(0,0,0,.08);font-size:13px;transition:width .15s;`;

        bar.innerHTML = `
            <div id="wa-panel-body" style="padding:12px 12px 6px;${collapsed ? 'display:none;' : ''}">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <span style="font-weight:bold;font-size:14px;">WA 翻译面板</span>
                    <button id="wa-collapse-btn" title="折叠面板" style="border:1px solid #ddd;background:#fff;border-radius:6px;cursor:pointer;padding:2px 8px;">«</button>
                </div>

                <div style="padding:8px 0;border-top:1px solid #f0f0f0;">
                    <div style="color:#888;font-size:12px;margin-bottom:6px;">插件版本</div>
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <span>本地 v${VERSION}</span>
                        <span id="wa-ver-remote" style="color:#888;">远程检测中…</span>
                    </div>
                </div>

                <div style="padding:8px 0;border-top:1px solid #f0f0f0;">
                    <div style="color:#888;font-size:12px;margin-bottom:6px;">翻译设置（本会话）</div>
                    <select id="wa-trans-select" style="width:100%;padding:5px;margin-bottom:6px;"></select>
                    <button id="wa-set-key-btn" style="width:100%;padding:5px;">修改 API Key</button>
                </div>

                <div style="padding:8px 0;border-top:1px solid #f0f0f0;">
                    <div style="color:#888;font-size:12px;margin-bottom:6px;">代理端口（host:port）</div>
                    <input id="wa-proxy-input" type="text" placeholder="如 127.0.0.1:7897" style="width:100%;padding:5px;box-sizing:border-box;" />
                    <div style="color:#aaa;font-size:11px;margin-top:4px;line-height:1.4;">仅 Firefox 脚本内代理生效；Chrome/Edge 请在浏览器/油猴全局代理中配置。</div>
                </div>

                <div style="padding:8px 0;border-top:1px solid #f0f0f0;">
                    <div style="color:#888;font-size:12px;margin-bottom:6px;">快速回复（点击填入，铅笔可改）</div>
                    <div id="wa-quick-list"></div>
                </div>
            </div>
            <button id="wa-expand-btn" title="展开面板" style="display:${collapsed ? 'block' : 'none'};position:absolute;top:12px;left:8px;border:1px solid #ddd;background:#fff;border-radius:6px;cursor:pointer;padding:6px 8px;">»</button>
            <div id="wa-resizer" style="position:absolute;top:0;right:-3px;width:6px;bottom:0;cursor:col-resize;${collapsed ? 'display:none;' : ''};"></div>
        `;
        document.body.appendChild(bar);

        const body = bar.querySelector("#wa-panel-body");
        const expandBtn = bar.querySelector("#wa-expand-btn");
        const resizer = bar.querySelector("#wa-resizer");
        const collapseBtn = bar.querySelector("#wa-collapse-btn");

        function applyCollapse(state) {
            setCollapsed(state);
            bar.style.width = state ? COLLAPSED_WIDTH + "px" : getPanelWidth() + "px";
            body.style.display = state ? "none" : "block";
            expandBtn.style.display = state ? "block" : "none";
            resizer.style.display = state ? "none" : "block";
            syncPanelMargin();
        }
        collapseBtn.onclick = () => applyCollapse(true);
        expandBtn.onclick = () => applyCollapse(false);

        // 拖拽调宽
        let dragging = false, startX = 0, startW = 0;
        resizer.addEventListener("mousedown", (e) => {
            dragging = true;
            startX = e.clientX;
            startW = bar.offsetWidth;
            e.preventDefault();
        });
        document.addEventListener("mousemove", (e) => {
            if (!dragging) return;
            const w = Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, startW + (e.clientX - startX)));
            bar.style.width = w + "px";
            syncPanelMargin();
        });
        document.addEventListener("mouseup", () => {
            if (dragging) {
                dragging = false;
                if (!isCollapsed()) savePanelWidth(bar.offsetWidth);
                syncPanelMargin();
            }
        });

        // 语言下拉
        const sel = bar.querySelector("#wa-trans-select");
        Object.entries(LANG_MAP).forEach(([val, name]) => {
            const opt = document.createElement("option");
            opt.value = val;
            opt.innerText = name;
            sel.appendChild(opt);
        });
        function refreshSel() { sel.value = getChatSetting(getCurrentChatId()).sendTo; }
        sel.onchange = () => setChatSetting(getCurrentChatId(), sel.value);
        bar.querySelector("#wa-set-key-btn").onclick = () => promptKey();

        // 代理输入
        const proxyInput = bar.querySelector("#wa-proxy-input");
        proxyInput.value = getProxyStr();
        proxyInput.onchange = () => saveProxyStr(proxyInput.value);

        // 快速回复列表
        renderQuickList(bar.querySelector("#wa-quick-list"));

        // 切换聊天时刷新语言下拉
        const headerObs = new MutationObserver(() => refreshSel());
        headerObs.observe(document.body, { childList: true, subtree: true });
        refreshSel();
        syncPanelMargin();
    }

    function renderQuickList(container) {
        container.innerHTML = "";
        const list = getQuickReplies();
        list.forEach((text, idx) => {
            const row = document.createElement("div");
            row.style.cssText = 'display:flex;gap:6px;align-items:flex-start;margin-bottom:6px;';

            const btn = document.createElement("button");
            btn.textContent = text.length > 42 ? text.slice(0, 42) + "…" : text;
            btn.title = text;
            btn.style.cssText = 'flex:1;text-align:left;padding:6px 8px;border:1px solid #ddd;border-radius:6px;background:#f7f7f7;cursor:pointer;line-height:1.3;';
            btn.onclick = () => fillInput(text);

            const edit = document.createElement("button");
            edit.textContent = "✎";
            edit.title = "编辑这条话术";
            edit.style.cssText = 'flex:none;padding:6px 8px;border:1px solid #ddd;border-radius:6px;background:#fff;cursor:pointer;';
            edit.onclick = () => {
                const next = prompt("编辑快速回复话术：", text);
                if (next === null) return;
                const arr = getQuickReplies();
                arr[idx] = next.trim();
                saveQuickReplies(arr);
                renderQuickList(container);
            };

            row.appendChild(btn);
            row.appendChild(edit);
            container.appendChild(row);
        });

        const addBtn = document.createElement("button");
        addBtn.textContent = "+ 新增话术";
        addBtn.style.cssText = 'width:100%;padding:5px;margin-top:2px;border:1px dashed #ccc;border-radius:6px;background:#fff;cursor:pointer;';
        addBtn.onclick = () => {
            const next = prompt("输入新话术：", "");
            if (next === null || !next.trim()) return;
            const arr = getQuickReplies();
            arr.push(next.trim());
            saveQuickReplies(arr);
            renderQuickList(container);
        };
        container.appendChild(addBtn);
    }

    // ---------- 启动 ----------
    function boot() {
        if (!getApiKey()) promptKey();
        buildPanel();
        checkVersion();
        showUpgradeToastIfNeeded();
        hookSend();
        observeMessages();
        console.log("✅ WA 双向翻译面板 v" + VERSION + " 加载完毕");
    }

    // 防止 WA 重绘把面板抹掉
    const keepAlive = new MutationObserver(() => {
        if (!document.getElementById("wa-side-bar")) buildPanel();
    });

    setTimeout(() => {
        boot();
        keepAlive.observe(document.body, { childList: true, subtree: true });
    }, 2500);
})();
