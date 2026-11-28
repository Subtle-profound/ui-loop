const MEMBERS = [
  { name: '李明', role: '前端工程师', email: 'li.ming@very-long-corporate-domain-name-example.com', active: true, invites: 12 },
  { name: '欧阳娜娜娜娜娜娜娜娜娜', role: '产品经理', email: 'ouyang.nana@example.com', active: false, invites: 0 },
  { name: 'Alexandra Konstantinova', role: 'Staff SRE', email: 'alexandra.konstantinova@platform-infrastructure-team.example.com', active: true, invites: 1280 }
];

function initials(name) {
  const s = String(name).trim();
  if (/[\u4e00-\u9fa5]/.test(s)) return s.slice(-2);
  return s.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

function fmt(n) { return n > 999 ? '999+' : String(n); }

function h(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function card(m) {
  const el = h('article', 'card');
  const head = h('div', 'card-head');
  head.append(h('div', 'avatar', initials(m.name)));
  const ident = h('div', 'ident');
  ident.append(h('p', 'name', m.name), h('p', 'role', m.role));
  head.append(ident);
  const body = h('div', 'card-body');
  body.append(h('p', 'member-email', m.email));
  const foot = h('div', 'card-foot');
  foot.append(
    h('span', 'badge ' + (m.active ? 'on' : 'off'), m.active ? '已激活' : '待邀请'),
    h('span', null, '邀请 ' + fmt(m.invites) + ' 次')
  );
  el.append(head, body, foot);
  return el;
}

const list = document.getElementById('list');
const empty = document.getElementById('empty');
const totalEl = document.getElementById('total');
const toggle = document.getElementById('toggleEmpty');
let showEmpty = false;

function render() {
  list.textContent = '';
  const rows = showEmpty ? [] : MEMBERS;
  for (const m of rows) list.appendChild(card(m));
  empty.hidden = !showEmpty;
  totalEl.textContent = String(rows.length);
}

toggle.addEventListener('click', () => { showEmpty = !showEmpty; render(); });
render();

window.__uiLoop = { ready: true, cards: MEMBERS.length };
