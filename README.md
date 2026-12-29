# 油猴脚本集合（gsc-cloudflare-zh）

本仓库存放自用油猴（Tampermonkey）脚本本体与配套词表；换电脑后可从汇总安装页逐条安装。

## 安装页

浏览器打开汇总页，点「安装」按钮，油猴会弹出确认：

```
https://htmlpreview.github.io/?https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/install.html
```

> raw 链接在浏览器直接打开可能显示源码；安装按钮由油猴接管。也可直接复制对应 `.user.js` 内容到油猴「新建脚本」保存。

## 脚本清单

| 文件 | 适用站点 | 说明 |
|---|---|---|
| `wa-translate.user.js` | web.whatsapp.com | WA 双向翻译：收消息译中文，发送前译外文；面板配语言/代理/锁定说法；Key 本地保存 |
| `maplerelay-text-tool.user.js` | maplerelay.com | 枫叶后台：解除 disable-devtool 反调试（F12/右键可用）；左下角规则面板自填「原文→改成」，数字按边界匹配（44 不误伤 144 / 44.1 / 34.35）；规则存本地 |
| `dayu-gsc-cf-translate.user.js` | search.google.com / *.dash.cloudflare.com | 后台语言助手：GSC 用 `hl=zh-CN` 参数切换官方中文/原文（状态本地记忆）；Cloudflare 一键跳转 Profile 语言页并定位下拉；不做词典替换 |
| `github-chinese.user.js` | github.com / gist / status / skills | 第三方开源（GPL-3.0，原作者 沙漠之子 maboloshi）；词库与更新走 greasyfork 源，本仓库仅备份 |
| `gemini-translate.user.js` | gemini.google.com / designer.microsoft.com | AI中文化插件：Gemini + Microsoft Designer 菜单/按钮/提示中文化；按站点拉 `gemini-dict.json` / `designer-dict.json`；默认关闭，按钮切换 |
| `gemini-dict.json` | — | Gemini 中文化远程词表 |
| `designer-dict.json` | — | Microsoft Designer 中文化远程词表 |

## 安装

1. 浏览器装 Tampermonkey（篡改猴）。
2. 打开上面的安装页，逐条点「安装」；已装过的，重新点对应 raw 链接即可更新。

## 更新机制

- **WA 翻译 / GSC-CF 语言助手**：`@updateURL`/`@downloadURL` 指向本仓库 raw，仓库推送后油猴按版本号自动检查更新；raw 有约 5 分钟 CDN 缓存。
- **GitHub 中文化**：头部 `@require` 远程加载词库、`@updateURL` 走原作者 greasyfork 源，更新以原作者发布为准。
- **本地配置**（API Key、代理、锁定说法、翻译缓存）存在油猴存储，不进仓库；换电脑后需重填，或用油猴后台导出 zip 备份整体迁移。

## 枫叶后台文字替换用法

1. 装好后打开 maplerelay.com，左下角出现「文字替换」按钮，点开规则面板。
2. 「＋ 添加一行」手填原文与改成；或点「点页面拾取」，到页面上点那段文字，原文自动进表，再填改成。
3. 「保存并应用」即时生效并存本地，刷新后自动套用；「清空」还原原文。

匹配规则：

- 纯数字/小数（44、44.1、34.3）按数字边界匹配，改 44 不会动到 144、44.1、34.35。
- 其他文字按包含匹配；勾「整段」则该文本整段等于原文才替换。
- 站点顶部公告走 `/api/v1/user/notice/fetch` 动态下发，后台改了公告文案时旧规则匹配不上，需重新拾取。

## 已知限制（GSC/CF 语言助手）
- GSC 靠 `hl=zh-CN` URL 参数切换语言，开关切换会刷新页面；关闭后回退账号/浏览器默认语言。
- Cloudflare 语言偏好存在账户后端，脚本只负责跳转 Profile 页并定位下拉，最终语言由你手动在下拉里选择。
- CF Profile 页的下拉组件为动态渲染，自动定位/展开尽力而为；定位不到时按提示手动找 Language Preference 区块即可。
