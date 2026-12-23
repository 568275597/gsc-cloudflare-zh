# GSC + Cloudflare 后台菜单中文化油猴脚本

在 Google Search Console（GSC）和 Cloudflare 仪表盘界面上，把英文菜单/条目在原文后附 `(中文)` 小字。本地词表对照翻译，不接任何在线翻译接口。

## 功能

- 默认关闭，右下角按钮点开才扫描；关闭开关即清除所有注入标签。
- 短词跟在原文同一行；一行放不下时整块 `(中文)` 掉到第二行，不在词中间断字。
- 切换页面 / 内容加载后自动补扫（300ms 防抖，防卡死）。
- 词表内置在脚本 `DICT` 对象里，增删条目直接改词表。

## 适用站点

- `search.google.com` / `*.google.com/search-console/*`
- `*.dash.cloudflare.com/*`

## 文件

| 文件 | 用途 |
|---|---|
| `dayu-gsc-cf-translate.user.js` | 完整油猴脚本，安装/更新用 |

## 安装

1. 浏览器装 Tampermonkey（篡改猴）。
2. 打开下面这个 raw 链接，油猴会弹出安装确认：

```
https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/dayu-gsc-cf-translate.user.js
```

3. 点安装即可。已安装过的，重新打开该链接即可更新脚本。

## 更新词表

改词表后提交并推送到 `main` 分支；已安装的脚本重新拉取 raw 链接即可拿到最新版本。

## 已知限制

- 带数字/日期/单位、且数字与英文被拆成多个节点的条目，整句对不上，暂不翻译。
- 输入框 placeholder 占位文字读不到；下拉/弹窗选项展开渲染后才会被补扫到。
- 夹在链接（`<a>`）里的文字目前跳过。
