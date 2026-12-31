# 油猴脚本集合（gsc-cloudflare-zh）

本仓库存放自用油猴（Tampermonkey）脚本本体与配套词表；换电脑后可从汇总安装页逐条安装。

## Chrome 扩展版（可选）

`maple-replacer-ext/` 是同一功能的扩展版，有自己的设置页（`options.html`）：表格填「查找内容 / 修改内容 / 备注」，保存即生效。打包好的 `maple-replacer-ext.zip` 下载解压后，在 `chrome://extensions/` 开开发者模式 →「加载已解压的扩展程序」选文件夹。规则存在 `chrome.storage.local`，与油猴版互不影响。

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
| `web-text-replace.user.js` | 默认 maplerelay.com，可在设置页自己加网站 | 网页内容修改：设置页表格填「查找内容 / 修改内容 / 备注」保存即时生效；「适用网站」列表可自行增删（`*.abc.com` 支持子域名），菜单有「把当前网站加入适用列表」一键加；设置页在**新标签**打开、有「← 返回原来的页面」；新增**区间算式**（查找 `0.01~0.99` + 修改 `+1.00`，区间内数字自动重算，可带 `$` 只改带符号的）；v1.9.0 面板拆成「改数字 / 改图片·地址栏」两个页签（不再有下半截被挤没了的问题），选图时所有图片描虚线、鼠标十字、顶部提示条，背景图也能选能换；v1.8.0 起面板去掉「常用金额」和已保存规则列表，改为**图片替换**（面板点「选图」直接在页面上点那张图，或设置页按图片地址逐条配）和**虚拟地址栏**（页面顶部画一条自己写的网址，纯显示/截图用，真地址栏改不了）；菜单里有「全屏显示」隐藏地址栏；页面打开即完成替换不闪原文；左下角是站点 logo 图标按钮（无文字）；反调试旁路照旧；数字按边界匹配；规则与网站列表存在篡改猴里，所有网站共用 |
| `dayu-gsc-cf-translate.user.js` | search.google.com / *.dash.cloudflare.com | 后台语言助手：GSC 用 `hl=zh-CN` 参数切换官方中文/原文（状态本地记忆）；Cloudflare 一键跳转 Profile 语言页并定位下拉；不做词典替换 |
| `github-chinese.user.js` | github.com / gist / status / skills | 第三方开源（GPL-3.0，原作者 沙漠之子 maboloshi）；词库与更新走 greasyfork 源，本仓库仅备份 |
| `gemini-translate.user.js` | gemini.google.com / designer.microsoft.com | AI中文化插件：Gemini + Microsoft Designer 菜单/按钮/提示中文化；按站点拉 `gemini-dict.json` / `designer-dict.json`；默认关闭，按钮切换 |
| `gemini-dict.json` | — | Gemini 中文化远程词表 |
| `designer-dict.json` | — | Microsoft Designer 中文化远程词表 |

## Chrome 扩展版（可选）

`maple-replacer-ext/` 是同一功能的扩展版，有自己的设置页（`options.html`）：表格填「查找内容 / 修改内容 / 备注」，保存即生效。打包好的 `maple-replacer-ext.zip` 下载解压后，在 `chrome://extensions/` 开开发者模式 →「加载已解压的扩展程序」选文件夹。规则存在 `chrome.storage.local`，与油猴版互不影响。

## 安装

1. 浏览器装 Tampermonkey（篡改猴）。
2. 打开上面的安装页，逐条点「安装」；已装过的，重新点对应 raw 链接即可更新。

## 更新机制

- **WA 翻译 / GSC-CF 语言助手**：`@updateURL`/`@downloadURL` 指向本仓库 raw，仓库推送后油猴按版本号自动检查更新；raw 有约 5 分钟 CDN 缓存。
- **GitHub 中文化**：头部 `@require` 远程加载词库、`@updateURL` 走原作者 greasyfork 源，更新以原作者发布为准。
- **本地配置**（API Key、代理、锁定说法、翻译缓存）存在油猴存储，不进仓库；换电脑后需重填，或用油猴后台导出 zip 备份整体迁移。

## 枫叶后台文字替换用法

**常用金额（一键）**：面板顶部「常用金额」区，每条显示 `原文 → 改成`，下面一行是这个金额的备注；点「套用」立刻改到页面上并保存。备注点「改备注」可自己写。

要加新金额，改脚本头部 `PRESET` 数组，一行一条、逗号分隔即可，条数不限：

```js
const PRESET = [
  { from: '83.60',  to: '138.00', note: '套餐总价改展示价' },
  { from: '-¥4.40', to: '0.00',   note: '优惠金额改零（整串替换）' },
  // { from: '599.99', to: '59.99', note: '半年付' },
];
```

纯数字（83.60）走数字边界匹配，不会命中 183.60；带符号的（-¥4.40）按整串文字匹配，`-¥` 会一起被替换掉，想保留符号就把改成写成 `-¥0.00`。

**临时改某个数字（逐条）**：

1. 面板里输入要改的数字（44 / 44.1 / 34.3）→「查找」，列出页面所有含它的位置，带前后文。
2. 鼠标悬停某条，页面会红框高亮并滚到该位置；点「改这条」填新值，只改这一处。
3. 「全部替换」把页面上所有同值一次改掉；「清空规则」还原并刷新。

匹配规则：

- 纯数字/小数按数字边界匹配，改 44 不会动到 144、44.1、34.35；改 44.1 不会动到 144.1、44.10。
- 定位改的规则按元素 CSS 路径锁定（面板里标「定位」），路径失效则退回全局同值替换（标「全局」）。
- 站点顶部公告走 `/api/v1/user/notice/fetch` 动态下发，后台改了公告文案时旧规则匹配不上，需重新搜一次。

## 已知限制（GSC/CF 语言助手）
- GSC 靠 `hl=zh-CN` URL 参数切换语言，开关切换会刷新页面；关闭后回退账号/浏览器默认语言。
- Cloudflare 语言偏好存在账户后端，脚本只负责跳转 Profile 页并定位下拉，最终语言由你手动在下拉里选择。
- CF Profile 页的下拉组件为动态渲染，自动定位/展开尽力而为；定位不到时按提示手动找 Language Preference 区块即可。
