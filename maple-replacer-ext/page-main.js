/**
 * 反调试旁路（MAIN world，document_start）
 * 站点首页 JS 里有 r()({interval:1000,detectors:[1,2,3,4,5,7]})，即 disable-devtool。
 * 它探测到控制台打开后会：window.open('','_self') 刷白页面 → window.close() → history.back()
 * → 500ms 后跳 theajack.github.io/disable-devtool/404.html
 * 这里全部拦掉，让 F12 / 右键"检查"可以正常用。
 */
(function () {
  'use strict';

  // 1) 掐断检测主循环（该库 setInterval 回调源码里含 isSuspend 判断，特征唯一）
  try {
    var rawSetInterval = window.setInterval;
    window.setInterval = function (fn, delay) {
      try {
        if (typeof fn === 'function' && String(fn).indexOf('isSuspend') !== -1) return 0;
      } catch (e) {}
      return rawSetInterval.apply(window, arguments);
    };
  } catch (e) {}

  // 2) 自毁动作无效化
  try {
    var rawOpen = window.open;
    window.open = function (url, name) {
      if (!url || url === '' || name === '_self') return null;
      return rawOpen.apply(window, arguments);
    };
  } catch (e) {}
  try { window.close = function () {}; } catch (e) {}

  // 3) 拦住跳 404 页的 setTimeout（回调源码含该域名）
  try {
    var rawSetTimeout = window.setTimeout;
    window.setTimeout = function (fn, delay) {
      try {
        if (typeof fn === 'function' && /disable-devtool\/404/.test(String(fn))) return 0;
      } catch (e) {}
      return rawSetTimeout.apply(window, arguments);
    };
  } catch (e) {}

  // 4) 尺寸型检测（outer - inner > 200）失效
  try {
    Object.defineProperty(window, 'outerWidth', { configurable: true, get: function () { return window.innerWidth; } });
    Object.defineProperty(window, 'outerHeight', { configurable: true, get: function () { return window.innerHeight; } });
  } catch (e) {}
})();
