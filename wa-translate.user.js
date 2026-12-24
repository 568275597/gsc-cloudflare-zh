// ==UserScript==
// @name         WA 双向翻译｜会话独立配置｜Key本地保存｜版本自检
// @namespace    http://tampermonkey.net/
// @version      0.4
// @description  WhatsApp Web 收到消息自动译中文，发送前自动翻译目标语言，API Key 本地保存，启动自检新版本
// @author       You
// @match        https://web.whatsapp.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @updateURL    https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js
// @downloadURL  https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js
// @connect      raw.githubusercontent.com
// ==/UserScript==

(function() {
    'use strict';
    const VERSION = "0.4";
    const REMOTE_JS_URL = "https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js";
    const MODEL_ID = "Doubao-Seed-2.2-turbo";
    const API_URL = "https://ark.cn-beijing.volces.com/api/v3/chat/completions";

    const LANG_MAP = {
        "en": "英文",
        "id": "印尼语",
        "hi": "印地语",
        "bn": "孟加拉语",
        "off": "关闭发送翻译"
    };
    const DEFAULT_SEND_LANG = "en";

    function getApiKey() {
        return GM_getValue("wa_trans_api_key", "");
    }
    function saveApiKey(key) {
        GM_setValue("wa_trans_api_key", key.trim());
    }
    function getSendLang() {
        return GM_getValue("wa_send_lang", DEFAULT_SEND_LANG);
    }
    function setSendLang(lang) {
        GM_setValue("wa_send_lang", lang);
    }

    function promptKey() {
        const old = getApiKey();
        const newKey = prompt("请输入火山方舟 API Key：", old);
        if (newKey === null) return false;
        saveApiKey(newKey);
        return !!newKey;
    }

    // 版本自检
    async function checkVersion() {
        try {
            const res = await new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    url: REMOTE_JS_URL,
                    method: "GET",
                    onload: resolve,
                    onerror: reject
                });
            });
            const text = res.responseText;
            const m = text.match(/@version\s+(\d+\.\d+)/);
            if (!m) return;
            const remoteVer = m[1];
            if (remoteVer > VERSION) {
                if (confirm(`检测到新版本 v${remoteVer}，是否打开更新页面？`)) {
                    window.open(REMOTE_JS_URL, "_blank");
                }
            }
        } catch (e) {
            // 版本检查失败不影响脚本主功能
        }
    }

    async function translateText(text, targetLang) {
        const key = getApiKey();
        if (!key) {
            alert("请先填写火山方舟 API Key");
            promptKey();
            return null;
        }
        const langName = LANG_MAP[targetLang] || targetLang;
        const promptText = targetLang === "zh"
            ? `翻译成通顺中文：${text}`
            : `翻译成${langName}，外贸商务简洁语气，只返回译文：${text}`;
        try {
            const resp = await fetch(API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${key}`
                },
                body: JSON.stringify({
                    model: MODEL_ID,
                    messages: [{ role: "user", content: promptText }],
                    temperature: 0.3
                })
            });
            const json = await resp.json();
            return json.choices?.[0]?.message?.content ?? null;
        } catch (err) {
            console.error("翻译接口失败", err);
            return null;
        }
    }

    function buildPanel() {
        const panel = document.createElement("div");
        panel.id = "wa-trans-panel";
        panel.style.position = "fixed";
        panel.style.top = "120px";
        panel.style.right = "16px";
        panel.style.background = "#fff";
        panel.style.border = "1px solid #ccc";
        panel.style.padding = "8px";
        panel.style.zIndex = "999999";
        panel.style.fontSize = "13px";
        panel.style.borderRadius = "6px";
        panel.style.boxShadow = "0 2px 8px #00000022";
        panel.style.userSelect = "none";
        panel.innerHTML = `
            <div style="margin-bottom:6px;font-weight:bold;">发送目标语言</div>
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
            const cid = getSendLang();
            sel.value = cid;
        }
        sel.onchange = () => {
            setSendLang(sel.value);
        };
        panel.querySelector("#wa-set-key-btn").onclick = () => promptKey();
        const headerObs = new MutationObserver(() => refreshSel());
        headerObs.observe(document.body, { childList: true, subtree: true });
        refreshSel();
    }

    // 监听发送按钮
    function hookSend() {
        const inputSelector = 'div[title="输入消息"]';
        const sendBtnSelector = 'button[data-testid="compose-btn-send"]';
        document.addEventListener("click", async (e) => {
            const sendBtn = e.target.closest(sendBtnSelector);
            if (!sendBtn) return;
            const sendLang = getSendLang();
            if (sendLang === "off") return;
            const inputBox = document.querySelector(inputSelector);
            if (!inputBox) return;
            const rawText = inputBox.innerText.trim();
            if (!rawText) return;
            const translated = await translateText(rawText, sendLang);
            if (translated) {
                inputBox.innerText = translated;
                // 触发 WhatsApp 内部变更
                const evt = new Event("input", { bubbles: true });
                inputBox.dispatchEvent(evt);
            }
        });
    }

    // 消息展示翻译（收到消息追加中文）
    function observeMessages() {
        const obs = new MutationObserver(async () => {
            const msgNodes = document.querySelectorAll('div[data-testid="msg-text"]');
            for (const el of msgNodes) {
                if (el.dataset.transed === "1") continue;
                const txt = el.innerText.trim();
                if (!txt) continue;
                const cn = await translateText(txt, "zh");
                if (cn) {
                    el.innerText = `${txt}\n【译】${cn}`;
                }
                el.dataset.transed = "1";
            }
        });
        obs.observe(document.body, { childList: true, subtree: true });
    }

    async function boot() {
        if (!getApiKey()) {
            promptKey();
        }
        await checkVersion();
        buildPanel();
        hookSend();
        observeMessages();
        console.log("✅ WA 双向翻译脚本 v0.4 加载完毕");
    }
    setTimeout(boot, 2500);
})();
