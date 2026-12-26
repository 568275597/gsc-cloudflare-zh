// ==UserScript==
// @name         后台英文菜单中文化（GSC + Cloudflare）
// @namespace    https://github.com/568275597/gsc-cloudflare-zh
// @version      4.2.3
// @description  GSC + Cloudflare 后台中文化；英文直接替换为中文；默认关闭；点开扫描；备份原文关闭还原不刷新；长按可拖动开关；远程词表自动拉取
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

  const FALLBACK_DICT = {
  "Overview": "概览",
  "Insights": "洞察",
  "Performance": "表现",
  "URL inspection": "网址检查",
  "Indexing": "索引",
  "Pages": "网页",
  "Sitemaps": "站点地图",
  "Removals": "移除",
  "Experience": "体验",
  "Core Web Vitals": "核心网页指标",
  "HTTPS": "HTTPS",
  "Shopping": "购物",
  "Product snippets": "商品片段",
  "Security & Manual Actions": "安全与人工处置",
  "Links": "链接",
  "Achievements": "成就",
  "Settings": "设置",
  "Submit feedback": "提交反馈",
  "About Search Console": "关于搜索资源平台",
  "Privacy": "隐私",
  "Terms": "条款",
  "Full report": "完整报告",
  "Type": "类型",
  "Good": "良好",
  "Needs improvement": "待改进",
  "Poor": "较差",
  "Trend": "趋势",
  "Mobile": "移动版",
  "Desktop": "桌面端",
  "No data": "暂无数据",
  "Non HTTPS": "非 HTTPS",
  "Valid": "有效",
  "Invalid": "无效",
  "Enhancements": "增强项",
  "Learn more": "了解更多",
  "24 hours": "24 小时",
  "7 days": "7 天",
  "28 days": "28 天",
  "3 months": "3 个月",
  "More": "更多",
  "Add filter": "添加筛选",
  "Total clicks": "总点击",
  "Total impressions": "总展现",
  "Average CTR": "平均点击率",
  "Average position": "平均排名",
  "Clicks": "点击",
  "Impressions": "展现",
  "Daily": "每日",
  "Hourly": "每小时",
  "Weekly": "每周",
  "Monthly": "每月",
  "Got it": "知道了",
  "Open report": "打开报告",
  "QUERIES": "查询词",
  "COUNTRIES": "国家/地区",
  "DEVICES": "设备",
  "SEARCH APPEARANCE": "搜索外观",
  "DAYS": "日期",
  "Top queries": "热门查询词",
  "Page indexing": "网页索引",
  "Indexed pages": "已收录页面",
  "All known pages": "所有已知网页",
  "Not indexed": "未收录",
  "Indexed": "已收录",
  "Reason": "原因",
  "Source": "来源",
  "Validation": "验证",
  "Not Started": "未开始",
  "Website": "网站",
  "Google systems": "Google 系统",
  "Issue": "问题",
  "Add a new sitemap": "添加新站点地图",
  "SUBMIT": "提交",
  "Submitted sitemaps": "已提交的站点地图",
  "Sitemap": "站点地图",
  "Submitted": "提交时间",
  "Last read": "上次读取",
  "Status": "状态",
  "Discovered pages": "发现的网页",
  "Discovered videos": "发现的视频",
  "Unknown": "未知",
  "Couldn’t fetch": "无法抓取",
  "Sitemap could not be read": "无法读取站点地图",
  "OPEN SITEMAP": "打开站点地图",
  "Remove sitemap": "移除站点地图",
  "TEMPORARY REMOVALS": "临时撤除",
  "OUTDATED CONTENT": "过时内容",
  "SAFESEARCH FILTERING": "安全搜索过滤",
  "NEW REQUEST": "新建申请",
  "Submitted requests": "已提交的申请",
  "Requested": "申请时间",
  "External links": "外部链接",
  "Internal links": "内部链接",
  "Top linked pages": "热门被链接网页",
  "Top linking sites": "热门链接网站",
  "Top linking text": "热门链接文字",
  "MORE": "更多",
  "General settings": "通用设置",
  "Ownership verification": "归属验证",
  "Users and permissions": "用户与权限",
  "Associations": "关联",
  "Change of address": "地址变更",
  "Bulk data export": "批量数据导出",
  "AI controls": "AI 控制",
  "Search generative AI": "搜索生成式 AI",
  "Include": "纳入",
  "Crawling": "抓取",
  "Crawl stats": "抓取统计",
  "About": "关于",
  "REMOVE PROPERTY": "移除资源",
  "EXPORT": "导出",
  "SHARE": "分享",
  "Examples": "示例",
  "Last crawled": "最后抓取时间",
  "Last update:": "最后更新时间：",
  "Affected pages": "受影响页面",
  "Why pages aren’t indexed": "为什么页面未被索引",
  "In progress": "进行中",
  "Achieved": "已达成",
  "Google Search Impact": "Google 搜索影响力",
  "Last 28 days": "过去 28 天",
  "Rows per page:": "每页行数：",
  "View data about indexed pages": "查看索引页面的数据",
  "Explore your insights": "探索你的洞察",
  "Page with redirect": "带有重定向的页面",
  "Alternate page with proper canonical tag": "带有正确规范标签的备用页面",
  "Crawled - currently not indexed": "已抓取但当前未索引",
  "No clicks for this time period": "该时间段内没有点击记录",
  "Waiting for your first achievement": "等待您的第一个成就",
  "Default account": "默认账户",
  "Ask AI": "询问 AI",
  "Support": "支持",
  "Quick search…": "快速搜索…",
  "Account home": "账户主页",
  "Recents": "最近使用",
  "Domains": "域名",
  "Registrations": "注册",
  "Transfers": "转移",
  "Observability": "可观测性",
  "Build": "构建",
  "Compute": "计算",
  "Storage & databases": "存储与数据库",
  "Images & Stream": "图片与 Stream",
  "Realtime": "实时",
  "Protect & connect": "防护与连接",
  "Application security": "应用安全",
  "Zero Trust": "零信任",
  "Networking": "网络",
  "Threats & defense": "威胁与防御",
  "Monetize": "商业化",
  "Delivery & performance": "分发与性能",
  "Manage account": "管理账户",
  "View docs": "查看文档",
  "Speed up and protect your sites and apps": "加速并保护你的网站与应用",
  "Add domain": "添加域名",
  "Search by domain name…": "按域名搜索…",
  "Domain": "域名",
  "Security insights": "安全洞察",
  "Unique visitors": "独立访客",
  "Tags": "标签",
  "Active": "活跃",
  "Showing 1 - 4 of 4": "显示 1 - 4 条，共 4 条",
  "Back to Domains": "返回域名列表",
  "Add tag": "添加标签",
  "Monitor and configure how Cloudflare processes your web traffic with the services in the menu.": "通过菜单中的服务，监控并配置 Cloudflare 如何处理你的网页流量。",
  "Share site and page insights": "分享网站与页面洞察",
  "Manage setting": "管理设置",
  "24 Hours": "24 小时",
  "7 Days": "7 天",
  "30 Days": "30 天",
  "Total Requests": "总请求数",
  "Percent Cached": "缓存占比",
  "Total Data Served": "总服务数据量",
  "Data Cached": "已缓存数据量",
  "View more analytics": "查看更多分析",
  "Download data": "下载数据",
  "Quick start guide": "快速入门指南",
  "Get more out of your Free plan": "充分利用免费套餐",
  "Customize and test your configuration": "自定义并测试你的配置",
  "Monitor traffic and threats": "监控流量与威胁",
  "Get notified": "获取通知",
  "Do not show again": "不再显示",
  "DNS": "DNS",
  "DNS Setup": "DNS 设置",
  "DNS Records": "DNS 记录",
  "Domain Registration": "域名注册",
  "Registrar": "注册商",
  "Transfer": "转移",
  "Not ready": "未就绪",
  "No Workers connected": "未连接 Workers",
  "Create Worker": "创建 Worker",
  "Manage AI bot access": "管理 AI 机器人访问",
  "Enable Bot Preference Sync": "启用机器人偏好同步",
  "Quick Actions": "快速操作",
  "Precursor": "Precursor",
  "Security settings": "安全设置",
  "Markdown for Agents": "Agent 专用 Markdown",
  "About Markdown for Agents": "关于 Agent 专用 Markdown",
  "Search for Agents": "Agent 搜索",
  "Under Attack Mode": "紧急防护模式",
  "About Under Attack Mode": "关于紧急防护模式",
  "Development Mode": "开发模式",
  "About Development Mode": "关于开发模式",
  "Run speed test": "运行速度测试",
  "Configure caching": "配置缓存",
  "Active Subscriptions": "有效订阅",
  "Billing": "账单",
  "Processing": "处理中",
  "Free plan": "免费套餐",
  "Change": "更改",
  "API": "API",
  "Zone ID": "区域 ID",
  "Account ID": "账户 ID",
  "Get your API token": "获取你的 API 令牌",
  "API documentation": "API 文档",
  "Advanced Actions": "高级操作",
  "Pause Cloudflare": "暂停 Cloudflare",
  "Remove from Cloudflare": "从 Cloudflare 移除",
  "AI Crawl Control": "AI 抓取控制",
  "Agent Readiness": "Agent 就绪度",
  "Analytics": "分析",
  "Email": "邮箱",
  "SSL/TLS": "SSL/TLS",
  "OHTTP Gateway": "OHTTP 网关",
  "Security": "安全",
  "Access": "访问",
  "Speed": "速度",
  "Caching": "缓存",
  "Workers Routes": "Workers 路由",
  "Rules": "规则",
  "Error Pages": "错误页面",
  "Network": "人脉",
  "Traffic": "流量",
  "Web3": "Web3",
  "Metrics": "指标",
  "Optimization": "优化",
  "Preferences": "偏好设置",
  "Diagnostics": "诊断",
  "AI Playground": "AI 演练场",
  "WebMCP": "WebMCP",
  "Logs": "日志",
  "Traces": "追踪",
  "Export": "导出",
  "Logpush": "日志推送",
  "OpenTelemetry": "OpenTelemetry",
  "Dashboards": "仪表盘",
  "Records": "记录",
  "Email Sending": "邮件发送",
  "Email Routing": "邮件路由",
  "DMARC Management": "DMARC 管理",
  "Email Security": "邮件安全",
  "Edge Certificates": "边缘证书",
  "Client Certificates": "客户端证书",
  "Origin Server": "源站服务器",
  "Custom Hostnames": "自定义主机名",
  "Account Abuse Protection": "账户滥用保护",
  "Web assets": "Web 资源",
  "Security rules": "安全规则",
  "Observatory": "观测台",
  "Origin Analytics": "源站分析",
  "Real user monitoring": "真实用户监控",
  "Synthetic monitoring": "合成监控",
  "Smart Shield": "智能防护",
  "Configuration": "配置",
  "Cache Rules": "缓存规则",
  "Tiered Cache": "分层缓存",
  "Cache Reserve": "缓存储备",
  "Redirect Rules": "重定向规则",
  "Rule simulator": "规则模拟器",
  "Snippets": "代码片段",
  "Cloud Connector": "Cloud 连接器",
  "Page Rules": "页面规则",
  "Argo Smart Routing": "Argo 智能路由",
  "Load Balancing": "负载均衡",
  "Load Balancing Analytics": "负载均衡分析",
  "Health Checks": "健康检查",
  "Waiting Room": "等候室",
  "Search settings, descriptions, or detection tools": "搜索设置、描述或检测工具",
  "Filter by groups": "按分组筛选",
  "API abuse": "API 滥用",
  "8 settings": "8 项设置",
  "Name": "名称",
  "Configurations": "配置项",
  "Create certificate": "创建证书",
  "Cloudflare managed ruleset": "Cloudflare 托管规则集",
  "View ruleset": "查看规则集",
  "Web application exploits": "Web 应用漏洞利用",
  "DDoS attacks": "DDoS 攻击",
  "Bot traffic": "机器人流量",
  "Custom failthrough rules": "自定义故障穿透规则",
  "Create custom failthrough rule": "创建自定义故障穿透规则",
  "Endpoint Labels": "端点标签",
  "Manage labels": "管理标签",
  "mTLS rules": "mTLS 规则",
  "On by default": "默认开启",
  "Create mTLS custom rule": "创建 mTLS 自定义规则",
  "Show all 8 settings in API abuse": "展开 API 滥用的全部 8 项设置",
  "6 settings": "6 项设置",
  "AI Crawler and Agent access policies": "AI 爬虫与 Agent 访问策略",
  "AI Labyrinth": "AI 迷宫",
  "Bot fight mode": "机器人防护模式",
  "Challenge passage": "挑战通行时长",
  "Client side abuse": "客户端滥用",
  "3 settings": "3 项设置",
  "Continuous script monitoring": "持续脚本监控",
  "Global": "全局",
  "Email Address Obfuscation": "邮箱地址混淆",
  "Create configuration rule": "创建配置规则",
  "Hotlink Protection": "防盗链保护",
  "13 settings": "13 项设置",
  "Browser integrity check": "浏览器完整性检查",
  "HTTP DDoS attack protection": "HTTP DDoS 攻击防护",
  "Always active": "始终开启",
  "Configure overrides": "配置覆盖规则",
  "Show all 13 settings in DDoS attacks": "展开 DDoS 攻击的全部 13 项设置",
  "Fraud": "欺诈",
  "1 setting": "1 项设置",
  "Leaked credentials detection": "泄露凭据检测",
  "Create custom rule": "创建自定义规则",
  "IP access rules": "IP 访问规则",
  "Create IP access custom rule": "创建 IP 访问自定义规则",
  "IP lists": "IP 列表",
  "Go to IP lists": "前往 IP 列表",
  "Rate limit authentication requests": "认证请求速率限制",
  "Create authentication request rate limit rule": "创建认证请求速率限制规则",
  "Replace insecure JavaScript libraries": "替换不安全的 JavaScript 库",
  "9 settings": "9 项设置",
  "Show all 9 settings in Web application exploits": "展开 Web 应用漏洞利用的全部 9 项设置",
  "Off": "关闭",
  "Speed settings": "速度设置",
  "Recommendations": "推荐设置",
  "Recommended": "推荐",
  "Measurement": "测量",
  "Image Optimization": "图像优化",
  "Content Optimization": "内容优化",
  "Protocol Optimization": "协议优化",
  "Recommended site settings": "推荐网站设置",
  "Recommended settings are enabled": "推荐设置已启用",
  "Upgrade your plan to access all the recommended features.": "升级您的计划以访问所有推荐功能。",
  "Upgrade to Pro": "升级到 Pro 版",
  "Web analytics using real user measurement (RUM)": "使用真实用户测量(RUM)的网络分析",
  "Enabled": "已启用",
  "Manage": "管理",
  "Image Transformations": "图像转换",
  "Disabled": "已禁用",
  "Polish": "Polish 图片优化",
  "See Polish benefits": "查看 Polish 优势",
  "Speed Brain": "Speed Brain 加速",
  "Cloudflare Fonts": "Cloudflare 字体",
  "Early Hints": "早期提示",
  "Smart Hints": "智能提示",
  "Sign up": "注册",
  "Rocket Loader™": "Rocket Loader 脚本加载",
  "Automatic Platform Optimization for WordPress": "WordPress 自动平台优化",
  "Purchase": "购买",
  "Install WordPress Plugin": "安装 WordPress 插件",
  "Prefetch URLs": "预取 URL",
  "Upgrade to Enterprise": "升级到企业版",
  "Shared Dictionary Compression": "共享字典压缩",
  "HTTP/2": "HTTP/2",
  "HTTP/2 to Origin": "HTTP/2 到源站",
  "HTTP/3 (with QUIC)": "HTTP/3（带 QUIC）",
  "Enhanced HTTP/2 Prioritization": "增强型 HTTP/2 优先级",
  "0-RTT Connection Resumption": "零往返时间连接恢复",
  "Always Use HTTPS": "始终使用 HTTPS",
  "TLS 1.3": "TLS 1.3",
  "Documentation": "文档",
  "Purge Cache": "清除缓存",
  "Custom Purge": "自定义清除",
  "Purge Everything": "清除所有内容",
  "Invalidate Cache": "标记缓存失效",
  "Custom Invalidation": "自定义无效化",
  "Invalidate Everything": "清除全部缓存",
  "Caching Level": "缓存级别",
  "Standard": "标准",
  "Browser Cache TTL": "浏览器缓存 TTL",
  "4 hours": "4 小时",
  "Cancel": "取消",
  "Purge": "清除",
  "Invalidate": "无效化",
  "Confirm purge everything": "确认清除所有内容",
  "Purge all cached files. Purging your cache may slow your website temporarily.": "清除所有缓存文件；清除缓存可能会暂时减慢您的网站速度。",
  "Purge by:": "清除依据：",
  "URL": "URL",
  "Hostname": "主机名",
  "Tag": "标签",
  "Prefix": "前缀",
  "Purge cached files by URL, hostname, tag, prefix, or purge everything to fetch fresh content from your origin.": "通过 URL、主机名、标签、前缀或清除所有内容来清除缓存文件，以从源获取最新内容。",
  "Select content by:": "选择内容方式：",
  "Invalidate all cached content?": "清除所有缓存内容？",
  "Mark all cached content as stale. Cloudflare will check for updates when it is requested. Stale content may still be served according to your cache settings.": "将所有缓存内容标记为过期；Cloudflare 将在请求时检查更新，根据您的缓存设置，过期内容仍可能被提供。",
  "Configure": "配置",
  "CSAM Scanning Tool": "CSAM 扫描工具",
  "Crawler Hints": "爬虫提示",
  "Always Online™": "始终在线™",
  "Enable Query String Sort": "启用查询字符串排序",
  "Requires an Enterprise plan": "需要企业计划",
  "Get insights into your site’s Search performance": "了解本站搜索表现。",
  "Not enough usage data in the last 90 days for this device type.": "近 90 天该设备类型的使用数据不足。",
  "Find helpful information on improving your site’s performance in Google’s Search Engine Optimization (SEO) Starter Guide": "查看《搜索引擎优化(SEO)入门指南》，了解如何提升本站表现。",
  "Explore your property’s performance on Google Search, including impressions, position, CTR, and top query strings.": "查看资源在 Google 搜索中的表现，包括展现、排名、点击率及热门查询词。",
  "Pages that aren’t indexed can’t be served on Google": "未收录网页不会在 Google 上展示。",
  "Track progress and celebrate happy moments in your site’s journey. Learn more and get tips": "跟踪进度并庆祝网站旅程中的快乐时刻。了解更多并获取提示",
  "Reach 5 clicks from Google Search in 28 days": "在 28 天内从 Google 搜索获得 5 次点击",
  "These pages can be served on Google": "这些页面可以在 Google 上提供服务",
  "Cache updates are no longer available. You can still request snippet updates.": "缓存更新已不可用；您仍可请求片段更新。",
  "Control how different types of automation can access your site.": "控制不同类型的自动化程序访问你的网站的方式。",
  "AI Labyrinth modifies your web pages by adding nofollow links that contain AI-generated content to disrupt bots ignoring crawling standards. The nofollow links added do not alter the contents of your web pages and are only visible to bots.": "AI 迷宫通过添加含 AI 生成内容的 nofollow 链接，干扰无视抓取规范的机器人；所添加的 nofollow 链接不会改变网页内容，仅对机器人可见。",
  "Detect and challenges bot traffic on your domain.": "检测并对你域名上的机器人流量发起挑战验证。",
  "Specify the length of time that a visitor, who has successfully completed a Challenge (Non-Interactive Challenge, Managed Challenge, or Interactive Challenge), can access your website. When the configured timeout expires, the visitor will be issued a new challenge. Challenge Passage does not apply to Rate Limiting.": "设置成功完成挑战（非互动式挑战、托管挑战或互动式挑战）的访客可访问网站的时长。达到设定超时时间后，访客将收到新的挑战；挑战通行时长不适用于速率限制。",
  "Issue new client certificates and manage existing ones in client certificates. Client certificates can be used to enforce mutual Transport Layer Security (mTLS) encryption.": "在客户端证书中签发新证书并管理已有证书；客户端证书可用于强制启用双向传输层安全(mTLS)加密。",
  "Created and maintained by Cloudflare, this ruleset provides fast and effective protection for all your applications. Cloudflare recommends that you enable the rules whose tags correspond to your technology stack.": "此规则集由 Cloudflare 创建并维护，可为您的所有应用提供快速有效的防护；建议启用标签与您技术栈对应的规则。",
  "Take action against requests to endpoints that are not saved under the web assets dashboard. Using failthrough detections can protect you against legacy or zombie endpoints that you may be unaware of.": "针对未保存在 Web 资源仪表板下的端点请求采取措施；借助故障穿透检测，可防范你可能未察觉的遗留或僵尸端点。",
  "Label endpoints to organize them by use case.": "为端点添加标签，按使用场景进行归类。",
  "Mitigate requests without a valid known client SSL/TLS certificate.": "拦截缺少有效、已知客户端 SSL/TLS 证书的请求。",
  "You must have one or more client certificates to use mTLS rules.": "要使用 mTLS 规则，必须先持有一张或多张客户端证书。",
  "Build and deploy an application on Cloudflare’s global network, or connect an existing Worker to this domain.": "在 Cloudflare 全球网络上构建并部署应用，或将已有 Worker 连接到此域名。",
  "Bot Preference Sync prepends your robots.txt with your configured Cloudflare settings.": "机器人偏好同步会按你配置的 Cloudflare 设置，在 robots.txt 开头追加相关规则。",
  "Automatically detects and monitors changes to JavaScript files on your website. Use continuous script monitoring to identify potentially malicious or unexpected modifications, such as injected malware or skimming scripts.": "自动检测并监控网站上 JavaScript 文件的变动；借助持续脚本监控，识别潜在恶意或意外的改动，如注入的恶意软件或刷单脚本。",
  "Display obfuscated email addresses on your website to prevent harvesting by bots and spammers, without visible changes to the address for human visitors.": "在网站上展示混淆后的邮箱地址，防止机器人和垃圾邮件采集者抓取，同时对真人访客不改变地址的可见形式。",
  "Protect your images from off-site linking.": "保护你的图片，防止站外盗链。",
  "Evaluate HTTP headers from your visitor’s browser for threats. If a threat is found a block page will be delivered.": "评估访客浏览器发来的 HTTP 请求头以排查威胁；一旦发现威胁，将向其返回拦截页面。",
  "Ruleset managed by Cloudflare that automatically mitigates HTTP-based DDoS attacks. HTTP DDoS attack protection is always enabled. To customize the ruleset behavior, create a DDoS override.": "由 Cloudflare 管理的规则集，自动缓解基于 HTTP 的 DDoS 攻击；HTTP DDoS 防护始终开启。如需自定义规则集行为，可创建 DDoS 覆盖规则。",
  "Limit authentication requests that make use of leaked password.": "对使用已泄露密码的认证请求进行限流。",
  "Precursor evaluates visitor sessions for automation. Monitor collects signals; Arm affects bot scores and clearance. Interstitial settings protect the current request with an interstitial challenge or subsequent requests in the background. Create Interstitial rules to customize settings per hostname.": "Precursor 评估访客会话是否为自动化程序：Monitor 采集信号，Arm 影响机器人评分与放行；插屏设置可通过插屏挑战保护当前请求，或在后台保护后续请求。创建插屏规则可按主机名自定义设置。",
  "IP access rules perform security actions on incoming traffic based on the visitor’s IP address, country, or Autonomous System Number (ASN).": "IP 访问规则根据访客的 IP 地址、国家或自治系统编号(ASN)，对入站流量执行安全操作。",
  "Configure IP lists to easily reuse in your custom rules": "配置 IP 列表，便于在自定义规则中重复使用。",
  "Limit authentication requests that make use of leaked passwords using Cloudflare’s Leaked Credential Check template.": "使用 Cloudflare 泄露凭据检查模板，对使用已泄露密码的认证请求进行限流。",
  "Automatically replace insecure JavaScript libraries with safer and faster alternatives provided under cdnjs and powered by Cloudflare. Currently supports the following libraries: Polyfill.": "自动用 cdnjs 提供、由 Cloudflare 驱动的更安全、更快的替代库替换不安全的 JavaScript 库；目前支持以下库：Polyfill。",
  "See which pages are being served over HTTPS. HTTPS is required for a good page experience.": "查看哪些网页通过 HTTPS 提供服务；良好的网页体验需要 HTTPS。",
  "Speed up your website or application.": "加快您的网站或应用程序的速度。",
  "Apply Cloudflare’s standard recommended settings to optimize your site.": "应用 Cloudflare 标准推荐设置以优化您的网站。",
  "Measure your traffic in a privacy-first way, to optimize speed tools for your site. Requires deployment of a JavaScript beacon.": "以隐私优先的方式测量流量，为您的网站优化速度工具；需要部署 JavaScript 信标。",
  "Transform images from anywhere on the web. Every transformed variant is cached at the edge, so you store only the original image on your server.": "从互联网上的任何位置转换图像；每个转换后的版本都会缓存在边缘节点，因此您只需在服务器上存储原始图像。",
  "Improve image load time by optimizing images hosted on your domain.": "通过优化托管在您域名上的图片来提升图片加载时间。",
  "Purge cache to have your change take effect immediately.": "清除缓存以立即生效您的更改。",
  "Speed up page load times by leveraging the Speculation Rules API.": "利用推测规则 API 加快页面加载速度。",
  "Speed Brain is currently in beta. Even when enabled, it might not be actively running at all times on your website. Go to Real User Measurements to view the real user experience on your website and the impact of Speed Brain.": "Speed Brain 目前处于测试版；即使已启用，也可能不会始终在您的网站上持续运行。请访问“真实用户测量”，查看您网站上的真实用户体验以及 Speed Brain 的影响。",
  "Optimize font loading. Cloudflare Fonts reduces external requests for third-party fonts, resulting in improved privacy and performance for faster page loads.": "优化字体加载；Cloudflare 字体减少对第三方字体的外部请求，从而提升隐私保护与性能，加快页面加载。",
  "Cloudflare’s edge will cache and send 103 Early Hints responses with Link headers from your HTML pages.": "Cloudflare 边缘节点将缓存并从您的 HTML 页面发送带 Link 头的 103 早期提示响应。",
  "Sign up for the Smart Hints closed beta. Cloudflare will automatically select Early Hints and Fetch Priority for resources on your website to improve the render time.": "注册智能提示封闭测试版；Cloudflare 将自动为您网站上的资源选择早期提示和获取优先级，以改善渲染时间。",
  "Improve the paint time for pages which include JavaScript.": "提升包含 JavaScript 页面的渲染时间。",
  "Create a Configuration Rule to customize these settings by hostname.": "创建一个配置规则以按主机名自定义这些设置。",
  "Improve WordPress performance by serving your site from Cloudflare’s edge network and caching third-party fonts.": "通过 Cloudflare 边缘网络提供站点服务并缓存第三方字体，提升 WordPress 性能。",
  "To enable Automatic Platform Optimization for WordPress, purchase the subscription or upgrade to the Pro plan.": "要启用 WordPress 自动平台优化，请购买订阅或升级至 Pro 计划。",
  "The WordPress plugin was not detected on dayumachinery.xyz.": "在 dayumachinery.xyz 上未检测到 WordPress 插件。",
  "Cloudflare will prefetch any URLs included in the prefetch HTTP header.": "Cloudflare 将预取 prefetch HTTP 头中包含的任何 URL。",
  "Compress new versions of files by using a previously cached version as a dictionary. Transfer only the difference for significantly smaller downloads.": "以先前缓存的版本作为字典压缩新版本文件；仅传输差异部分，从而显著减小下载体积。",
  "Accelerate your website with HTTP/2.": "使用 HTTP/2 加速您的网站。",
  "Enable HTTP/2 requests between Cloudflare’s edge and your origin.": "启用 Cloudflare 边缘与源站之间的 HTTP/2 请求。",
  "Accelerates HTTP requests by using QUIC, which provides encryption and performance improvements compared to TCP and TLS.": "通过 QUIC 加密加速 HTTP 请求；相比 TCP 和 TLS，QUIC 在加密与性能上均有提升。",
  "Optimizes the order of resource delivery, independent of the browser. Greatest improvements will be experienced by visitors using Safari and Edge browsers.": "优化资源交付顺序，独立于浏览器；使用 Safari 和 Edge 浏览器的访客将获得最大改善。",
  "Improve performance for visitors who have previously connected to your website.": "提升之前曾连接过您网站的访客的性能。",
  "Redirect all requests with scheme “http” to “https”. This applies to all http requests to the zone.": "将所有使用“http”方案的请求重定向到“https”；此操作适用于该区域的所有 http 请求。",
  "Enable the latest version of the TLS protocol for improved security and performance.": "启用最新版本的 TLS 协议，以提升安全性与性能。",
  "Customize cache settings.": "自定义缓存设置。",
  "Instantly purge cached files to force Cloudflare to fetch a fresh version of those files from your web server. You can purge files selectively or all at once.": "立即清除缓存文件，强制 Cloudflare 从您的 Web 服务器获取这些文件的新版本；您可以选择性地清除文件，也可以一次性全部清除。",
  "Note: Purging the cache may temporarily degrade performance for your website and increase load on your origin.": "注意：清除缓存可能会暂时降低网站性能，并增加源站负载。",
  "Mark selected cached content as stale so Cloudflare checks for updates when it is requested.": "将选定的缓存内容标记为过期，以便 Cloudflare 在请求时检查更新。",
  "Stale content may still be served according to your cache settings.": "过期内容仍可能根据您的缓存设置进行服务。",
  "Determine how much of your website’s static content you want Cloudflare to cache. Increased caching can speed up page load time.": "确定您希望 Cloudflare 缓存多少网站静态内容；增加缓存可以加快页面加载速度。",
  "Determine the length of time Cloudflare instructs a visitor’s browser to cache files. During this period, the browser loads the files from its local cache, speeding up page loads.": "确定 Cloudflare 指示访客浏览器缓存文件的时间长度；在此期间，浏览器从本地缓存加载文件，加快页面加载速度。",
  "The Child Sexual Abuse Material (CSAM) Scanning Tool allows website owners to proactively identify and take action on potential CSAM located on their website.": "儿童性虐待材料(CSAM)扫描工具允许网站所有者主动识别并处理其网站上潜在的 CSAM 内容。",
  "With this service enabled, the tool will attempt to match hashes of your cached images against hashes of known CSAM. When a match is made, the tool will:": "启用此服务后，工具将尝试把您缓存图片的哈希值与已知 CSAM 哈希值进行匹配；匹配成功时，工具将：",
  "Block the URL where the content has been found": "阻止发现该内容的 URL",
  "Email you with the file path to enable you to permanently remove the image": "通过电子邮件发送文件路径，以便您永久删除该图像",
  "Crawler Hints provide high quality data to search engines and other crawlers when sites using Cloudflare change their content. This allows crawlers to precisely time crawling, avoid wasteful crawls, and generally reduce resource consumption on origins and other Internet infrastructure.": "使用 Cloudflare 的网站更改内容时，爬虫提示会向搜索引擎和其他爬虫提供高质量数据；这让爬虫能够精确安排抓取时间、避免无谓抓取，并总体减少源站及其他互联网基础设施的资源消耗。",
  "By enabling this service, you agree to share website information required for feature functionality and agree to the Supplemental Terms for Crawler Hints.": "启用此服务即表示您同意共享功能所需的网站信息，并同意爬虫提示的补充条款。",
  "Keep your website online for visitors when your origin server is unavailable. Cloudflare serves limited copies of web pages available from the Internet Archive’s Wayback Machine.": "当您的源服务器不可用时，让您的网站对访客保持在线；Cloudflare 会提供来自互联网档案馆 Wayback Machine 的有限网页副本。",
  "Enabling this Service will share some of your website’s information with the Internet Archive in order to make this feature functional. By enabling this Service, you agree to the Supplemental Terms for Always Online.": "启用此服务将向互联网档案馆共享您网站的部分信息，以实现该功能；启用即表示您同意《Always Online》的补充条款。",
  "Temporarily bypass our cache allowing you to see changes to your origin server in realtime.": "临时绕过我们的缓存，使您可以实时查看源服务器的更改。",
  "Note: Enabling this feature can significantly increase origin server load. Development Mode does not purge the cache so files will need to be purged after development mode expires.": "注意：启用此功能会显著增加源服务器负载；开发模式不会清除缓存，因此开发模式结束后需要手动清除文件。",
  "Cloudflare will treat files with the same query strings as the same file in cache, regardless of the order of the query strings": "Cloudflare 将把具有相同查询字符串的文件视为缓存中的同一文件，无论查询字符串的顺序如何。",
  "System Status": "系统状态",
  "Careers": "职业发展",
  "Terms of Use": "使用条款",
  "Report Security Issues": "报告安全问题",
  "Privacy Policy": "隐私政策",
  "Cookie Preferences": "Cookie 偏好设置",
  "Account preferences": "账号偏好",
  "Sign in & security": "登录和安全",
  "Visibility": "可见范围",
  "Data privacy": "数据隐私",
  "Advertising data": "广告数据",
  "Notifications": "通知",
  "Language": "语言",
  "Back": "返回",
  "Help Center": "帮助中心",
  "Accessibility": "无障碍模式",
  "Privacy & Terms": "隐私与条款",
  "Ad Choices": "广告选择",
  "Advertising": "广告",
  "Business Services": "商业服务",
  "Get the LinkedIn app": "获取领英 APP",
  "Marketing Solutions": "营销解决方案",
  "Sales Solutions": "销售解决方案",
  "Small Business": "小型企业",
  "Safety Center": "安全中心",
  "Talent Solutions": "人才解决方案",
  "Questions?": "问题？",
  "Visit our Help Center.": "访问我们的帮助中心。",
  "Manage your account and privacy": "管理您的账户和隐私",
  "Go to your Settings.": "前往您的设置页面。",
  "Recommendation transparency": "推荐透明度",
  "Learn more about Recommended Content.": "了解更多推荐内容。",
  "Select Language": "选择语言",
  "Search": "搜索",
  "For Business": "企业服务",
  "Advertise": "广告",
  "Me": "我",
  "Home": "主页",
  "Jobs": "工作",
  "Messaging": "消息",
  "For you": "推荐",
  "Start a post": "发动态",
  "Video": "视频",
  "Photo": "照片",
  "Write article": "写文章",
  "Select feed view: Most relevant first": "选择信息流视图：最相关优先",
  "Dashboard": "管理界面",
  "Profile viewers": "个人资料浏览量",
  "Post impressions": "帖子印象",
  "Try Campaign Manager": "试用营销管理工具",
  "Saved posts": "已保存的动态",
  "Saved Posts": "收藏的帖子",
  "My items": "我的项目",
  "All": "全部",
  "Start saving posts": "开始保存帖子",
  "Saved posts will show up here": "保存的文章将在此处显示",
  "Go to LinkedIn Feed": "前往 LinkedIn 动态",
  "Upgrade to Premium": "升级至 Premium",
  "Job Posting Account": "职位发布帐号",
  "Settings & Privacy": "设置和隐私",
  "Help": "帮助",
  "Sign out": "退出登录",
  "Content": "内容",
  "Monetization": "变现",
  "Audience analytics": "受众分析",
  "Last 7 days": "过去 7 天",
  "Total followers": "总粉丝数",
  "Search appearances Dec 8–14 vs. Dec 1–7": "搜索出现次数 12月8日至14日（与12月1日至7日相比）",
  "Content analytics": "内容分析",
  "Create Post": "创建帖子",
  "Join conversations": "加入对话",
  "Puzzle games": "谜题游戏",
  "News": "资讯",
  "Groups": "群组",
  "Events": "活动",
  "Newsletters": "新闻通讯",
  "My Apps": "我的应用",
  "Explore more for business": "探索更多商业功能",
  "Sell": "销售",
  "Manage Billing": "管理账单",
  "Talent": "人才",
  "Hire with AI": "使用 AI 招聘",
  "Talent Insights": "大数据洞察",
  "Sales": "销售",
  "Services Marketplace": "达人平台",
  "Hire on LinkedIn": "在领英上招聘",
  "Find, attract, and recruit talent": "搜索、吸引和招募人才",
  "Sell with LinkedIn": "通过 LinkedIn 销售",
  "Unlock sales opportunities": "发掘销售机会",
  "Post a job for free": "免费发布职位",
  "Get qualified applicants quickly": "快速获取合格申请者",
  "Advertise on LinkedIn": "在 LinkedIn 上投放广告",
  "Acquire customers and grow your business": "获取客户并发展您的业务",
  "Get started with Premium": "开始使用高级版",
  "Expand and leverage your network": "扩展并利用您的人脉圈",
  "Learn with LinkedIn": "通过 LinkedIn 学习",
  "Courses to develop your employees": "员工培养课程",
  "Admin Center": "管理员中心",
  "Manage billing and account details": "管理账单和账户详情",
  "Create a Company Page +": "创建公司主页 +",
  "Select the language you use on LinkedIn": "选择领英的界面语言",
  "Let us know which language you’re most comfortable using on LinkedIn. You can change it back at any time.": "请选择领英的界面语言。此设置可随时更改。",
  "Members who post once per week on average see up to 4x more profile views.": "平均每周发布一次帖子的成员可获得高达 4 倍的个人资料浏览量。",
  "LinkedIn News": "LinkedIn 新闻",
  "URL Inspection": "网址检查",
  "TEST LIVE URL": "测试实时网址",
  "URL is on Google, but has issues": "该网址已在 Google 上，但存在问题",
  "It can appear in Google Search results (if not subject to a manual action or removal request). However, some issues prevent it from being eligible for all enhancements.": "它可能会出现在 Google 搜索结果中（除非受到人工处置或移除请求的限制）；但存在部分问题，导致它无法获得所有增强功能的资格。",
  "VIEW CRAWLER PAGE": "查看已抓取页面",
  "Page changed?": "页面是否已更改？",
  "REQUEST INDEXING": "请求索引",
  "Page is indexed": "网页已编入索引",
  "Enhancements & Experience": "增强功能与体验",
  "Page is served over HTTPS": "页面通过 HTTPS 提供服务",
  "Invalid items are not eligible for Google Search's rich results.": "无效条目不符合 Google 搜索富媒体结果的资格。",
  "Details": "详情",
  "Crawl": "爬取",
  "Detected items": "已检测条目",
  "Either \"offers\", \"review\", or \"aggregateRating\" should be specified": "必须提供 \"offers\"、\"review\" 或 \"aggregateRating\" 中的至少一项",
  "type": "类型",
  "name": "名称",
  "model": "型号",
  "description": "描述",
  "image": "图片",
  "brand": "品牌",
  "category": "类别",
  "Product": "产品",
  "Brand": "品牌",
  "Either \"offers\", \"review\", or \"aggregateRating\" should be specified": "必须提供 \"offers\"、\"review\" 或 \"aggregateRating\" 中的至少一项",
  "VIEW CRAWLED PAGE": "查看已抓取页面",
};

  let DICT = Object.assign({}, FALLBACK_DICT);
  let DICT_LOWER = {};
  function rebuildLower() {
    DICT_LOWER = {};
    for (const k of Object.keys(DICT)) DICT_LOWER[k.toLowerCase()] = DICT[k];
  }
  rebuildLower();
  const DICT_URL = 'https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/dict.json';

  function loadRemoteDict(cb) {
    if (typeof GM_xmlhttpRequest !== 'function') { cb && cb(); return; }
    GM_xmlhttpRequest({
      method: 'GET',
      url: DICT_URL + '?t=' + Date.now(),
      onload(res) {
        try {
          const remote = JSON.parse(res.responseText);
          if (remote && typeof remote === 'object') {
            DICT = Object.assign({}, FALLBACK_DICT, remote);
            rebuildLower();
          }
        } catch (e) { /* 保留兜底词表 */ }
        cb && cb();
      },
      onerror() { cb && cb(); }
    });
  }
  const SCRIPT_VERSION = '4.2.3';
  const DOWNLOAD_URL = 'https://raw.githubusercontent.com/568275597/gsc-cloudflare-zh/main/dayu-gsc-cf-translate.user.js';
  let updateTip = null;

  function parseVersion(v) { return String(v).split('.').map(n => parseInt(n, 10) || 0); }
  function isNewer(remote, local) {
    const r = parseVersion(remote), l = parseVersion(local);
    for (let i = 0; i < Math.max(r.length, l.length); i++) {
      if ((r[i] || 0) > (l[i] || 0)) return true;
      if ((r[i] || 0) < (l[i] || 0)) return false;
    }
    return false;
  }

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
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:999999;background:#1877f2;color:#fff;border-radius:16px;padding:8px 16px;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,.3);';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2500);
  }
  // 翻译前备份被改动的文本节点原文，关闭时写回还原，不刷新页面
  const textBackup = new Map(); // TextNode -> 原始 data
  let enabled = false;
  let scanning = false;
  let timer = null;

  function hasChinese(s) { return /[一-龥]/.test(s); }
  const SKIP_TAGS = ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'SVG'];

  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }

  const MONTH_CN = { Jan:'1月', Feb:'2月', Mar:'3月', Apr:'4月', May:'5月', Jun:'6月', Jul:'7月', Aug:'8月', Sep:'9月', Oct:'10月', Nov:'11月', Dec:'12月' };
  const AGO_UNIT_CN = { minute:'分钟', minutes:'分钟', hour:'小时', hours:'小时', day:'天', days:'天', week:'周', weeks:'周' };
  // 动态日期/时间句式：固定词条匹配不上，用正则规则翻译
  const PATTERN_RULES = [
    {
      re: /^Crawled successfully on ([A-Z][a-z]{2}) (\d{1,2}), (\d{4}), (\d{1,2}:\d{2}:\d{2}) (AM|PM)$/i,
      fn: m => `于${m[3]}年${MONTH_CN[m[1]] || m[1]}${m[2]}日${m[5].toUpperCase() === 'PM' ? '下午' : '上午'}${m[4]}成功抓取`
    },
    {
      re: /^Last update: ([\d.]+)\s+(minute|minutes|hour|hours|day|days|week|weeks)\s+ago$/i,
      fn: m => `上次更新：${m[1]} ${AGO_UNIT_CN[m[2].toLowerCase()]}前`
    }
  ];

  function lookup(text) {
    const t = norm(text);
    if (!t || hasChinese(t)) return null;
    for (const r of PATTERN_RULES) { const m = t.match(r.re); if (m) return r.fn(m); }
    if (Object.prototype.hasOwnProperty.call(DICT, t)) return DICT[t];
    // 纯小写单词多为图标 ligature 名（home/search/speed…），不做小写兜底，避免误翻图标
    if (/[A-Z]/.test(t)) {
      const tl = t.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(DICT_LOWER, tl)) return DICT_LOWER[tl];
    }
    return null;
  }

  function collectTextNodes(el) {
    const out = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let t;
    while ((t = w.nextNode())) out.push(t);
    return out;
  }

  function replaceContainer(el, zh) {
    const nodes = collectTextNodes(el);
    if (!nodes.length) return;
    nodes.forEach(n => { if (!textBackup.has(n)) textBackup.set(n, n.data); });
    nodes[0].data = zh;
    for (let i = 1; i < nodes.length; i++) nodes[i].data = '';
    // 给所在侧栏/导航祖先加宽，避免译文被遮
    const rail = el.closest('nav, aside, [class*="sidebar"], [class*="navigation"], [class*="Sidebar"], [class*="Navigation"]');
    if (rail) rail.classList.add('zh-widen');
  }

  function restore() {
    textBackup.forEach((orig, n) => { try { n.data = orig; } catch (e) {} });
    textBackup.clear();
  }

  function isIconEl(el) {
    // 图标通常对辅助技术隐藏
    if (el.closest('[aria-hidden="true"]')) return true;
    const cls = (el.getAttribute('class') || '').toLowerCase();
    if (/material-icons|material-symbols|mat-icon|iconfont|glyph|svg-icon|(^|[\s_-])icon([\s_-]|$)|(^|[\s_-])ic-|(^|[\s_-])ic$/.test(cls)) return true;
    // 容器内没有可见直接文字、唯一内容是 SVG：视为图标，跳过
    let hasText = false;
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.data.trim()) { hasText = true; break; }
      if (n.nodeType === 1 && n.tagName !== 'SVG') return false;
    }
    return !hasText;
  }

  function processContainer(el) {
    if (SKIP_TAGS.includes(el.tagName)) return;
    if (el.closest('svg')) return;
    if (el.closest('[contenteditable]')) return;
    if (isIconEl(el)) return;
    const raw = norm(el.textContent);
    let zh = lookup(raw);
    if (zh === null) {
      // 剥离尾部徽章词（Beta/ALPHA/EA/New/Pro）再匹配主体
      const stripped = raw.replace(/\s*(Beta|ALPHA|EA|New|Pro)\s*$/i, '').trim();
      if (stripped && stripped !== raw) zh = lookup(stripped);
    }
    if (zh !== null) replaceContainer(el, zh);
  }

  function scan() {
    if (scanning) return;
    scanning = true;

    const sel = 'a, li, button, span, p, div, td, th, label, h1, h2, h3, h4';
    document.querySelectorAll(sel).forEach(processContainer);

    scanning = false;
  }

  function scheduleRescan() {
    if (!enabled) return;
    if (timer) clearTimeout(timer);
    // 首次防抖扫描后，再延迟补扫一次，覆盖菜单展开动画期间分批插入的子项
    timer = setTimeout(() => { scan(); setTimeout(() => scan(), 500); }, 250);
  }

  function injectCss() {
    const style = document.createElement('style');
    style.textContent =
      '.zh-widen { min-width: 300px !important; width: auto !important; }';
    document.head.appendChild(style);
  }

  function addToggle() {
    const btn = document.createElement('button');
    btn.textContent = '译: 关';
    btn.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:999999;background:#888;' +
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

    btn.onclick = () => {
      if (moved) return;
      enabled = !enabled;
      if (enabled) {
        btn.textContent = '译: 开';
        btn.style.background = '#1877f2';
        scan();
      } else {
        btn.textContent = '译: 关';
        btn.style.background = '#888';
        restore(); // 移除追加的译文标签，不刷新页面还原
      }
    };
    updateTip = document.createElement('div');
    updateTip.style.cssText = 'position:fixed;right:16px;bottom:60px;z-index:999999;background:#e8890c;color:#fff;border-radius:16px;padding:6px 12px;font-size:12px;cursor:pointer;display:none;box-shadow:0 2px 8px rgba(0,0,0,.3);';
    document.body.appendChild(updateTip);
    document.body.appendChild(btn);
  }

  function boot() {
    injectCss();
    try {
      const last = GM_getValue('last_ver', SCRIPT_VERSION);
      if (isNewer(SCRIPT_VERSION, last)) showToast('已更新到最新脚本 v' + SCRIPT_VERSION);
      GM_setValue('last_ver', SCRIPT_VERSION);
    } catch (e) {}
    loadRemoteDict(function () {
      addToggle();
      checkUpdate();
      if (enabled) scan();
    });
    const mo = new MutationObserver(muts => {
      if (!enabled) return;
      let hasNew = false;
      for (const m of muts) {
        if ((m.addedNodes && m.addedNodes.length) || m.type === 'attributes' || m.type === 'characterData') { hasNew = true; break; }
      }
      if (hasNew) scheduleRescan();
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true, attributeFilter: ['class', 'style', 'hidden'] });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
