/**
 * Service worker：负责打开设置页、首次安装写入默认规则
 */

const DEFAULT_RULES = [
  { from: '83.60', to: '138.00', note: '套餐总价改展示价' },
  { from: '-¥4.40', to: '0.00', note: '优惠金额改零' }
];

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['rules', 'enabled'], (data) => {
    const patch = {};
    if (!Array.isArray(data.rules)) patch.rules = DEFAULT_RULES;
    if (typeof data.enabled !== 'boolean') patch.enabled = true;
    if (Object.keys(patch).length) chrome.storage.local.set(patch);
  });
});

// 页面里点「改数字」按钮
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'openOptions') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
  }
});

// 点扩展图标直接开设置页
chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});
