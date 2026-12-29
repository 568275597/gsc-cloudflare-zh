/**
 * 设置页逻辑：读取 / 渲染 / 增删 / 保存规则到 chrome.storage.local
 */

const DEFAULT_RULES = [
  { from: '83.60', to: '138.00', note: '套餐总价改展示价' },
  { from: '-¥4.40', to: '0.00', note: '优惠金额改零' }
];

const NUM_RE = /^-?\d+(?:\.\d+)?$/;

const rowsEl = document.getElementById('rows');
const statusEl = document.getElementById('status');
const enabledEl = document.getElementById('enabled');

let rules = [];

function status(msg, isErr) {
  statusEl.textContent = msg;
  statusEl.className = 'status show' + (isErr ? ' err' : '');
  clearTimeout(status._t);
  status._t = setTimeout(() => { statusEl.className = 'status'; }, 2200);
}

function addRow(rule) {
  if (rules.indexOf(rule) === -1) rules.push(rule);
  const tr = document.createElement('tr');
  tr.className = 'row';

  const tdFrom = document.createElement('td');
  tdFrom.className = 'col-from';
  const inFrom = document.createElement('input');
  inFrom.type = 'text';
  inFrom.placeholder = '例如 83.60 或 -¥4.40';
  inFrom.value = rule.from || '';
  inFrom.addEventListener('input', () => {
    rule.from = inFrom.value;
    updateTag(tdFrom, inFrom);
  });
  tdFrom.appendChild(inFrom);

  const tdTo = document.createElement('td');
  tdTo.className = 'col-to';
  const inTo = document.createElement('input');
  inTo.type = 'text';
  inTo.placeholder = '例如 138.00';
  inTo.value = rule.to == null ? '' : rule.to;
  inTo.addEventListener('input', () => { rule.to = inTo.value; });
  tdTo.appendChild(inTo);

  const tdNote = document.createElement('td');
  tdNote.className = 'col-note';
  const inNote = document.createElement('input');
  inNote.type = 'text';
  inNote.placeholder = '备注，可不填';
  inNote.value = rule.note || '';
  inNote.addEventListener('input', () => { rule.note = inNote.value; });
  tdNote.appendChild(inNote);

  const tdDel = document.createElement('td');
  tdDel.className = 'col-del';
  const del = document.createElement('button');
  del.className = 'del';
  del.textContent = '×';
  del.title = '删除这一行';
  del.addEventListener('click', () => {
    const i = rules.indexOf(rule);
    if (i > -1) rules.splice(i, 1);
    tr.remove();
  });
  tdDel.appendChild(del);

  tr.appendChild(tdFrom);
  tr.appendChild(tdTo);
  tr.appendChild(tdNote);
  tr.appendChild(tdDel);
  rowsEl.appendChild(tr);

  updateTag(tdFrom, inFrom);
  return tr;
}

function updateTag(td, input) {
  const old = td.querySelector('.tag');
  if (old) old.remove();
  const v = input.value.trim();
  if (!v) return;
  const tag = document.createElement('span');
  tag.className = 'tag';
  tag.textContent = NUM_RE.test(v) ? '数字边界' : '整串';
  td.appendChild(tag);
}

function render(list) {
  rowsEl.innerHTML = '';
  rules = list.map(r => ({ from: r.from || '', to: r.to == null ? '' : r.to, note: r.note || '' }));
  if (!rules.length) rules.push({ from: '', to: '', note: '' });
  rules.forEach(addRow);
}

function load() {
  chrome.storage.local.get({ rules: DEFAULT_RULES, enabled: true }, (data) => {
    render(Array.isArray(data.rules) ? data.rules : DEFAULT_RULES);
    enabledEl.checked = data.enabled !== false;
  });
}

function save() {
  const cleaned = rules.filter(r => String(r.from || '').trim().length);
  const bad = rules.find(r => String(r.from || '').trim().length && !String(r.to || '').length);
  if (bad) { status('「' + bad.from + '」没有填修改内容', true); return; }

  chrome.storage.local.set({ rules: cleaned, enabled: enabledEl.checked }, () => {
    rules = cleaned.map(r => ({ from: r.from, to: r.to, note: r.note || '' }));
    render(rules);
    status('已保存 ' + cleaned.length + ' 条规则，页面立即生效');
  });
}

document.getElementById('add').addEventListener('click', () => {
  const tr = addRow({ from: '', to: '', note: '' });
  tr.querySelector('input').focus();
});

document.getElementById('save').addEventListener('click', save);

document.getElementById('clear').addEventListener('click', () => {
  if (!confirm('清空全部规则？页面上被改过的数字会恢复原样。')) return;
  chrome.storage.local.set({ rules: [] }, () => {
    render([]);
    status('已清空');
  });
});

document.getElementById('reset').addEventListener('click', () => {
  if (!confirm('恢复成默认两条规则？')) return;
  chrome.storage.local.set({ rules: DEFAULT_RULES }, () => {
    render(DEFAULT_RULES);
    status('已恢复默认规则');
  });
});

enabledEl.addEventListener('change', () => {
  chrome.storage.local.set({ enabled: enabledEl.checked }, () => {
    status(enabledEl.checked ? '已启用替换' : '已暂停替换，刷新页面恢复原样');
  });
});

// 回车保存
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') { e.preventDefault(); save(); }
});

load();
