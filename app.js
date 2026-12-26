'use strict';
// ---------- отрисовка и переходы ----------
const TABBED = ['today','sport','diary','french'];
let shown = '', motion = '';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// большие числа «набегают» при открытии экрана
function countUp(el) {
  const node = el.firstChild, m = node && node.nodeType === 3 && node.textContent.match(/^\d[\d\s]*/);
  if (!m || calm.matches) return;
  const end = +m[0].replace(/\s/g, ''), tail = node.textContent.slice(m[0].trimEnd().length), full = node.textContent;
  if (end < 2) return;
  const t0 = performance.now();
  const step = t => {
    const k = Math.min(1, (t - t0) / 650);
    node.textContent = k < 1 ? fmt(end * (1 - Math.pow(1 - k, 3))) + tail : full;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function render() {
  const app = $('#app'), old = $('.screen', app), keep = shown === ui.route && old ? old.scrollTop : 0;
  // анимируем только смену экрана, а не каждую перерисовку
  const enter = shown !== ui.route, tabSwitch = enter && TABBED.includes(ui.route) && TABBED.includes(shown);
  app.innerHTML = `<main class="screen ${TABBED.includes(ui.route)?'tabbed':''} ${enter?'enter '+(tabSwitch?'':motion):''}">${S[ui.route]()}</main>`;
  shown = ui.route; motion = '';
  if (tabSwitch) $('.nav', app)?.classList.add('moved');
  if (enter) app.querySelectorAll('.huge, .dial .num b').forEach(countUp);
  $('.screen').scrollTop = keep;
  app.querySelectorAll('img[data-ph]').forEach(async im => { const v = await getPh(im.dataset.ph); if (v) im.src = v; });
  const on = $('.carousel .on'); if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.offsetLeft - (on.parentNode.clientWidth - on.clientWidth)/2;
  const wheel = $('[data-wheel]'); if (wheel) setupWheel(wheel);
}
function go(route, data) {
  ui.stack.push({route: ui.route, draft});
  if (data !== undefined) draft = data;
  else if (route === 'describe') draft = newItem();
  else if (route === 'newvideo') draft = {url:'', yt:'', title:'', sec:0, group:'Пресс', status:''};
  else if (route === 'word') draft = {fr:'', ru:''};
  if (route === 'calendar') { ui.date = today(); ui.month = ui.date.slice(0,7); }
  if (route === 'entries') { ui.entDate = today(); ui.entMonth = ui.entDate.slice(0,7); }
  if (route === 'menu' && ui.route === 'today') ui.date = today();
  ui.find = false; ui.route = route; motion = 'forward'; render();
}
function back() {
  const p = ui.stack.pop() || {route:'today', draft:null};
  ui.route = p.route; draft = p.draft; motion = 'backward'; render();
}

// ---------- блюда и фото ----------
function newItem(meal, date) {
  return {id:uid(), date: date || today(), meal: meal || mealNow(), name:'', kcal:0, p:0, f:0, c:0, note:'', photo:'', photoData:'', portion:1, isNew:true, status:''};
}
let pickFor = null;
function pickPhoto(target) { pickFor = target; $('#file').click(); }
async function compress(file, max = 1024) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const r = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width*r); c.height = Math.round(img.height*r);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .8);
  } finally { URL.revokeObjectURL(url); }
}
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; const target = pickFor;
  if (!f || !target) return;
  let data; try { data = await compress(f); } catch { toast('Не удалось открыть фото'); return; }
  target.item.photoData = data;
  if (target.isNewScreen) { go('check', target.item); if (db.ai.key) runAI(); } else render();
});

async function saveItem() {
  const x = draft;
  if (!x.name.trim() && !x.photoData && !x.photo) { toast('Добавь фото или название'); return false; }
  if (x.photoData) { x.photo = 'ph' + uid(); await putPh(x.photo, x.photoData); }
  const {date, isNew, photoData, status, busy, ...item} = x;
  item.name = item.name.trim();
  const list = editDay(date).items, i = list.findIndex(v => v.id === item.id);
  if (i >= 0) list[i] = item; else list.push(item);
  save(); ui.stack = []; ui.route = date === today() ? 'today' : 'calendar';
  if (ui.route === 'calendar') ui.stack = [{route:'today', draft:null}];
  draft = null; render(); toast('Сохранено');
  return true;
}

// ---------- ИИ ----------
const PROMPT = 'Ты нутрициолог. Оцени калорийность и БЖУ порции еды по фото и/или описанию. Если на фото несколько блюд — суммируй всё вместе. Ответь ТОЛЬКО JSON без пояснений: {"name":"короткое название блюда по-русски","kcal":число,"protein":число,"fat":число,"carbs":число,"comment":"1 короткая фраза о допущениях"}. Числа — для всей порции целиком, белки/жиры/углеводы в граммах.';
// понятные объяснения вместо английского текста от сервиса
function aiError(status, message = '') {
  if (status === 429) return 'закончился бесплатный лимит, попробуй позже';
  if (status === 401 || status === 403 || /api key/i.test(message)) return 'ключ не подходит, проверь его в настройках';
  if (status >= 500) return 'сервис перегружен, попробуй ещё раз через минуту';
  if (/location is not supported/i.test(message)) return 'сервис недоступен в твоей стране';
  return message || 'ошибка ' + status;
}
async function askAI(item) {
  const {provider, key} = db.ai;
  const img = item.photoData || (item.photo ? await getPh(item.photo) : '');
  const b64 = img ? img.split(',')[1] : '';
  const text = PROMPT + (item.name ? `\nОписание от пользователя: ${item.name}` : '');
  let out;
  if (provider === 'claude') {
    const content = []; if (b64) content.push({type:'image', source:{type:'base64', media_type:'image/jpeg', data:b64}}); content.push({type:'text', text});
    const r = await fetch('https://api.anthropic.com/v1/messages', {method:'POST', headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'}, body:JSON.stringify({model:'claude-haiku-5-5', max_tokens:400, messages:[{role:'user', content}]})});
    const j = await r.json(); if (!r.ok) throw new Error(aiError(r.status, j.error?.message));
    out = j.content.map(c => c.text || '').join('');
  } else {
    const parts = [{text}]; if (b64) parts.push({inline_data:{mime_type:'image/jpeg', data:b64}});
    const body = JSON.stringify({contents:[{parts}], generationConfig:{responseMimeType:'application/json'}});
    // Google время от времени отключает старые модели: пробуем по очереди
    let r, j;
    for (const model of ['gemini-3.5-flash-lite', 'gemini-flash-latest']) {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {method:'POST', headers:{'content-type':'application/json','x-goog-api-key':key}, body});
      j = await r.json();
      if (r.ok || !(r.status === 404 || /no longer available|not found|not supported/i.test(j.error?.message || ''))) break;
    }
    if (!r.ok) throw new Error(aiError(r.status, j.error?.message));
    out = j.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    if (!out) throw new Error('пустой ответ, попробуй другое фото');
  }
  return JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
}
async function runAI() {
  const x = draft;
  if (!db.ai.key) { x.status = 'Для подсчёта добавь ключ ИИ в настройках. Пока можно вписать цифры вручную.'; render(); return; }
  if (!x.name && !x.photoData && !x.photo) { x.status = 'Добавь фото или напиши, что ты ела.'; render(); return; }
  x.busy = true; x.status = 'Считаю…'; render();
  try {
    const o = await askAI(x);
    x.name = x.name || o.name || '';
    x.kcal = Math.round(num(o.kcal)); x.p = Math.round(num(o.protein)); x.f = Math.round(num(o.fat)); x.c = Math.round(num(o.carbs));
    x.portion = 1; x.status = (o.comment ? o.comment + ' ' : '') + 'Это оценка, поправь при необходимости.';
  } catch (e) { x.status = 'ИИ не ответил: ' + (e instanceof TypeError ? 'нет интернета' : e.message); }
  x.busy = false;
  if (draft === x && ui.route === 'check') render();
}

// ---------- YouTube ----------
const ytId = url => (String(url).match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/|live\/)([\w-]{11})/) || [])[1] || '';
let ytReady;
function loadYT() {
  return ytReady || (ytReady = new Promise((res, rej) => {
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { ytReady = null; rej(new Error('offline')); }; document.head.append(s);
  }));
}
// длительность и название берём из самого плеера YouTube (скрытого)
async function videoInfo(id) {
  const YT = await loadYT();
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-500px;top:0;width:200px;height:120px';
  const el = document.createElement('div'); box.append(el); document.body.append(box);
  let player;
  try {
    return await new Promise((res, rej) => {
      const fail = setTimeout(() => rej(new Error('timeout')), 9000);
      player = new YT.Player(el, {videoId:id, events:{onReady: () => {
        const poll = setInterval(() => {
          const sec = player.getDuration?.() || 0;
          if (sec > 0) { clearInterval(poll); clearTimeout(fail); res({sec, title: player.getVideoData?.().title || ''}); }
        }, 250);
        setTimeout(() => clearInterval(poll), 9000);
      }, onError: () => { clearTimeout(fail); rej(new Error('video')); }}});
    });
  } finally { try { player?.destroy(); } catch {} box.remove(); }
}
async function setUrl(url) {
  const x = draft, id = ytId(url);
  x.url = url.trim();
  if (id === x.yt) return;
  x.yt = id; x.sec = 0; x.status = id ? 'Узнаю длительность…' : (url ? 'Это не похоже на ссылку YouTube.' : '');
  render();
  if (!id) return;
  try {
    const info = await videoInfo(id);
    if (x.yt !== id) return;
    x.sec = x.sec || info.sec; x.title = x.title || info.title; x.status = 'Время взято из видео';
  } catch { if (x.yt !== id) return; x.status = 'Не получилось узнать длительность, впиши минуты сама.'; }
  if (draft === x && ui.route === 'newvideo') render();
}

// ---------- копия ----------
async function exportAll() {
  const d = await idb, photos = {};
  await new Promise(res => { const c = d.transaction('p').objectStore('p').openCursor(); c.onsuccess = () => { const cu = c.result; if (cu) { photos[cu.key] = cu.value; cu.continue(); } else res(); }; });
  const copy = {...db, ai:{...db.ai, key:''}}; // ключ в копию не кладём
  const name = `dnevnik-${today()}.json`, file = new File([JSON.stringify({db:copy, photos})], name, {type:'application/json'});
  if (navigator.canShare?.({files:[file]})) { try { await navigator.share({files:[file]}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
}
$('#imp').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); if (!j.db) throw 0;
    if (!confirm('Заменить все текущие данные данными из копии?')) return;
    const key = db.ai.key; db = merge(j.db); db.ai.key = db.ai.key || key; save();
    for (const id in j.photos || {}) await putPh(id, j.photos[id]);
    render(); toast('Данные восстановлены');
  } catch { toast('Это не файл копии'); }
});

// ---------- цель ----------
const goalFor = k => ({kcal:k, p:Math.round(k*.05), f:Math.round(k*.035), c:Math.round(k*.125)});
function setupWheel(w) {
  const rows = [...w.children];
  // ближайшая строка к текущей цели (в старых данных число может быть не кратно 50)
  const start = rows.reduce((best, r, i) => Math.abs(r.dataset.kcal - db.goal.kcal) < Math.abs(rows[best].dataset.kcal - db.goal.kcal) ? i : best, 0);
  w.scrollTop = start * 40;
  let t, touched = false;
  // цель меняется только от действия человека, не от самой отрисовки
  for (const ev of ['pointerdown','touchstart','wheel']) w.addEventListener(ev, () => touched = true, {passive:true});
  w.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => {
    if (!touched || !w.isConnected) return;
    const i = Math.max(0, Math.min(rows.length-1, Math.round(w.scrollTop/40)));
    pickKcal(+rows[i].dataset.kcal);
  }, 120); });
  w.addEventListener('click', e => { const r = e.target.closest('[data-kcal]'); if (r) { touched = true; pickKcal(+r.dataset.kcal); w.scrollTo({top: rows.indexOf(r)*40, behavior:'smooth'}); } });
}
function pickKcal(k) {
  if (k === db.goal.kcal) return;
  db.goal = goalFor(k); save();
  document.querySelectorAll('[data-kcal]').forEach(r => r.classList.toggle('on', +r.dataset.kcal === k));
  if ($('#gp')) { $('#gp').textContent = db.goal.p + ' г'; $('#gf').textContent = db.goal.f + ' г'; $('#gc').textContent = db.goal.c + ' г'; }
}

// ---------- действия ----------
const diaryDay = d => db.diary[d] || (db.diary[d] = {text:'', mood:0});
const A = {
  tab: r => { ui.stack = []; ui.route = r; draft = null; render(); },
  go: r => go(r),
  back,
  photo: meal => {
    const onCheck = ui.route === 'check';
    const date = ['calendar','menu'].includes(ui.route) ? ui.date : today();
    pickPhoto({item: onCheck ? draft : newItem(meal, date), isNewScreen: !onCheck});
  },
  repick: () => pickPhoto({item: draft, isNewScreen: false}),
  item: (date, id) => { const i = foodDay(date).items.find(v => v.id === id); go('check', {...i, date, portion: i.portion || 1, photoData:'', isNew:false, status:''}); },
  delitem: async () => {
    if (!confirm('Удалить это блюдо?')) return;
    const list = editDay(draft.date).items, it = list.find(v => v.id === draft.id);
    editDay(draft.date).items = list.filter(v => v.id !== draft.id); save();
    const shared = Object.values(db.food).some(d => d.items.some(v => v.photo === it?.photo));
    if (it?.photo && !shared) await delPh(it.photo);
    back();
  },
  nextmeal: () => { draft.meal = MEALS[(MEALS.indexOf(draft.meal)+1) % MEALS.length]; render(); },
  portion: () => {
    const next = {0.5:1, 1:1.5, 1.5:2, 2:0.5}[draft.portion] || 1, k = next / draft.portion;
    for (const f of ['kcal','p','f','c']) draft[f] = Math.round(draft[f]*k);
    draft.portion = next; render();
  },
  ai: () => runAI(),
  dish: i => { const m = myMeals()[+i]; go('dish', {...m, id:uid(), date:today(), meal:mealNow(), portion:1, note:'', photoData:'', isNew:true, base:true}); },
  step: v => { draft.portion = Math.max(.5, Math.min(4, draft.portion + +v)); render(); },
  eat: () => {
    const {count, base, ...x} = draft, k = x.portion;
    for (const f of ['kcal','p','f','c']) x[f] = Math.round(x[f]*k);
    draft = x; saveItem();
  },
  filter: f => { ui.filter = f; render(); },
  day: d => { ui.date = d; render(); },
  entday: d => { ui.entDate = d; render(); },
  entmonth: n => {
    const [y,m] = ui.entMonth.split('-').map(Number); ui.entMonth = dstr(new Date(y, m-1 + +n, 1)).slice(0,7);
    // открываем последнюю запись этого месяца
    const last = Object.keys(db.diary).filter(k => k.startsWith(ui.entMonth) && (db.diary[k].text || db.diary[k].mood)).sort().pop();
    ui.entDate = last || (ui.entMonth === today().slice(0,7) ? today() : ui.entMonth + '-01'); render();
  },
  month: n => { const [y,m] = ui.month.split('-').map(Number); ui.month = dstr(new Date(y, m-1 + +n, 1)).slice(0,7); ui.date = ui.month === today().slice(0,7) ? today() : ui.month + '-01'; render(); },
  mark: () => go('mark', {ids:[...sportIds(today())]}),
  toggle: id => { draft.ids = draft.ids.includes(id) ? draft.ids.filter(v => v !== id) : [...draft.ids, id]; render(); },
  delvideo: id => { if (!confirm('Удалить это упражнение? Оно пропадёт и из истории.')) return; db.sport.videos = db.sport.videos.filter(v => v.id !== id); save(); render(); },
  group: g => { draft.group = g; render(); },
  paste: async () => { try { await setUrl(await navigator.clipboard.readText()); } catch { $('[data-url]').focus(); toast('Вставь ссылку в поле'); } },
  mood: (d, m) => { diaryDay(d).mood = +m; save(); render(); },
  emood: m => { diaryDay(draft.date).mood = MOODS.indexOf(m) + 1; save(); document.querySelectorAll('[data-act^="emood:"]').forEach(b => b.classList.toggle('on', b.dataset.act === 'emood:' + m)); },
  entry: d => go('entry', {date:d}),
  nextword: () => { ui.word++; render(); },
  find: () => { ui.find = !ui.find; render(); $('[data-search]')?.focus(); },
  delword: id => { const w = db.fr.vocab.find(v => v.id === id); if (!w || !confirm(`Удалить слово «${w.fr}»?`)) return; db.fr.vocab = db.fr.vocab.filter(v => v.id !== id); save(); render(); },
  topic: t => { draft.type = t; render(); },
  min: n => { draft.min = Math.max(5, Math.min(300, draft.min + +n)); render(); },
  provider: () => { db.ai.provider = db.ai.provider === 'gemini' ? 'claude' : 'gemini'; db.ai.key = ''; save(); render(); },
  export: exportAll,
  import: () => $('#imp').click()
};
const SWIPE = {
  saveitem: saveItem,
  describeai: () => {
    if (!draft.name.trim()) { toast('Напиши, что ты ела'); return false; }
    const item = draft; draft = item; ui.route = 'check'; render(); runAI();
  },
  savevideo: () => {
    const x = draft;
    if (!x.yt) { toast('Вставь ссылку на YouTube'); return false; }
    if (!x.sec) { toast('Впиши время в минутах'); return false; }
    db.sport.videos.push({id:uid(), yt:x.yt, url:`https://www.youtube.com/watch?v=${x.yt}`, title:x.title.trim() || 'Упражнение', sec:x.sec, group:x.group});
    save(); back(); toast('Добавлено');
  },
  savemark: () => { db.sport.log[today()] = draft.ids; save(); back(); toast('Сохранено'); },
  lesson: () => go('lesson', {min:db.fr.goalMin || 20, type:'Слова', words:'', note:''}),
  savelesson: () => { db.fr.sessions.push({id:uid(), date:today(), type:draft.type, min:draft.min, words:Math.round(num(draft.words)), note:draft.note.trim()}); save(); back(); toast('Занятие записано'); },
  saveword: () => {
    const fr = draft.fr.trim(), ru = draft.ru.trim();
    if (!fr || !ru) { toast('Заполни слово и перевод'); return false; }
    db.fr.vocab.push({id:uid(), fr, ru}); save(); back(); toast('Слово добавлено');
  }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, [name, ...args] = act.split(':'), from = ui.route;
  A[name]?.(...args);
  // лёгкий «отклик» на выбранном элементе после перерисовки
  if (ui.route !== from) return;
  document.querySelector(`[data-act="${CSS.escape(act)}"]`)?.classList.add('pop');
  if (name === 'entday' || name === 'entmonth') $('.dayentry')?.classList.add('fade');
  if (name === 'day' || name === 'month') document.querySelectorAll('.cal ~ div').forEach(x => x.classList.add('fade'));
});
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.draft) draft[d.draft] = t.value;
  else if (d.num) draft[d.num] = num(t.value);
  else if ('minutes' in d) draft.sec = Math.round(num(t.value)*60);
  else if ('entry' in d) { diaryDay(draft.date).text = t.value; save(); }
  else if (d.plan) { const day = editDay(ui.date); (day.plan || (day.plan = {}))[d.plan] = t.value; save(); $('#plansum').textContent = fmt(planKcal(ui.date)); }
  else if ('daynote' in d) { const day = editDay(ui.date); day.note = t.value; day.menu = ''; save(); }
  else if ('frgoal' in d) { db.fr.goalMin = Math.round(num(t.value)) || 20; save(); }
  else if ('level' in d) { db.fr.level = t.value.toUpperCase() || 'A1'; save(); }
  else if ('key' in d) { db.ai.key = t.value.trim(); save(); }
  else if ('url' in d) { if (ytId(t.value)) setUrl(t.value); else draft.url = t.value; }
  else if ('search' in d) { const q = t.value.toLowerCase(); document.querySelectorAll('[data-word]').forEach(r => r.style.display = r.dataset.word.includes(q) ? '' : 'none'); }
});
document.addEventListener('change', e => { if (e.target.matches('[data-url]')) setUrl(e.target.value); });

// ---------- свайп ----------
let drag = null;
document.addEventListener('pointerdown', e => {
  const s = e.target.closest('[data-swipe]'); if (!s || s.classList.contains('done')) return;
  const knob = $('i', s);
  drag = {s, knob, x:e.clientX, dx:0, max: s.clientWidth - knob.offsetWidth - 8};
  s.setPointerCapture(e.pointerId); s.classList.add('dragging');
});
document.addEventListener('pointermove', e => {
  if (!drag) return;
  drag.dx = Math.max(0, Math.min(drag.max, e.clientX - drag.x));
  drag.knob.style.transform = `translateX(${drag.dx}px)`;
  $('span', drag.s).style.opacity = 1 - drag.dx / drag.max;
});
async function endSwipe(cancel) {
  if (!drag) return;
  const {s, knob, dx, max} = drag; drag = null; s.classList.remove('dragging');
  const done = !cancel && dx > max*.7;
  const label = $('span', s), arrow = knob.innerHTML;
  if (done) {
    // доводим ползунок до края и показываем галочку, потом выполняем действие
    s.classList.add('done'); knob.style.transform = `translateX(${max}px)`; knob.innerHTML = ic('check', 22); label.style.opacity = 0;
    await new Promise(r => setTimeout(r, calm.matches ? 0 : 320));
    if (await SWIPE[s.dataset.swipe]() !== false) return;
    s.classList.remove('done'); knob.innerHTML = arrow;
  }
  knob.style.transform = ''; label.style.opacity = '';
}
document.addEventListener('pointerup', () => endSwipe(false));
document.addEventListener('pointercancel', () => endSwipe(true));
document.addEventListener('keydown', e => { const s = e.target.closest?.('[data-swipe]'); if (s && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); SWIPE[s.dataset.swipe](); } });

// без этого iPhone не показывает нажатое состояние кнопок
document.addEventListener('touchstart', () => {}, {passive:true});
render();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).catch(() => {});
