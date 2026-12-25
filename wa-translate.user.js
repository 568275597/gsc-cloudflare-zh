// ==UserScript==
// @name         WA 双向翻译｜工具栏按钮弹层｜Key本地保存｜版本自检
// @namespace    http://tampermonkey.net/
// @version      4.4.4
// @description  WhatsApp Web 左侧工具栏按钮弹出面板：翻译设置、代理端口、可编辑快速回复、版本信息、token 消耗；收到消息译中文，发送前译目标语言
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

    const VERSION = "4.4.4";
    const REMOTE_JS_URL = "https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/wa-translate.user.js";
    const MODEL_ID = "doubao-seed-2-2-turbo-261215";
    const API_URL = "https://ark.cn-beijing.volces.com/api/v3/chat/completions";

    const LANG_MAP = {
        "en": "英文",
        "id": "印尼语",
        "hi": "印地语",
        "bn": "孟加拉语",
        "off": "关闭发送翻译"
    };
    const DEFAULT_SEND_TARGET = "en";

    const DEFAULT_QUICK_REPLIES = [];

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
    function getProxyEnabled() { return GM_getValue("wa_proxy_enabled", "0") === "1"; }
    function setProxyEnabled(b) { GM_setValue("wa_proxy_enabled", b ? "1" : "0"); }
    function getTransEnabled() { return GM_getValue("wa_trans_enabled", "1") === "1"; }
    function setTransEnabled(b) { GM_setValue("wa_trans_enabled", b ? "1" : "0"); }
    function parseProxy() {
        if (!getProxyEnabled()) return null;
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

    // 锁定短语偏好：{ lang: { "中文": { text: 译文, note: 中文释义 } } }
    function getLocked() { return GM_getValue("wa_locked_phrases", {}) || {}; }
    function saveLocked(o) { GM_setValue("wa_locked_phrases", o); }
    function getLockedPhrase(lang, zh) {
        const o = getLocked();
        return o[lang] && o[lang][zh] ? o[lang][zh] : null;
    }
    function setLockedPhrase(lang, zh, text, note) {
        const o = getLocked();
        if (!o[lang]) o[lang] = {};
        o[lang][zh] = { text: text, note: note || "" };
        saveLocked(o);
    }
    function removeLockedPhrase(lang, zh) {
        const o = getLocked();
        if (o[lang]) { delete o[lang][zh]; saveLocked(o); }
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
    let remoteVer = "";
    function checkVersion() {
        const verEl = document.getElementById("wa-ver-remote");
        if (verEl) verEl.textContent = "检测中…";
        GM_xmlhttpRequest({
            method: "GET",
            url: REMOTE_JS_URL + '?t=' + Date.now(),
            onload(res) {
                const m = String(res.responseText || '').match(/@version\s+(\S+)/);
                if (!m) { if (verEl) verEl.textContent = "检测失败"; return; }
                remoteVer = m[1];
                if (verEl) verEl.textContent = "远程 v" + remoteVer;
                if (isNewer(remoteVer, VERSION)) {
                    if (confirm(`检测到新版本 v${remoteVer}，是否打开更新页面？`)) {
                        window.open(REMOTE_JS_URL, "_blank");
                    }
                } else {
                    showToast("已是最新版本 v" + VERSION);
                }
            },
            onerror() { if (verEl) verEl.textContent = "检测失败"; }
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
    const LANG_LABEL = { zh: "简体中文", en: "英文", id: "印尼语", hi: "印地语", bn: "孟加拉语" };
    function sysPromptFor(targetLang) {
        const base = "你是外贸即时通讯翻译，服务于针织机械设备厂家与海外客户的 WhatsApp 聊天。把用户给出的句子翻译成目标语言：译文长度尽量和原句一致、简短忠实；中文省略的主语、宾语或其他成分不要强行补出，不要添加原句没有的名词、状态词、主语或敬语；保留原句的口语语气和疑问/肯定口气，不扩写、不加寒暄。除译文本身外不要输出任何文字，不要自我介绍、开场白、解释或说明。";
        if (targetLang === "zh") return base + " 目标语言：简体中文，简洁准确、通顺自然。";
        if (targetLang === "en") return base + " 目标语言：英文，用最简短的日常口语，像业务员随手发出的短句，地道不生硬。";
        if (targetLang === "id") return base + " 目标语言：地道印尼语，简短自然。";
        if (targetLang === "hi") return base + " 目标语言：地道印地语，简短自然。";
        if (targetLang === "bn") return base + " 目标语言：地道孟加拉语，简短自然。";
        return base;
    }

    // 通用对话补全，返回 { text, usage }
    function chatComplete(messages, temperature) {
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
                    thinking: { type: "disabled" },
                    messages: messages,
                    temperature: temperature == null ? 0.3 : temperature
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
                onerror: () => reject(new Error("网络请求失败，无法连接方舟接口")),
                ontimeout: () => reject(new Error("请求超时（12 秒）"))
            };
            const px = parseProxy();
            if (px) opts.proxy = px; // 仅 Firefox 生效；Chrome/Edge 需在浏览器/油猴全局代理中配置
            GM_xmlhttpRequest(opts);
        });
    }

    // 返回 { text, usage:{ total_tokens } }
    function translateText(text, targetLang) {
        return chatComplete([
            { role: "system", content: sysPromptFor(targetLang) },
            { role: "user", content: `这是发给海外客户的 WhatsApp 聊天消息，把下面内容翻译成${LANG_LABEL[targetLang] || targetLang}，只输出译文：\n` + text }
        ], 0.3);
    }

    function errMsg(e) {
        if (!e) return "未知错误";
        if (typeof e === "string") return e;
        return e.message || (e.error && e.error.message) || JSON.stringify(e);
    }

    function hasChinese(s) { return /[一-龥]/.test(s); }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    function showToast(text, isError) {
        let t = document.createElement('div');
        t.textContent = text;
        t.style.cssText = 'position:fixed;left:50%;bottom:40px;transform:translateX(-50%);z-index:999999;padding:8px 16px;border-radius:20px;font-size:13px;color:#fff;background:' + (isError ? '#d93025' : '#1a73e8') + ';box-shadow:0 2px 8px rgba(0,0,0,.3);';
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 4000);
    }

    function fallbackCopy(text) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); showToast("译文已复制"); }
        catch (e) { showToast("复制失败", true); }
        ta.remove();
    }
    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => showToast("译文已复制")).catch(() => fallbackCopy(text));
        } else {
            fallbackCopy(text);
        }
    }
    const CACHE_LIMIT = 800;
    function readCache() {
        try { return GM_getValue("wa_trans_cache", {}) || {}; }
        catch (e) { return {}; }
    }
    function writeCache(c) { GM_setValue("wa_trans_cache", c); }
    function cacheKey(targetLang, text) { return "v3::" + targetLang + "::" + normText(text); }
    function getCached(targetLang, text) {
        const hit = readCache()[cacheKey(targetLang, text)];
        return hit && hit.t ? { text: hit.t, literal: hit.l || "" } : null;
    }
    function setCached(targetLang, text, translated, literal) {
        const c = readCache();
        const keys = Object.keys(c);
        if (keys.length >= CACHE_LIMIT) {
            // 淘汰最早写入的一半
            keys.sort((a, b) => (c[a].at || 0) - (c[b].at || 0));
            for (let i = 0; i < CACHE_LIMIT / 2; i++) delete c[keys[i]];
        }
        c[cacheKey(targetLang, text)] = { t: translated, l: literal || "", at: Date.now() };
        writeCache(c);
    }

    // 带缓存的翻译：命中锁定偏好或本地缓存则不请求接口
    async function translateCached(text, targetLang) {
        const zh = (text || "").trim();
        const lock = getLockedPhrase(targetLang, zh);
        if (lock && lock.text) return { text: lock.text, usage: null, cached: true, locked: true };
        const cached = getCached(targetLang, text);
        if (cached) return { text: cached.text, usage: null, cached: true };
        const r = await translateText(text, targetLang);
        setCached(targetLang, text, r.text);
        return { text: r.text, usage: r.usage, cached: false };
    }

    // 生成同一句中文在目标语言下的几个候选说法（带中文释义）
    async function fetchVariants(zh, lang) {
        const label = LANG_LABEL[lang] || lang;
        const sys = `你是外贸 WhatsApp 口语助手。把用户给的中文短句译成${label}，给出 3 个自然、简短、地道的不同说法；若这句中文有多种含义，按不同含义各给一条。严格只输出 JSON 数组，每条 {"text":"译文","note":"该译文的中文直译（字面意思，简短几个字）"}；note 只写字面直译，不要写用法说明、语气、适用场景或推荐程度，不要输出 JSON 以外的任何文字。`;
        const r = await chatComplete([
            { role: "system", content: sys },
            { role: "user", content: `中文句子：${zh}\n目标语言：${label}` }
        ], 0.5);
        let variants = [];
        try {
            const s = r.text;
            const i = s.indexOf("["), j = s.lastIndexOf("]");
            if (i >= 0 && j > i) variants = JSON.parse(s.slice(i, j + 1));
        } catch (e) { variants = []; }
        if (!Array.isArray(variants) || !variants.length) {
            variants = [{ text: r.text.split("\n")[0].trim(), note: "" }];
        }
        variants = variants.slice(0, 4)
            .map(v => ({ text: String(v.text || "").trim(), note: String(v.note || "").trim() }))
            .filter(v => v.text);
        return { variants, usage: r.usage || {} };
    }

    // 发送前取候选：优先锁定偏好 → 本地缓存 → AI 生成候选；force=true 跳过缓存重新生成
    async function translateWithVariants(zh, lang, force) {
        const lock = getLockedPhrase(lang, zh);
        if (lock && lock.text) {
            return { options: [{ text: lock.text, note: lock.note || "" }], usage: null, cached: true, locked: true };
        }
        if (!force) {
            const cached = getCached(lang, zh);
            if (cached) return { options: [{ text: cached.text, note: cached.literal }], usage: null, cached: true };
        }
        const { variants, usage } = await fetchVariants(zh, lang);
        if (variants.length) setCached(lang, zh, variants[0].text, variants[0].note);
        return { options: variants.length ? variants : [{ text: zh, note: "" }], usage, cached: false };
    }

    // ---------- 会话标识 ----------
    function getCurrentChatId() {
        const header = document.querySelector("header [data-testid='conversation-header'] span");
        return header?.innerText?.trim() || "default";
    }

    function getInputBox() {
        const sels = [
            "footer [data-testid='conversation-compose-box-input']",
            "footer div[contenteditable='true'][data-tab]",
            "footer [contenteditable][role='textbox']",
            "[data-testid='compose-box'] [contenteditable]",
            "[data-testid='message-text-editor']",
            "div[contenteditable][role='textbox']",
            "[contenteditable='true'][role='textbox']",
            "footer div[contenteditable]"
        ];
        for (const s of sels) {
            const list = document.querySelectorAll(s);
            if (list.length) return list[list.length - 1];
        }
        const inFooter = document.querySelector("footer [contenteditable]");
        if (inFooter) return inFooter;
        const all = [...document.querySelectorAll("[contenteditable]")]
            .filter(e => e.getAttribute("role") === "textbox");
        return all[all.length - 1] || null;
    }
    function debugEditable() {
        return [...document.querySelectorAll("[contenteditable]")].map(e => ({
            testid: e.getAttribute("data-testid"),
            role: e.getAttribute("role"),
            ce: e.getAttribute("contenteditable"),
            cls: String(e.className || "").slice(0, 50)
        }));
    }
    function readInput(inp) { return (inp.innerText || inp.textContent || "").trim(); }
    function normText(s) { return String(s || "").replace(/\s+/g, ""); }

    function fireInput(inp) {
        const ev = (typeof InputEvent !== "undefined")
            ? new InputEvent("input", { bubbles: true })
            : new Event("input", { bubbles: true });
        inp.dispatchEvent(ev);
    }

    // 主世界注入执行（隔离世界 focus/选区不作用于主世界编辑器，execCommand 会静默失败）
    function injectMainWorld(code) {
        const s = document.createElement("script");
        s.textContent = code;
        document.documentElement.appendChild(s);
        s.remove();
    }

    // 沿 React fiber 找 Lexical 编辑器实例（__editor）
    function findLexicalEditor(el) {
        let fk = "";
        try { fk = Object.keys(el).find(k => k.startsWith("__reactFiber") || k.startsWith("__reactInternalInstance")) || ""; } catch (e) { return null; }
        let f = el[fk], n = 0;
        const hit = (v) => {
            if (!v || typeof v !== "object") return null;
            // 容器对象再解一层：__editor 才是真 Editor 实例
            if ("__editor" in v && v.__editor && typeof v.__editor === "object") return v.__editor;
            if ("getEditorState" in v) return v;
            return null;
        };
        while (f && n++ < 25) {
            const p = f.memoizedProps || {};
            for (const k of Object.keys(p)) { const h = hit(p[k]); if (h) return h; }
            const st = f.memoizedState;
            if (st && typeof st === "object") { const h = hit(st); if (h) return h; }
            f = f.return;
        }
        return null;
    }

    // 构造 Lexical 序列化 EditorState（带译文，单段/按换行多段）
    function buildSerializedState(text) {
      const lines = String(text || "").split(/\r?\n/);
      const paras = lines.map((line) => {
        const children = line ? [{
          detail: 0, format: 0, mode: "normal", style: "",
          text: line, type: "text", version: 1
        }] : [];
        return { children, direction: null, format: "", indent: 0, type: "paragraph", version: 1 };
      });
      return { root: { children: paras, direction: null, format: "", indent: 0, type: "root", version: 1 } };
    }

    // 回填：优先用 parseEditorState + setEditorState 直接写入带译文状态
    function setInputText(text) {
        const inp = getInputBox();
        if (!inp) return false;
        inp.focus();

        let edt = null;
        try { edt = findLexicalEditor(inp); } catch (e) { console.warn("[WA翻译] 找实例异常", e); }

        let stateOk = false, wrote = false;
        if (edt && edt.setEditorState && edt.parseEditorState) {
            try {
                const state = edt.parseEditorState(buildSerializedState(text));
                edt.setEditorState(state);
                stateOk = true;
                wrote = normText(readInput(inp)) === normText(text);
            } catch (e) { console.warn("[WA翻译] setEditorState 写文本失败", e); }
        }

        // 兜底：实例 insertText
        if (!wrote && edt && typeof edt.insertText === "function") {
            try { edt.insertText(text); wrote = normText(readInput(inp)) === normText(text); }
            catch (e) { console.warn("[WA翻译] 实例 insertText 失败", e); }
        }
        // 兜底：execCommand 模拟键盘输入
        if (!wrote) {
            try { document.execCommand("insertText", false, text); } catch (e) { /* ignore */ }
        }

        const matched = () => normText(readInput(inp)) === normText(text);
        if (!matched()) { inp.innerText = text; }
        fireInput(inp); // 无论是否匹配都派发 input，让 WA 同步 compose 状态、启用发送按钮

        const protoNames = edt
            ? Object.getOwnPropertyNames(Object.getPrototypeOf(edt) || {}).filter(x => !x.startsWith("__")).join(",")
            : "无";
        console.warn("[WA翻译] 填值读回:", JSON.stringify(readInput(inp)), "目标:", JSON.stringify(text),
            "matched:", matched(), "editor:", !!edt, "stateOk:", stateOk, "wrote:", wrote,
            "insertTextType:", edt ? typeof edt.insertText : "无",
            "proto:", protoNames.slice(0, 200));
        return true;
    }
    function fillInput(text) { setInputText(text); }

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
    // 自己发出的消息（右侧气泡），不再反向译回中文
    function isOutgoing(el) {
        let cur = el, depth = 0;
        while (cur && depth < 6) {
            const cls = cur.className && String(cur.className);
            if (cls && /message-out|messageOut|outgoing/i.test(cls)) return true;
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
    // 待回译：自己刚发出的外文消息，匹配上后在其下方附中文原文
    const pendingSent = []; // { zh, target }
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
                if (isOutgoing(el)) {
                    // 自己发出的消息：匹配待回译条目，附中文原文，不反向翻译
                    for (let i = pendingSent.length - 1; i >= 0; i--) {
                        const p = pendingSent[i];
                        if (raw === p.target || raw.startsWith(p.target) || p.target.startsWith(raw)) {
                            appendTranslationEl(el, p.zh, false, null);
                            pendingSent.splice(i, 1);
                            break;
                        }
                    }
                    continue;
                }
                if (hasChinese(raw)) continue; // 本身已是中文，不再翻译
                try {
                    const r = await translateCached(raw, "zh");
                    appendTranslationEl(el, r.text, false, r.usage);
                } catch (err) {
                    console.error("接收翻译失败", err);
                    appendTranslationEl(el, "失败：" + errMsg(err), true);
                }
            }
        });
        const msgBox = document.querySelector("#main, [data-testid='message-list']");
        obs.observe(msgBox || document.body, { childList: true, subtree: true });
    }

    // ---------- 拦截发送：译后在输入框上方预览，回车确认发送 ----------
    let suppressEnter = false;
    let suppressClick = false;
    let sending = false;
    let pendingPreview = null; // { zh, target, lang }

    function sendButton() {
        return document.querySelector("button[data-testid='compose-btn-send'], [data-testid='send'], [data-icon='send'], button[aria-label*='Send'], button[aria-label*='发送']");
    }
    function btnEnabled(btn) {
        if (!btn) return false;
        if (btn.disabled) return false;
        const ad = btn.getAttribute("aria-disabled");
        if (ad === "true") return false;
        return true;
    }
    function submitMessage(input) {
        const target = input || getInputBox();
        const trySend = (attempt) => {
            const btn = sendButton();
            if (btnEnabled(btn)) { suppressClick = true; btn.click(); return; }
            if (target && attempt >= 3) {
                suppressEnter = true;
                const enter = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true });
                target.dispatchEvent(enter);
                return;
            }
            if (attempt < 3) setTimeout(() => trySend(attempt + 1), 150);
        };
        trySend(0);
        // 兜底：合成事件若未被自身监听消费，标志位复位，避免下一条回车被静默放行不翻译
        setTimeout(() => { suppressEnter = false; suppressClick = false; }, 500);
    }

    function getComposeArea() {
        const inp = getInputBox();
        if (inp) {
            return inp.closest("footer") || inp.closest("[role='form']") || inp.parentElement;
        }
        return document.querySelector("footer") || document.querySelector("[role='form']");
    }

    function mountPreviewBar(bar) {
        const inp = getInputBox();
        const area = inp
            ? (inp.closest("footer") || inp.parentElement)
            : document.querySelector("footer");
        if (area && area.parentNode) area.insertBefore(bar, area.firstChild);
        else document.body.appendChild(bar);
    }

    function ensurePreviewBar() {
        let bar = document.getElementById("wa-preview-bar");
        if (bar) {
            if (!pendingPreview) { bar.style.display = "none"; return bar; }
            // WA 重绘后检查是否仍在输入区 footer 内，否则重新贴到输入框上方
            const inp = getInputBox();
            const area = inp ? (inp.closest("footer") || inp.parentElement) : document.querySelector("footer");
            if (area && bar.parentNode !== area) mountPreviewBar(bar);
            renderPreviewOptions();
            bar.style.display = "block";
            return bar;
        }
        bar = document.createElement("div");
        bar.id = "wa-preview-bar";
        bar.style.cssText = "display:none;width:100%;flex-basis:100%;box-sizing:border-box;margin:0 12px 6px;padding:8px 12px;background:#f0f6ff;border:1px solid #cfe0ff;border-left:3px solid #1a73e8;border-radius:8px;font-size:13px;";
        bar.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">' +
              '<span style="color:#888;font-size:12px;">译文预览（点选说法 · 回车发送 · Esc 取消）</span>' +
              '<span style="display:flex;gap:6px;align-items:center;">' +
                '<button id="wa-preview-refresh" title="让 AI 重新翻译一次" style="border:1px solid #cfe0ff;background:#fff;color:#1a73e8;border-radius:6px;padding:2px 8px;cursor:pointer;font-size:12px;">🔄 换说法</button>' +
                '<button id="wa-preview-copy" title="复制译文" style="border:1px solid #cfe0ff;background:#fff;color:#1a73e8;border-radius:6px;padding:2px 8px;cursor:pointer;font-size:12px;">📋 复制</button>' +
                '<button id="wa-preview-send" title="发送" style="border:1px solid #1a73e8;background:#1a73e8;color:#fff;border-radius:6px;padding:2px 8px;cursor:pointer;font-size:12px;">✈ 发送</button>' +
                '<button id="wa-preview-cancel" title="取消" style="border:none;background:none;color:#888;cursor:pointer;font-size:13px;">✕</button>' +
              '</span>' +
            '</div>' +
            '<div id="wa-preview-options" style="display:flex;flex-direction:column;gap:6px;"></div>' +
            '<div id="wa-preview-meta" style="color:#888;font-size:11px;margin-top:4px;"></div>';
        mountPreviewBar(bar);
        bar.querySelector("#wa-preview-cancel").onclick = cancelPreview;
        bar.querySelector("#wa-preview-copy").onclick = () => {
            if (pendingPreview) copyText(pendingPreview.target);
        };
        bar.querySelector("#wa-preview-send").onclick = () => doSend(getInputBox());
        bar.querySelector("#wa-preview-refresh").onclick = refreshPreview;
        return bar;
    }

    let refreshing = false;
    async function refreshPreview() {
        const p = pendingPreview;
        if (!p || refreshing) return;
        const btn = document.getElementById("wa-preview-refresh");
        refreshing = true;
        if (btn) btn.disabled = true;
        try {
            const r = await translateWithVariants(p.zh, p.lang, true);
            showPreview(p.zh, r.options, p.lang, r.usage);
        } catch (e) {
            showToast("重新翻译失败：" + errMsg(e), true);
        } finally {
            refreshing = false;
            if (btn) btn.disabled = false;
        }
    }

    function renderPreviewOptions() {
        const bar = document.getElementById("wa-preview-bar");
        const box = bar && bar.querySelector("#wa-preview-options");
        if (!box || !pendingPreview) return;
        box.innerHTML = "";
        pendingPreview.options.forEach((opt, idx) => {
            const b = document.createElement("button");
            const active = idx === pendingPreview.selected;
            b.style.cssText = "text-align:left;padding:6px 8px;border-radius:6px;line-height:1.3;cursor:pointer;font-size:13px;" +
                (active
                    ? "border:1px solid #1a73e8;background:#e8f1ff;color:#111;"
                    : "border:1px solid #cfe0ff;background:#fff;color:#111;");
            b.innerHTML = escapeHtml(opt.text) + (opt.note ? '<div style="color:#888;font-size:12px;">' + escapeHtml(opt.note) + "</div>" : "");
            b.onclick = () => {
                pendingPreview.selected = idx;
                pendingPreview.target = opt.text;
                renderPreviewOptions();
            };
            box.appendChild(b);
        });
    }

    function showPreview(zh, options, lang, usage) {
        const bar = ensurePreviewBar();
        const opts = (options && options.length) ? options : [{ text: "", note: "" }];
        pendingPreview = { zh, lang, options: opts, selected: 0, target: opts[0].text };
        const meta = (usage && usage.total_tokens ? "🔋" + usage.total_tokens + " tokens · " : "") + (LANG_MAP[lang] || lang);
        bar.querySelector("#wa-preview-meta").textContent = meta;
        renderPreviewOptions();
        bar.style.display = "block";
    }

    function cancelPreview() {
        pendingPreview = null;
        const bar = document.getElementById("wa-preview-bar");
        if (bar) {
            bar.style.display = "none";
            const o = bar.querySelector("#wa-preview-options");
            const m = bar.querySelector("#wa-preview-meta");
            if (o) o.innerHTML = "";
            if (m) m.textContent = "";
        }
    }

    function doSend(input) {
        const p = pendingPreview;
        if (!p) return;
        const finalText = p.target.trim();
        if (!finalText) { showToast("译文为空，未发送", true); return; }
        cancelPreview();
        setInputText(finalText);
        const cur = readInput(getInputBox());
        if (normText(cur) !== normText(finalText)) {
            const inp = getInputBox();
            console.warn("[WA翻译] 回填校验失败，输入框当前:", JSON.stringify(cur), "目标:", JSON.stringify(finalText));
            console.warn("[WA翻译] 输入框诊断:", JSON.stringify(debugEditable()));
            if (inp) console.warn("[WA翻译] 输入框 outerHTML:", inp.outerHTML.slice(0, 400));
            const diag = inp
                ? `[testid=${inp.getAttribute("data-testid")} role=${inp.getAttribute("role")}]`
                : "[未找到输入框]";
            showToast("回填失败" + diag + "；请手动把译文贴进输入框再发", true);
            return;
        }
        pendingSent.push({ zh: p.zh, target: finalText });
        if (pendingSent.length > 10) pendingSent.shift();
        setTimeout(() => submitMessage(input), 300);
        // 消息发出、WA 清空输入框后，再强制清一次预览条，防重绘残留
        setTimeout(() => cancelPreview(), 700);
    }

    function triggerSendFlow(ev) {
        const input = getInputBox();
        if (!input) { console.warn("[WA翻译] 未找到输入框", debugEditable()); return; }

        // 已有预览：本次回车用于确认发送译文
        if (pendingPreview) {
            ev.preventDefault();
            ev.stopPropagation();
            doSend(input);
            return;
        }

        const originalText = (input.innerText || input.textContent || "").trim();
        if (!originalText) return;
        if (!getTransEnabled()) { console.debug("[WA翻译] 总开关=关闭，放行原文"); return; }
        const setting = getChatSetting(getCurrentChatId());
        if (setting.sendTo === "off") { console.debug("[WA翻译] 本好友翻译=关闭，放行原文"); return; }
        if (sending) { ev.preventDefault(); ev.stopPropagation(); return; } // 翻译中，避免重复回车把原文发出

        ev.preventDefault();
        ev.stopPropagation();
        sending = true;
        (async () => {
            try {
                const r = await translateWithVariants(originalText, setting.sendTo);
                showPreview(originalText, r.options, setting.sendTo, r.usage);
            } catch (e) {
                console.error("发送翻译失败", e);
                showToast("翻译失败：" + errMsg(e), true);
            } finally {
                sending = false;
            }
        })();
    }

    function hookSend() {
        document.addEventListener("keydown", (ev) => {
            if (ev.key === "Escape") { cancelPreview(); return; }
            if (ev.key !== "Enter" || ev.shiftKey) return;
            if (suppressEnter) { suppressEnter = false; return; } // 合成事件放行
            triggerSendFlow(ev);
        }, true);

        // 同时拦截绿色发送按钮点击
        document.addEventListener("click", (ev) => {
            if (suppressClick) { suppressClick = false; return; } // 合成点击放行
            const t = ev.target;
            if (!t || !t.closest) return;
            if (t.closest("button[data-testid='compose-btn-send'], [data-testid='send'], button[aria-label*='Send'], button[aria-label*='发送'], [data-icon='send']")) {
                triggerSendFlow(ev);
            }
        }, true);
    }

    // ---------- 常驻嵌入面板（右侧独立列，左缘可拖拽调宽） ----------
    function buildPanel() {
        if (document.getElementById("wa-panel-popup")) return;

        let panelW = parseInt(GM_getValue("wa_panel_width", "252"), 10) || 252;
        panelW = Math.min(420, Math.max(200, panelW));
        document.documentElement.style.setProperty("--wa-panel-w", panelW + "px");

        const popup = document.createElement("div");
        popup.id = "wa-panel-popup";
        popup.style.cssText = `position:fixed;right:0;top:0;bottom:0;width:${panelW}px;height:auto;background:#fff;border-left:1px solid #e0e0e0;z-index:999998;overflow-y:auto;font-size:13px;display:block;`;
        popup.innerHTML = `
            <div id="wa-panel-grip" title="拖拽调整宽度"></div>
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 12px 6px;">
                <span style="font-weight:bold;font-size:14px;">WA 翻译面板</span>
            </div>

            <div style="padding:8px 12px;border-top:1px solid #f0f0f0;display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:13px;">启用发送翻译（总开关）</span>
                <input id="wa-trans-enabled" type="checkbox" />
            </div>

            <div style="padding:8px 12px;border-top:1px solid #f0f0f0;">
                <div style="color:#888;font-size:12px;margin-bottom:6px;">发送语言（当前好友，独立保存）</div>
                <select id="wa-trans-select" style="width:100%;padding:5px;"></select>
            </div>

            <div style="padding:8px 12px;border-top:1px solid #f0f0f0;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                    <span style="color:#888;font-size:12px;">代理（host:port）</span>
                    <label style="font-size:12px;display:flex;align-items:center;gap:4px;"><input id="wa-proxy-enabled" type="checkbox" /> 启用</label>
                </div>
                <input id="wa-proxy-input" type="text" placeholder="如 127.0.0.1:7897" style="width:100%;padding:5px;box-sizing:border-box;" />
            </div>

            <div style="padding:8px 12px;border-top:1px solid #f0f0f0;">
                <div style="color:#888;font-size:12px;margin-bottom:6px;">API Key</div>
                <button id="wa-set-key-btn" style="width:100%;padding:5px;">修改 API Key</button>
            </div>

            <div style="padding:8px 12px;border-top:1px solid #f0f0f0;">
                <div style="color:#888;font-size:12px;margin-bottom:6px;">检测版本</div>
                <div style="display:flex;gap:8px;align-items:center;">
                    <span>本地 v${VERSION}</span>
                    <span id="wa-ver-remote" style="margin-left:auto;color:#1a73e8;cursor:pointer;text-decoration:underline;font-size:12px;" title="点击检查更新">远程检测中…</span>
                </div>
            </div>

            <div style="padding:8px 12px 12px;border-top:1px solid #f0f0f0;">
                <div style="color:#888;font-size:12px;margin-bottom:6px;">口语选译：输入中文短句，挑一个你要的说法，自动记住</div>
                <div style="display:flex;gap:6px;">
                    <input id="wa-pick-input" type="text" placeholder="如：好了吗 / 在吗" style="flex:1;padding:5px;box-sizing:border-box;" />
                    <button id="wa-pick-btn" style="flex:none;padding:5px 10px;">给说法</button>
                </div>
                <div id="wa-pick-options" style="margin-top:8px;display:flex;flex-direction:column;gap:6px;"></div>
                <div id="wa-locked-list" style="margin-top:8px;display:flex;flex-direction:column;gap:6px;"></div>
            </div>
        `;

        document.body.appendChild(popup);

        // 左缘拖拽调整面板宽度
        const grip = popup.querySelector("#wa-panel-grip");
        grip.addEventListener("mousedown", (e) => {
            e.preventDefault();
            const startX = e.clientX, startW = panelW;
            const onMove = (ev) => {
                let w = startW + (startX - ev.clientX);
                w = Math.min(420, Math.max(200, w));
                panelW = w;
                popup.style.width = w + "px";
                document.documentElement.style.setProperty("--wa-panel-w", w + "px");
            };
            const onUp = () => {
                document.removeEventListener("mousemove", onMove);
                document.removeEventListener("mouseup", onUp);
                GM_setValue("wa_panel_width", panelW);
            };
            document.addEventListener("mousemove", onMove);
            document.addEventListener("mouseup", onUp);
        });

        // 语言下拉
        const sel = popup.querySelector("#wa-trans-select");
        Object.entries(LANG_MAP).forEach(([val, name]) => {
            const opt = document.createElement("option");
            opt.value = val;
            opt.innerText = name;
            sel.appendChild(opt);
        });
        function refreshSel() { sel.value = getChatSetting(getCurrentChatId()).sendTo; }
        sel.onchange = () => { setChatSetting(getCurrentChatId(), sel.value); renderPickPanel(popup); };
        document.getElementById("wa-ver-remote").onclick = checkVersion;
        popup.querySelector("#wa-set-key-btn").onclick = () => promptKey();

        // 总开关
        const transEnabled = popup.querySelector("#wa-trans-enabled");
        transEnabled.checked = getTransEnabled();
        transEnabled.onchange = () => setTransEnabled(transEnabled.checked);

        // 代理输入 + 启用开关
        const proxyInput = popup.querySelector("#wa-proxy-input");
        proxyInput.value = getProxyStr();
        proxyInput.onchange = () => saveProxyStr(proxyInput.value);
        const proxyEnabled = popup.querySelector("#wa-proxy-enabled");
        proxyEnabled.checked = getProxyEnabled();
        proxyEnabled.onchange = () => setProxyEnabled(proxyEnabled.checked);

        // 口语选译面板
        renderPickPanel(popup);

        // 切换聊天时刷新语言下拉
        const headerObs = new MutationObserver(() => refreshSel());
        headerObs.observe(document.body, { childList: true, subtree: true });
        refreshSel();
    }

    function renderPickPanel(popup) {
        const input = popup.querySelector("#wa-pick-input");
        const btn = popup.querySelector("#wa-pick-btn");
        const optBox = popup.querySelector("#wa-pick-options");
        const lockBox = popup.querySelector("#wa-locked-list");
        const currentLang = () => getChatSetting(getCurrentChatId()).sendTo;

        function refreshLocked() {
            lockBox.innerHTML = "";
            const lang = currentLang();
            const o = getLocked();
            const entries = o[lang] ? Object.entries(o[lang]) : [];
            if (!entries.length) {
                const empty = document.createElement("div");
                empty.style.cssText = "color:#aaa;font-size:12px;";
                empty.textContent = "还没有记住的说法";
                lockBox.appendChild(empty);
                return;
            }
            entries.forEach(([zh, v]) => {
                const row = document.createElement("div");
                row.style.cssText = "display:flex;gap:6px;align-items:flex-start;";
                const lab = document.createElement("button");
                lab.style.cssText = "flex:1;text-align:left;padding:6px 8px;border:1px solid #ddd;border-radius:6px;background:#f7f7f7;cursor:default;line-height:1.3;";
                lab.innerHTML = escapeHtml(zh) + ' <span style="color:#888;font-size:12px;">→ ' + escapeHtml(v.text) + (v.note ? "（" + escapeHtml(v.note) + "）" : "") + "</span>";
                const del = document.createElement("button");
                del.textContent = "✕";
                del.title = "删除这条记忆";
                del.style.cssText = "flex:none;padding:6px 8px;border:1px solid #ddd;border-radius:6px;background:#fff;cursor:pointer;";
                del.onclick = () => { removeLockedPhrase(lang, zh); refreshLocked(); };
                row.appendChild(lab);
                row.appendChild(del);
                lockBox.appendChild(row);
            });
        }

        btn.onclick = async () => {
            const zh = input.value.trim();
            if (!zh) return;
            const lang = currentLang();
            if (lang === "off") { showToast("请先在上方选择发送语言", true); return; }
            optBox.innerHTML = "";
            const loading = document.createElement("div");
            loading.style.cssText = "color:#888;font-size:12px;";
            loading.textContent = "生成中…";
            optBox.appendChild(loading);
            try {
                const { variants } = await fetchVariants(zh, lang);
                optBox.innerHTML = "";
                if (!variants.length) { showToast("没生成候选，请重试", true); return; }
                variants.forEach(v => {
                    const b = document.createElement("button");
                    b.style.cssText = "text-align:left;padding:6px 8px;border:1px solid #ddd;border-radius:6px;background:#f7f7f7;cursor:pointer;line-height:1.3;";
                    b.innerHTML = escapeHtml(v.text) + (v.note ? '<div style="color:#888;font-size:12px;">' + escapeHtml(v.note) + "</div>" : "");
                    b.onclick = () => {
                        setLockedPhrase(lang, zh, v.text, v.note);
                        showToast("已记住：" + v.text);
                        optBox.innerHTML = "";
                        input.value = "";
                        refreshLocked();
                    };
                    optBox.appendChild(b);
                });
            } catch (e) {
                optBox.innerHTML = "";
                showToast("生成失败：" + errMsg(e), true);
            }
        };
        input.onkeydown = (ev) => { if (ev.key === "Enter") { ev.preventDefault(); btn.click(); } };

        refreshLocked();
    }

    // ---------- 启动 ----------
    function injectLayoutCSS() {
        if (document.getElementById("wa-layout-css")) return;
        const st = document.createElement("style");
        st.id = "wa-layout-css";
        st.textContent = `
            :root { --wa-panel-w: 252px; }
            body { background-color: #075e54 !important; background-image: none !important; }
            #main { margin-right: var(--wa-panel-w) !important; }
            #wa-panel-popup { right: 0 !important; left: auto !important; }
            #wa-panel-grip { position: absolute; left: -3px; top: 0; bottom: 0; width: 6px; cursor: col-resize; z-index: 10; }
            #wa-panel-grip:hover, #wa-panel-grip:active { background: #1a73e8; }
            #wa-pane-grip { position: fixed; top: 0; bottom: 0; width: 6px; z-index: 999997; }
            #wa-pane-grip-handle { position: absolute; left: 1px; top: 50%; transform: translateY(-50%); width: 4px; height: 52px; border-radius: 3px; background: #c7c7c7; cursor: col-resize; }
            #wa-pane-grip-handle:hover, #wa-pane-grip-handle:active { background: #1a73e8; }
        `;
        document.documentElement.appendChild(st);
    }

    // 左侧整列（标题 + 搜索 + 会话列表 + 底部按钮）右缘拖拽调宽
    function getSideRoot() {
        const side = document.querySelector("#side");
        const full = document.querySelector('[data-testid="drawer-fullscreen"]');
        if (full && side) {
            for (const el of full.children) {
                if (el.contains(side)) return el;
            }
        }
        if (side && side.parentElement) return side.parentElement;
        const h = document.querySelector('header[data-testid="chatlist-header"]');
        return h ? h.parentElement : null;
    }

    function getChatCol() {
        const full = document.querySelector('[data-testid="drawer-fullscreen"]');
        const side = getSideRoot();
        if (!full) return null;
        for (const el of full.children) {
            if (el !== side && el.getBoundingClientRect().width > 200) return el;
        }
        return null;
    }

    // 去掉列之间的 1px 分隔边框；聊天列背景透明，露出 body 深绿底色
    function fixChrome() {
        const full = document.querySelector('[data-testid="drawer-fullscreen"]');
        if (full) {
            for (const el of full.children) {
                el.style.borderLeft = "none";
                el.style.borderRight = "none";
            }
        }
        const chat = getChatCol();
        if (chat) chat.style.background = "transparent";
    }

    let paneGrip = null, paneHandle = null, paneRoot = null, paneRootW = 0;

    const PANE_MIN = 65, PANE_MAX = 460;

    function applyPaneWidth(w) {
        if (!paneRoot) return;
        paneRoot.style.flexGrow = "0";
        paneRoot.style.flexShrink = "0";
        paneRoot.style.flexBasis = "auto";
        paneRoot.style.width = w + "px";
    }

    function placePaneGrip() {
        if (!paneGrip || !paneRoot) return;
        const r = paneRoot.getBoundingClientRect();
        paneGrip.style.left = (r.right - 3) + "px";
    }

    function onPaneDown(e) {
        e.preventDefault();
        e.stopPropagation();
        paneRoot = getSideRoot(); // 拖拽前刷新最新左列
        const startX = e.clientX, startW = paneRootW;
        const onMove = (ev) => {
            let w = startW + (ev.clientX - startX);
            w = Math.min(PANE_MAX, Math.max(PANE_MIN, w));
            paneRootW = w;
            applyPaneWidth(w);
            placePaneGrip();
        };
        const onUp = () => {
            document.removeEventListener("mousemove", onMove);
            document.removeEventListener("mouseup", onUp);
            GM_setValue("wa_sideroot_width", paneRootW);
        };
        document.addEventListener("mousemove", onMove);
        document.addEventListener("mouseup", onUp);
    }

    function buildPaneGrip() {
        const root = getSideRoot();
        if (!root) return;
        paneRoot = root;

        const saved = GM_getValue("wa_sideroot_width", "");
        paneRootW = saved ? parseInt(saved, 10) : Math.round(root.getBoundingClientRect().width);
        paneRootW = Math.min(PANE_MAX, Math.max(PANE_MIN, paneRootW));
        if (saved) applyPaneWidth(paneRootW);

        if (!paneGrip) {
            paneGrip = document.createElement("div");
            paneGrip.id = "wa-pane-grip";
            paneHandle = document.createElement("div");
            paneHandle.id = "wa-pane-grip-handle";
            paneGrip.appendChild(paneHandle);
            document.body.appendChild(paneGrip);
            paneHandle.addEventListener("mousedown", onPaneDown);
            window.addEventListener("resize", placePaneGrip);
        }
        placePaneGrip();
    }

    function boot() {
        injectLayoutCSS();
        if (!getApiKey()) promptKey();
        buildPanel();
        buildPaneGrip();
        fixChrome();
        checkVersion();
        showUpgradeToastIfNeeded();
        hookSend();
        observeMessages();
        // WA 布局晚于脚本就绪，延时多次校正把手位置与边框/背景
        [400, 1000, 1800].forEach((t) => setTimeout(() => { placePaneGrip(); fixChrome(); }, t));
        console.log("✅ WA 双向翻译面板 v" + VERSION + " 加载完毕");
    }

    // 防止 WA 重绘把常驻面板抹掉
    const keepAlive = new MutationObserver(() => {
        if (!document.getElementById("wa-panel-popup")) buildPanel();
        buildPaneGrip();
        fixChrome();
    });

    setTimeout(() => {
        boot();
        keepAlive.observe(document.body, { childList: true, subtree: true });
    }, 2500);
})();
