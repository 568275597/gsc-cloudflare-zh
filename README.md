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
| `dayu-gsc-cf-translate.user.js` | search.google.com / *.dash.cloudflare.com | GSC + Cloudflare 后台保留英文、译文附右侧同色；默认关闭；关闭还原不刷新；本地 + 远程词表 |
| `github-chinese.user.js` | github.com / gist / status / skills | 第三方开源（GPL-3.0，原作者 沙漠之子 maboloshi）；词库与更新走 greasyfork 源，本仓库仅备份 |
| `gemini-translate.user.js` | gemini.google.com / designer.microsoft.com | AI中文化插件：Gemini + Microsoft Designer 菜单/按钮/提示中文化；按站点拉 `gemini-dict.json` / `designer-dict.json`；默认关闭，按钮切换 |
| `dict.json` | — | GSC/CF 后台中文化远程词表 |
| `gemini-dict.json` | — | Gemini 中文化远程词表 |
| `designer-dict.json` | — | Microsoft Designer 中文化远程词表 |

## 安装

1. 浏览器装 Tampermonkey（篡改猴）。
2. 打开上面的安装页，逐条点「安装」；已装过的，重新点对应 raw 链接即可更新。

## 更新机制

- **WA 翻译 / GSC-CF 中文化**：`@updateURL`/`@downloadURL` 指向本仓库 raw，仓库推送后油猴按版本号自动检查更新；raw 有约 5 分钟 CDN 缓存。
- **GitHub 中文化**：头部 `@require` 远程加载词库、`@updateURL` 走原作者 greasyfork 源，更新以原作者发布为准。
- **本地配置**（API Key、代理、锁定说法、翻译缓存）存在油猴存储，不进仓库；换电脑后需重填，或用油猴后台导出 zip 备份整体迁移。

## 已知限制（GSC/CF 中文化）

- 带数字/日期/单位、且数字与英文被拆成多个节点的条目整句对不上，暂不翻译。
- 输入框 placeholder 读不到；下拉/弹窗选项展开渲染后才会被补扫到。
- 按钮内文字、SVG 图标跳过；输入框（contenteditable）内已输入内容不翻。
