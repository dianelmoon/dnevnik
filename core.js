'use strict';
// ---------- общее ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = () => dstr(new Date());
const parse = s => { const [a,b,c] = s.split('-').map(Number); return new Date(a, b-1, c); };
const shift = (s, n) => { const d = parse(s); d.setDate(d.getDate()+n); return dstr(d); };
const MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MONTHS_NOM = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const dayName = s => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n > 0 ? Math.round(n*10)/10 : 0; };
const fmt = n => Math.round(n).toLocaleString('ru-RU');
const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };

const MEALS = ['Завтрак','Обед','Ужин','Перекус'];
const MOODS = ['Грустно','Устала','Спокойно','Бодро','Радостно'];
const TOPICS = ['Слова','Грамматика','Аудирование','Чтение','Говорение'];
const GROUPS = ['Пресс','Ноги','Спина','Руки','Растяжка','Кардио'];

// ---------- данные (формат первой версии сохранён) ----------
const KEY = 'tracker.v1';
const DEF = () => ({goal:{kcal:2000,p:100,f:70,c:250}, ai:{provider:'gemini',key:''}, food:{}, diary:{},
  fr:{level:'A1',goalMin:20,sessions:[],vocab:[]}, sport:{videos:[],log:{}}});
function merge(saved) {
  const d = DEF();
  for (const k in d) if (saved && saved[k]) d[k] = Object.assign(d[k], saved[k]);
  return d;
}
let db = (() => { try { return merge(JSON.parse(localStorage[KEY])); } catch { return DEF(); } })();
function save() { try { localStorage[KEY] = JSON.stringify(db); } catch (e) { toast('Не удалось сохранить: ' + e.message); } }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

const idb = new Promise((res, rej) => { const r = indexedDB.open('photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const d = await idb; return new Promise((res, rej) => { const t = d.transaction('p', mode); const rq = fn(t.objectStore('p')); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); }); };
const putPh = (id, v) => tx('readwrite', s => s.put(v, id));
const getPh = id => tx('readonly', s => s.get(id));
const delPh = id => tx('readwrite', s => s.delete(id));

const foodDay = d => db.food[d] || {menu:'', note:'', items:[]};
const editDay = d => db.food[d] || (db.food[d] = {menu:'', note:'', items:[]});
const sum = d => foodDay(d).items.reduce((a, i) => ({k:a.k+i.kcal, p:a.p+i.p, f:a.f+i.f, c:a.c+i.c}), {k:0,p:0,f:0,c:0});
const frMin = d => db.fr.sessions.filter(s => s.date === d).reduce((a, s) => a + s.min, 0);
const sportIds = d => (db.sport.log[d] || []).filter(id => db.sport.videos.some(v => v.id === id));
const video = id => db.sport.videos.find(v => v.id === id);
const sportMin = d => Math.round(sportIds(d).reduce((a, id) => a + video(id).sec, 0) / 60);

function streak(has) { let d = today(); if (!has(d)) d = shift(d, -1); let n = 0; while (has(d)) { n++; d = shift(d, -1); } return n; }

// «Мои блюда» — всё, что уже ела, по названию
function myMeals() {
  const map = new Map();
  for (const d of Object.keys(db.food).sort()) for (const i of db.food[d].items) {
    const key = (i.name || '').trim().toLowerCase(); if (!key) continue;
    const prev = map.get(key);
    map.set(key, {...i, photo: i.photo || prev?.photo || '', count: (prev?.count || 0) + 1});
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

// ---------- значки ----------
const P = {
  plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>', back:'<path d="M19 12H5M11 6l-6 6 6 6"/>',
  l:'<path d="M14.5 6l-6 6 6 6"/>', r:'<path d="M9.5 6l6 6-6 6"/>', arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>', ext:'<path d="M7 17L17 7M9 7h8v8"/>',
  cam:'<path d="M4 8.5h3l1.8-2.5h6.4L17 8.5h3V19H4z"/><circle cx="12" cy="13.5" r="3.4"/>',
  text:'<path d="M4 18l5-12 5 12M5.8 14h6.4M18 6v12M16 6h4M16 18h4"/>',
  grid:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  pen:'<path d="M5 20h14M7 15.5L16 6a2.1 2.1 0 013 3l-9.5 9.500H7z"/>',
  trash:'<path d="M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13"/>',
  search:'<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20"/>',
  plate:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>',
  cal:'<rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.500v4M15.5 3.500v4"/>',
  sport:'<path d="M4 9.500v5M7 7v10M7 12h10M17 7v10M20 9.500v5"/>',
  book:'<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11"/>',
  lang:'<path d="M4 6h9M8.500 4v2M6 6c.5 3 3 6 6 7M12 6c-.5 3-3 6-6.500 8M13 20l4-9 4 9M14.500 17h5"/>'
};
const ic = (k, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k]}</svg>`;

const FORK = 'M5 3C5 1 8 1 8 3L8.6 35C8.6 38 10.9 38 10.9 35L11.6 3C11.6 1 14.6 1 14.6 3L14.9 35C14.9 38 17.1 38 17.1 35L17.4 3C17.4 1 20.4 1 20.4 3L21.1 35C21.1 38 23.4 38 23.4 35L24 3C24 1 27 1 27 3L28 39C28 52 20.5 53 19 63C18 72 18.5 92 19.5 120L21.2 160C21.6 170 19.5 174 16 174C12.5 174 10.4 170 10.8 160L12.5 120C13.5 92 14 72 13 63C11.5 53 4 52 4 39Z';
const SPOON = 'M16 2C24 2 28.5 14 28.5 28C28.5 43 23 50 19.5 56C17.8 60 18 68 18.3 78L19.5 120L21.2 160C21.6 170 19.5 174 16 174C12.5 174 10.4 170 10.8 160L12.5 120L13.7 78C14 68 14.2 60 12.5 56C9 50 3.5 43 3.5 28C3.5 14 8 2 16 2Z';
const cutlery = (d, bowl) => `<svg class="cutlery" width="32" height="176" viewBox="0 0 32 176" aria-hidden="true"><path d="${d}" fill="#fff"/>${bowl ? '<ellipse cx="16" cy="27" rx="8.5" ry="18" fill="#000" fill-opacity=".035"/>' : ''}</svg>`;

// кольцо из делений, как на макете
function ticks(size, share, count = 49) {
  const c = size/2, r2 = c - 12, r1 = r2 - (size > 200 ? 12 : 10); let h = '';
  for (let i = 0; i < count; i++) {
    const a = (135 + 270*i/(count-1)) * Math.PI/180, t = i/(count-1), on = share > 0 && t <= share, k = share ? t/share : 0;
    const col = on ? `rgb(${Math.round(201-79*k)},${Math.round(176-20*k)},${Math.round(238-6*k)})` : '#dedee0';
    h += `<line style="--i:${i}" x1="${(c+r1*Math.cos(a)).toFixed(1)}" y1="${(c+r1*Math.sin(a)).toFixed(1)}" x2="${(c+r2*Math.cos(a)).toFixed(1)}" y2="${(c+r2*Math.sin(a)).toFixed(1)}" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${h}</svg>`;
}
function dust() {
  let seed = 11; const rnd = () => (seed = (seed*16807) % 2147483647) / 2147483647; let h = '';
  for (let i = 0; i < 300; i++) { const a = rnd()*6.283, q = Math.pow(rnd(), 1.6); h += `<circle cx="${(90+Math.cos(a)*q*86).toFixed(1)}" cy="${(50+Math.sin(a)*q*48).toFixed(1)}" r="${(.4+rnd()*rnd()*1.6).toFixed(2)}" fill-opacity="${(1-q*.6).toFixed(2)}"/>`; }
  return `<svg class="dust" width="180" height="100" viewBox="0 0 180 100" aria-hidden="true">${h}</svg>`;
}

let toastT;
function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = text; document.body.append(el);
  clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 3200);
}
