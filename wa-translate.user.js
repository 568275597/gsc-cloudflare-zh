// ==UserScript==
// @name         WA 双向翻译｜会话独立配置｜Key本地保存｜版本自检
// @namespace    http://tampermonkey.net/
// @version      0.5
// @description  WhatsApp Web 收到消息自动译中文，发送前自动翻译目标语言；API Key 本地保存，启动自检新版本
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

    const VERSION = "0.5";
    const REMOTE_JS_URL = "https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js";
    const MODEL_ID = "Doubao-Seed-2.2-turbo";
    const API_URL = "https://ark.cn-beijing.volces.com/api/v3/chat/completions";

    // 发送目标语言映射
    const LANG_MAP = {
        "en": "英文",
        "id": "印尼语",
        "hi": "印地语",
        "bn": "孟加拉语",
        "off": "关闭发送翻译"
    };
    const DEFAULT_SEND_TARGET = "en";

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

    function checkVersion() {
        GM_xmlhttpRequest({
            method: "GET",
            url: REMOTE_JS_URL + '?t=' + Date.now(),
            onload(res) {
                const m = String(res.responseText || '').match(/@version\s+(\S+)/);
                if (!m) return;
                if (isNewer(m[1], VERSION)) {
                    if (confirm(`检测到新版本 v${m[1]}，是否打开更新页面？`)) {
                        window.open(REMOTE_JS_URL, "_blank");
                    }
                }
            },
            onerror() { /* 版本检查失败不影响主功能 */ }
        });
    }

    // 刚升级时提示一次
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

    function translateText(text, targetLang) {
        return new Promise((resolve, reject) => {
            const apiKey = getApiKey();
            if (!apiKey) { reject(new Error("未配置 API Key")); return; }
            GM_xmlhttpRequest({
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
                        const t = json.choices?.[0]?.message?.content?.trim();
                        resolve(t || "翻译失败");
                    } catch (e) { reject(e); }
                },
                onerror: reject,
                ontimeout: reject
            });
        });
    }

    // ---------- 会话标识 ----------
    function getCurrentChatId() {
        const header = document.querySelector("header [data-testid='conversation-header'] span");
        return header?.innerText?.trim() || "default";
    }

    // ---------- 消息译文追加（不动原节点） ----------
    function appendTranslationEl(msgEl, transText) {
        if (msgEl.querySelector(".wa-trans-result")) return;
        const wrap = document.createElement("div");
        wrap.className = "wa-trans-result";
        wrap.style.cssText = 'font-size:12px;color:#666;padding:2px 6px;border-left:3px solid #4285f4;margin-top:4px;';
        wrap.innerText = `译：${transText}`;
        msgEl.appendChild(wrap);
    }

    const seenMsg = new WeakSet();
    function observeMessages() {
        const obs = new MutationObserver(async () => {
            if (!getApiKey()) return;
            const items = document.querySelectorAll("[data-testid='selectable-text'], .copyable-text");
            for (const el of items) {
                if (seenMsg.has(el)) continue;
                seenMsg.add(el);
                const raw = el.innerText.trim();
                if (!raw) continue;
                try {
                    const cn = await translateText(raw, "zh");
                    if (cn) appendTranslationEl(el, cn);
                } catch (err) {
                    console.error("接收翻译失败", err);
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
            const input = document.querySelector("[data-testid='compose-box'] div[contenteditable], div[contenteditable][role='textbox']");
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
                const translated = await translateText(originalText, setting.sendTo);
                if (translated) {
                    input.innerText = translated;
                    input.dispatchEvent(new Event("input", { bubbles: true }));
                }
                resendEnter();
            } catch (e) {
                console.error("发送翻译失败", e);
                alert("发送翻译出错，将发送原文");
                resendEnter();
            }
        }, true);
    }

    // ---------- 配置面板 ----------
    function buildPanel() {
        const panel = document.createElement("div");
        panel.id = "wa-trans-panel";
        panel.style.cssText = 'position:fixed;top:120px;right:16px;background:#fff;border:1px solid #ccc;padding:8px;z-index:999999;font-size:13px;border-radius:6px;box-shadow:0 2px 8px #00000022;user-select:none;';
        panel.innerHTML = `
            <div style="margin-bottom:6px;font-weight:bold;">本会话发送目标</div>
            <select id="wa-trans-select" style="width:100%;padding:4px;margin-bottom:6px;"></select>
            <button id="wa-set-key-btn" style="width:100%;padding:3px;">修改 API Key</button>
        `;
        document.body.appendChild(panel);

        const sel = panel.querySelector("#wa-trans-select");
        Object.entries(LANG_MAP).forEach(([val, name]) => {
            const opt = document.createElement("option");
            opt.value = val;
            opt.innerText = name;
            sel.appendChild(opt);
        });

        function refreshSel() {
            sel.value = getChatSetting(getCurrentChatId()).sendTo;
        }
        sel.onchange = () => setChatSetting(getCurrentChatId(), sel.value);
        panel.querySelector("#wa-set-key-btn").onclick = () => promptKey();

        const headerObs = new MutationObserver(() => refreshSel());
        headerObs.observe(document.body, { childList: true, subtree: true });
        refreshSel();
    }

    function boot() {
        if (!getApiKey()) promptKey();
        checkVersion();
        showUpgradeToastIfNeeded();
        buildPanel();
        hookSend();
        observeMessages();
        console.log("✅ WA 双向翻译脚本 v" + VERSION + " 加载完毕");
    }

    setTimeout(boot, 2500);
})();
