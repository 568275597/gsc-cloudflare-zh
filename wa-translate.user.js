// ==UserScript==
// @name         WA 双向翻译｜会话独立配置｜Key本地填写
// @namespace    http://tampermonkey.net/
// @version      0.3
// @description  收到消息自动译中文；发送中文自动译目标语言；API Key 本地保存，不写在源码
// @author       You
// @match        https://web.whatsapp.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @updateURL    https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js
// @downloadURL  https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js
// ==/UserScript==

(function() {
    'use strict';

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

    // 获取本地保存的 key
    function getApiKey() {
        return GM_getValue("wa_trans_api_key", "");
    }
    function saveApiKey(key) {
        GM_setValue("wa_trans_api_key", key.trim());
    }

    // 弹窗输入 Key
    function promptKey() {
        const oldKey = getApiKey();
        const newKey = prompt("请输入火山方舟 API Key：", oldKey);
        if (newKey === null) return false;
        saveApiKey(newKey);
        return !!newKey;
    }

    // 本地会话配置
    function getChatSetting(chatId) {
        const all = GM_getValue("wa_chat_settings", {});
        return all[chatId] || { sendTo: DEFAULT_SEND_TARGET };
    }
    function setChatSetting(chatId, sendTo) {
        const all = GM_getValue("wa_chat_settings", {});
        all[chatId] = { sendTo };
        GM_setValue("wa_chat_settings", all);
    }

    // 翻译
    async function translateText(text, targetLang) {
        const apiKey = getApiKey();
        if (!apiKey) throw new Error("未配置 API Key");

        return new Promise((resolve, reject) => {
            let sysPrompt = "";
            if (targetLang === "zh") {
                sysPrompt = "外贸翻译，简洁准确，翻译成中文，不要多余文字。";
            } else if (targetLang === "en") {
                sysPrompt = "针织机械外贸商务，简短地道英文。";
            } else if (targetLang === "id") {
                sysPrompt = "针织机械外贸商务，翻译成地道印尼语。";
            } else if (targetLang === "hi") {
                sysPrompt = "针织机械外贸商务，翻译成地道印地语。";
            } else if (targetLang === "bn") {
                sysPrompt = "针织机械外贸商务，翻译成地道孟加拉语。";
            }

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
                        { role: "system", content: sysPrompt },
                        { role: "user", content: text }
                    ],
                    temperature: 0.2
                }),
                timeout: 12000,
                onload: res => {
                    try {
                        const json = JSON.parse(res.responseText);
                        const t = json.choices?.[0]?.message?.content?.trim();
                        resolve(t || "翻译失败");
                    } catch (e) {
                        reject(e);
                    }
                },
                onerror: reject,
                ontimeout: reject
            });
        });
    }

    function getCurrentChatId() {
        const header = document.querySelector("header [data-testid='conversation-header'] span");
        return header?.innerText?.trim() || "default";
    }

    function appendTranslationEl(msgEl, transText) {
        if (msgEl.querySelector(".wa-trans-result")) return;
        const wrap = document.createElement("div");
        wrap.className = "wa-trans-result";
        wrap.style.fontSize = "12px";
        wrap.style.color = "#666";
        wrap.style.padding = "2px 6px";
        wrap.style.borderLeft = "3px solid #4285f4";
        wrap.style.marginTop = "4px";
        wrap.innerText = `译：${transText}`;
        msgEl.appendChild(wrap);
    }

    const seenMsg = new WeakSet();
    const msgObserver = new MutationObserver(async () => {
        if (!getApiKey()) return;
        const items = document.querySelectorAll("[data-testid='selectable-text'], .copyable-text");
        for (const el of items) {
            if (seenMsg.has(el)) continue;
            seenMsg.add(el);
            const raw = el.innerText.trim();
            if (!raw) continue;
            try {
                const cn = await translateText(raw, "zh");
                appendTranslationEl(el, cn);
            } catch (err) {
                console.error("接收翻译失败", err);
            }
        }
    });

    function startMsgObserve() {
        const msgBox = document.querySelector("#main, [data-testid='message-list']");
        if (msgBox) msgObserver.observe(msgBox, { childList: true, subtree: true });
    }

    function hookSend() {
        document.addEventListener("keydown", async (ev) => {
            if (ev.key !== "Enter" || ev.shiftKey) return;
            if (!getApiKey()) {
                alert("请先配置 API Key");
                promptKey();
                return;
            }
            const input = document.querySelector("[data-testid='compose-box'] div[contenteditable]");
            if (!input) return;
            const originalText = input.innerText.trim();
            if (!originalText) return;
            const chatId = getCurrentChatId();
            const setting = getChatSetting(chatId);
            if (setting.sendTo === "off") return;

            ev.preventDefault();
            ev.stopPropagation();
            try {
                const translated = await translateText(originalText, setting.sendTo);
                input.innerText = translated;
                input.dispatchEvent(new Event("input", { bubbles: true }));
                const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true });
                input.dispatchEvent(enter);
            } catch (e) {
                console.error("发送翻译失败", e);
                alert("发送翻译出错，将发送原文");
                const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true });
                input.dispatchEvent(enter);
            }
        }, true);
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
            const cid = getCurrentChatId();
            const s = getChatSetting(cid);
            sel.value = s.sendTo;
        }
        sel.onchange = () => {
            const cid = getCurrentChatId();
            setChatSetting(cid, sel.value);
        };
        panel.querySelector("#wa-set-key-btn").onclick = () => promptKey();

        const headerObs = new MutationObserver(() => refreshSel());
        headerObs.observe(document.body, { childList: true, subtree: true });
        refreshSel();
    }

    async function boot() {
        // 首次运行没有 key 就弹出
        if (!getApiKey()) {
            promptKey();
        }
        startMsgObserve();
        hookSend();
        buildPanel();
        console.log("✅ WA 双向翻译脚本加载完毕");
    }

    setTimeout(boot, 2500);
})();
