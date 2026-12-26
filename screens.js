'use strict';
// Каждый экран возвращает HTML. Состояние экрана — в ui, черновики — в draft.
const ui = {route:'today', stack:[], date:today(), month:today().slice(0,7), entDate:today(), entMonth:today().slice(0,7), word:0, find:false, filter:'Все'};
let draft = null;

const TABS = [['today','plate','Сегодня'],['sport','sport','Спорт'],['diary','book','Дневник'],['french','lang','Français']];
const rb = (act, icon, label) => `<button class="rb" data-act="${act}" aria-label="${label}">${ic(icon)}</button>`;
const header = (title, left, right) => `<header class="top">${left || '<span></span>'}<div class="title">${title}</div>${right || '<span></span>'}</header>`;
const backBtn = () => rb('back', 'back', 'Назад');
const calBtn = () => rb('go:calendar', 'cal', 'Календарь');
const nav = () => `<nav class="nav">${TABS.map(([r,i,t]) => `<button data-act="tab:${r}" class="${ui.route===r?'on':''}" aria-label="${t}">${ic(i,22)}${ui.route===r?t:''}</button>`).join('')}</nav>`;
const swipe = (act, label) => `<div class="swipe push" data-swipe="${act}" role="button" tabindex="0" aria-label="${label}"><i>${ic('arrow',22)}</i><span>${label}</span></div>`;
const chips = (list, on, act) => `<div class="chips">${list.map(x => `<button data-act="${act}:${x}" class="${on===x?'on':''}">${x}</button>`).join('')}</div>`;
const thumb = photo => photo ? `<span class="thumb"><img data-ph="${photo}" alt=""></span>` : `<span class="thumb">${ic('cam',18)}</span>`;
const chev = () => `<span class="mut">${ic('r',16)}</span>`;
const addThumb = () => `<span class="thumb add">${ic('plus',18)}</span>`;
const mealRow = (i, date) => `<button data-act="item:${date}:${i.id}">${thumb(i.photo)}<span class="grow"><b class="ell" style="font-weight:500">${esc(i.name || 'Без названия')}</b><span class="small mut">${i.meal}</span></span><span class="val">${fmt(i.kcal)}</span></button>`;
const addRow = meal => `<button data-act="photo:${meal}">${addThumb()}<span class="grow mut">Добавить<span class="small" style="display:block">${meal}</span></span>${chev()}</button>`;
const kv = (k, v, act) => `<button data-act="${act}"><span class="k grow">${k}</span><span style="font-weight:500">${v}</span>${chev()}</button>`;
const mealNow = () => { const h = new Date().getHours(); return h < 11 ? 'Завтрак' : h < 16 ? 'Обед' : h < 22 ? 'Ужин' : 'Перекус'; };
const vid = (v, big) => `<a class="vid" href="${esc(v.url)}" target="_blank" rel="noopener" aria-label="Открыть на YouTube: ${esc(v.title)}">${v.yt ? `<img src="https://i.ytimg.com/vi/${v.yt}/hqdefault.jpg" alt="" onerror="this.remove()">` : ''}<span class="go">${ic('ext',12)}</span>${big && v.sec ? `<span class="dur">${Math.floor(v.sec/60)}:${pad(Math.round(v.sec%60))}</span>` : ''}</a>`;
const mins = sec => `${Math.round(sec/60)} мин`;
const hm = m => m >= 60 ? `${Math.floor(m/60)} ч ${m%60} мин` : `${m} мин`;
const bars = (days, value, cls) => { const vals = days.map(value), mx = Math.max(...vals, 1); return `<div class="bars">${days.map((d,i) => `<div class="${d===today()?cls:''}"><em><i style="height:${Math.round(vals[i]/mx*100)}%"></i></em>${days.length<8?['вс','пн','вт','ср','чт','пт','сб'][parse(d).getDay()]:''}</div>`).join('')}</div>`; };
const lastDays = n => [...Array(n)].map((_, i) => shift(today(), i-n+1));
const weekDays = () => { const d = today(), wd = (parse(d).getDay()+6)%7; return [...Array(7)].map((_, i) => shift(d, i-wd)); };

const planKcal = d => { const plan = foodDay(d).plan || {}, known = myMeals(); return MEALS.reduce((a, m) => a + (known.find(x => x.name.trim().toLowerCase() === (plan[m] || '').trim().toLowerCase())?.kcal || 0), 0); };

const S = {
  today() {
    const d = today(), D = foodDay(d), t = sum(d), g = db.goal, left = g.kcal - t.k;
    const macro = (n, v, goal, col) => `<div class="macro"><b>${n}</b><div style="height:4px;border-radius:2px;background:#ececeb;margin:8px 0 6px"><div class="fill" style="height:4px;border-radius:2px;background:${col};width:${Math.min(100, goal ? v/goal*100 : 0)}%"></div></div><span>${v > goal ? 'сверх ' + fmt(v-goal) : 'ещё ' + fmt(goal-v)} г</span></div>`;
    return header(`Сегодня, ${dayName(d)}`, calBtn(), rb('go:settings','gear','Настройки')) +
      `<div class="dial">${cutlery(FORK)}<div class="ring">${ticks(240, g.kcal ? Math.min(1, t.k/g.kcal) : 0)}<div class="num"><b>${fmt(Math.abs(left))}</b><span class="small mut">${left < 0 ? 'ккал сверх цели' : 'ккал осталось'}</span><span class="small mut">из ${fmt(g.kcal)}</span></div></div>${cutlery(SPOON, true)}</div>
      <div class="three"><button class="tile" data-act="go:describe">${ic('text',22)}Описать</button><button class="tile" data-act="photo">${ic('cam',22)}Фото</button><button class="tile" data-act="go:meals">${ic('grid',22)}Мои блюда</button></div>
      <div class="three">${macro('Белки',t.p,g.p,'#c49aa8')}${macro('Жиры',t.f,g.f,'#8fa8e6')}${macro('Углев.',t.c,g.c,'#c3aae6')}</div>
      <div class="card rows">${D.items.length ? D.items.map(i => mealRow(i, d)).join('') : ['Завтрак','Обед'].map(addRow).join('')}</div>
      <div class="card rows">${kv('Меню дня', '', 'go:menu')}</div>` + nav();
  },

  check() {
    const x = draft;
    const field = (k, label) => `<label><input inputmode="decimal" data-num="${k}" value="${x[k] || ''}" placeholder="0" aria-label="${label}">${label}</label>`;
    return header('Проверь блюдо', backBtn(), x.isNew ? '' : rb('delitem','trash','Удалить')) +
      `<section class="dark"><div class="dhead"><button class="tag" data-act="nextmeal">${x.meal}</button><button data-act="repick" aria-label="Заменить фото">${ic('cam')}</button></div>
        <div class="round" data-act="repick">${x.photoData ? `<img src="${x.photoData}" alt="Фото блюда">` : x.photo ? `<img data-ph="${x.photo}" alt="Фото блюда">` : ic('cam',40)}</div>
        <input class="c" data-draft="name" value="${esc(x.name)}" placeholder="Название блюда" aria-label="Название блюда">
        <div class="panel">${field('kcal','ккал')}${field('p','белки, г')}${field('f','жиры, г')}${field('c','углев., г')}</div></section>
      <p class="lead small">${esc(x.status || 'Цифры можно поправить вручную')}</p>
      <div class="card rows"><button data-act="portion"><span class="k grow">Порция</span><span style="font-weight:500">${String(x.portion).replace('.',',')} ${x.portion === 1 ? 'тарелка' : 'тарелки'}</span>${chev()}</button>
        <label><span class="k">Заметка</span><input data-draft="note" value="${esc(x.note)}" placeholder="Добавить"></label></div>
      <button class="black" data-act="ai" ${x.busy?'disabled':''}>${x.busy ? 'Считаю…' : 'Посчитать с ИИ'}</button>` +
      swipe('saveitem','Сохранить');
  },

  dish() {
    const x = draft, n = v => fmt(v * x.portion);
    return `<div></div><div class="sheet"><button data-act="back" aria-label="Закрыть" style="height:20px"><div class="handle"></div></button>
      <div class="photo">${x.photo ? `<img data-ph="${x.photo}" alt="">` : ic('plate',96)}</div>
      <div><h1 style="font-size:24px;line-height:30px">${esc(x.name)}</h1><p style="margin-top:8px"><b style="font-size:24px">${n(x.kcal)}</b> <span class="k">ккал</span></p></div>
      <div class="rows"><div><span class="k grow">Белки</span><b style="font-weight:500">${n(x.p)} г</b></div><div><span class="k grow">Жиры</span><b style="font-weight:500">${n(x.f)} г</b></div><div><span class="k grow">Углеводы</span><b style="font-weight:500">${n(x.c)} г</b></div><button data-act="nextmeal"><span class="k grow">Приём пищи</span><b style="font-weight:500">${x.meal}</b>${chev()}</button></div>
      <div class="bottom push"><div class="stepper"><button data-act="step:-0.5" aria-label="Меньше">${ic('minus')}</button>${String(x.portion).replace('.',',')}<button data-act="step:0.5" aria-label="Больше">${ic('plus')}</button></div><button class="black grow" data-act="eat">В дневник</button></div></div>`;
  },

  describe() {
    const recent = myMeals().slice(0, 4);
    return header('Опиши блюдо', backBtn()) +
      `<section class="dark" style="min-height:220px"><div class="dhead"><button class="tag" data-act="nextmeal">${draft.meal}</button>${ic('pen')}</div>
        <textarea data-draft="name" rows="4" placeholder="Например: гречка с курицей и огурцом, одна тарелка" aria-label="Описание блюда">${esc(draft.name)}</textarea></section>` +
      `<div class="swipe" data-swipe="describeai" role="button" tabindex="0" aria-label="Посчитать с ИИ"><i>${ic('arrow',22)}</i><span>Посчитать с ИИ</span></div>` +
      (recent.length ? `<div class="rows">${recent.map((m,i) => `<button data-act="dish:${i}"><span class="grow ell">${esc(m.name)}</span><span class="val">${fmt(m.kcal)}</span></button>`).join('')}</div>` : '');
  },

  meals() {
    const all = myMeals();
    const list = all.filter(m => ui.filter === 'Все' || m.meal === ui.filter);
    const fav = all[0];
    return header('Мои блюда', backBtn(), rb('photo','plus','Добавить блюдо')) + (fav ?
      `<button class="dark c" data-act="dish:0"><div class="dhead"><span class="tag">Любимое</span></div><div class="round" style="width:160px;height:160px">${fav.photo ? `<img data-ph="${fav.photo}" alt="">` : ic('plate',80)}</div><div>${esc(fav.name)}</div><div class="small dim">${fmt(fav.kcal)} ккал · ${fav.count} ${plural(fav.count,'раз','раза','раз')}</div></button>
       ${chips(['Все',...MEALS], ui.filter, 'filter')}
       <div class="rows">${list.map(m => `<button data-act="dish:${all.indexOf(m)}">${thumb(m.photo)}<span class="grow"><b class="ell" style="font-weight:500">${esc(m.name)}</b><span class="small mut">${m.meal} · ${m.count} ${plural(m.count,'раз','раза','раз')}</span></span><span class="val">${fmt(m.kcal)}</span></button>`).join('')}</div>`
      : `<p class="lead push">Здесь соберутся блюда, которые ты добавишь в дневник.</p><button class="black push" data-act="photo">Добавить первое блюдо</button>`);
  },

  menu() {
    const d = ui.date, D = foodDay(d), plan = D.plan || {}, known = myMeals(), kcal = planKcal(d);
    return header('Меню дня', backBtn()) +
      `<div><p class="lead">Запланировано на ${dayName(d)}</p><div class="huge" id="plansum">${fmt(kcal)}</div><p class="lead mut">из ${fmt(db.goal.kcal)} ккал</p></div>
      <div class="rows">${MEALS.map(m => `<label><span class="k">${m}</span><input data-plan="${m}" value="${esc(plan[m])}" placeholder="Добавить" list="known"></label>`).join('')}</div>
      <datalist id="known">${known.map(m => `<option value="${esc(m.name)}">`).join('')}</datalist>
      <section class="dark"><div class="dhead"><span class="tag">Заметка дня</span>${ic('pen')}</div><textarea data-daynote rows="4" placeholder="Что купить, как самочувствие, сколько воды…" aria-label="Заметка дня">${esc(D.note || D.menu)}</textarea></section>
      <button class="black push" data-act="photo">Добавить блюдо</button>`;
  },

  calendar() {
    const [y, m] = ui.month.split('-').map(Number);
    const offset = (new Date(y, m-1, 1).getDay()+6)%7, len = new Date(y, m, 0).getDate();
    let cells = ['пн','вт','ср','чт','пт','сб','вс'].map(w => `<span class="wd">${w}</span>`).join('') + '<span></span>'.repeat(offset);
    for (let n = 1; n <= len; n++) {
      const d = `${ui.month}-${pad(n)}`, k = sum(d).k, sel = d === ui.date;
      cells += `<button data-act="day:${d}" class="${sel?'sel':''} ${d>today()?'future':''}" aria-label="${dayName(d)}"><b>${n}</b><small class="${k>db.goal.kcal?'over':''}">${k ? Math.round(k) : '&nbsp;'}</small><span class="dots">${frMin(d)?'<i style="background:var(--blue)"></i>':''}${sportIds(d).length?'<i style="background:var(--rose)"></i>':''}</span></button>`;
    }
    const d = ui.date, D = foodDay(d), empty = MEALS.slice(0,3).filter(x => !D.items.some(i => i.meal === x));
    const pill = (col, name, v) => `<span><i style="background:${col}"></i>${name} <b>${v} мин</b></span>`;
    return header(`<button data-act="month:-1" aria-label="Предыдущий месяц">${ic('l',18)}</button>${MONTHS_NOM[m-1]} ${y}<button data-act="month:1" aria-label="Следующий месяц">${ic('r',18)}</button>`, backBtn()) +
      `<div class="cal">${cells}</div>
      <div><p class="lead">Съедено за ${dayName(d)}</p><div class="huge">${fmt(sum(d).k)}</div><p class="lead mut">из ${fmt(db.goal.kcal)} ккал</p></div>
      ${frMin(d) || sportMin(d) ? `<div class="pills">${frMin(d)?pill('var(--blue)','Французский',frMin(d)):''}${sportIds(d).length?pill('var(--rose)','Спорт',sportMin(d)):''}</div>` : ''}
      <div class="rows">${D.items.map(i => mealRow(i, d)).join('')}${d <= today() ? empty.slice(0, D.items.length ? 1 : 3).map(addRow).join('') : ''}</div>`;
  },

  sport() {
    const d = today(), ids = sportIds(d), all = db.sport.videos, week = weekDays();
    const total = week.reduce((a, x) => a + sportMin(x), 0);
    return header('Спорт', calBtn(), rb('go:newvideo','plus','Добавить упражнение')) +
      `<div><p class="lead">Сегодня занималась</p><div class="huge">${sportMin(d)} мин</div><p class="lead mut small">${ids.length} ${plural(ids.length,'упражнение','упражнения','упражнений')}</p></div>
      ${ids.length ? `<div class="rows">${ids.map(id => { const v = video(id); return `<div>${vid(v)}<span class="grow"><b class="ell" style="font-weight:500">${esc(v.title)}</b><span class="small mut">${mins(v.sec)}</span></span></div>`; }).join('')}</div>` : ''}
      <button class="black" data-act="${all.length ? 'mark' : 'go:newvideo'}">${all.length ? 'Отметить, что делала' : 'Добавить видео с YouTube'}</button>
      ${all.length ? `<div class="h2">Мои упражнения<button data-act="go:videos">Все ${all.length}</button></div><div class="grid2">${all.slice(-2).reverse().map(v => `<div>${vid(v, true)}<p class="ell">${esc(v.title)}</p></div>`).join('')}</div>` : ''}
      <button class="dark" data-act="go:history" style="text-align:left;border-radius:44px"><div class="dim small">За неделю</div><b style="font-size:22px">${hm(total)}</b>${bars(week, sportMin, '')}<div class="small" style="margin-top:8px">Вся история ›</div></button>` + nav();
  },

  videos() {
    return header('Мои упражнения', backBtn()) +
      `<div class="grid2">${db.sport.videos.map(v => `<div>${vid(v, true)}<p class="ell">${esc(v.title)}</p><button class="small mut" data-act="delvideo:${v.id}" style="padding:4px">Удалить</button></div>`).join('')}</div>
      <button class="black push" data-act="go:newvideo">Добавить по ссылке</button>`;
  },

  newvideo() {
    const x = draft;
    return header('Новое упражнение', backBtn()) +
      `<div class="field"><input data-url value="${esc(x.url)}" placeholder="Ссылка на YouTube" aria-label="Ссылка на YouTube" autocapitalize="off" autocomplete="off"><button data-act="paste" style="font-weight:600;font-size:14px">Вставить</button></div>
      ${x.yt ? vid(x, true) : '<p class="lead mut">Вставь ссылку, и появится превью.</p>'}
      <div class="rows"><label><span class="k">Название</span><input data-draft="title" value="${esc(x.title)}" placeholder="Например: пресс за 10 минут"></label>
        <label><span class="k">Время, мин</span><input data-minutes inputmode="decimal" value="${x.sec ? Math.round(x.sec/6)/10 : ''}" placeholder="из видео"></label></div>
      <p class="small mut c">${esc(x.status || '')}</p>
      <div class="h2">Что тренирует</div>${chips(GROUPS, x.group, 'group')}` + swipe('savevideo','Сохранить');
  },

  mark() {
    const all = db.sport.videos, sel = draft.ids, total = all.filter(v => sel.includes(v.id)).reduce((a, v) => a + v.sec, 0);
    return header('Сегодня делала', backBtn(), rb('go:newvideo','plus','Добавить упражнение')) +
      `<p class="lead">Отметь упражнения за ${dayName(today())}</p>
      <div class="rows">${all.map(v => `<button data-act="toggle:${v.id}" aria-pressed="${sel.includes(v.id)}"><span class="vid">${v.yt?`<img src="https://i.ytimg.com/vi/${v.yt}/hqdefault.jpg" alt="" onerror="this.remove()">`:''}</span><span class="grow"><b class="ell" style="font-weight:500">${esc(v.title)}</b><span class="small mut">${mins(v.sec)}</span></span><span class="check ${sel.includes(v.id)?'on':''}">${sel.includes(v.id)?ic('check',16):''}</span></button>`).join('')}</div>
      <p class="c push" style="font-weight:600;font-size:15px">Выбрано ${sel.length} · ${mins(total)}</p>` + swipe('savemark','Сохранить').replace(' push','');
  },

  history() {
    const days = lastDays(14), avg = Math.round(days.reduce((a, d) => a + sportMin(d), 0) / 14);
    const prev = Math.round(lastDays(28).slice(0,14).reduce((a, d) => a + sportMin(d), 0) / 14), diff = avg - prev;
    return header('Время занятий', backBtn()) +
      `<div><p class="lead">В среднем в день за две недели</p><div class="huge">${avg} мин</div><p class="lead mut">${prev ? (diff ? `на ${Math.abs(diff)} мин ${diff>0?'больше':'меньше'}, чем раньше` : 'столько же, сколько раньше') : '&nbsp;'}</p></div>
      <section class="dark"><div class="dhead"><span class="tag">14 дней</span></div>${bars(days, sportMin, 'now')}</section>
      <div class="rows">${days.slice().reverse().map(d => `<div><span class="k grow">${dayName(d)}</span><b style="font-weight:500">${sportMin(d) ? sportMin(d)+' мин' : 'отдых'}</b></div>`).join('')}</div>`;
  },

  diary() {
    const d = today(), e = db.diary[d] || {text:'', mood:0};
    const past = Object.keys(db.diary).filter(k => k !== d && (db.diary[k].text || db.diary[k].mood)).sort().reverse().slice(0,2);
    return header('Дневник', calBtn(), rb('entry:'+d,'pen','Написать')) +
      `<p class="lead">Как прошёл день?</p>
      <div class="carousel">${MOODS.map((m,i) => `<button data-act="mood:${d}:${i+1}" class="${(e.mood||3)===i+1?'on':''}" aria-pressed="${e.mood===i+1}">${m}</button>`).join('')}</div>
      <button class="dark" data-act="entry:${d}" style="text-align:left;min-height:220px;display:block"><div class="dhead"><span class="tag">${dayName(d)}</span>${ic('pen')}</div><p style="margin-top:22px;font-size:18px;line-height:26px;white-space:pre-wrap;max-height:130px;overflow:hidden" class="${e.text?'':'dim'}">${esc(e.text || 'Напиши пару строк о сегодняшнем дне')}</p></button>
      <div class="rows">${past.map(k => kv(dayName(k), `<span class="ell" style="max-width:190px">${esc(db.diary[k].text || MOODS[db.diary[k].mood-1])}</span>`, 'entry:'+k)).join('')}${kv('Все записи','','go:entries')}</div>` + nav();
  },

  entry() {
    const d = draft.date, e = db.diary[d] || {text:'', mood:0};
    return header(dayName(d), backBtn(), rb('back','check','Готово')) +
      `<p class="lead">Как прошёл день?</p>${chips(MOODS, MOODS[e.mood-1], 'emood')}
      <section class="dark" style="flex:1 0 320px;display:flex;flex-direction:column"><div class="dhead"><span class="tag">Мой день</span>${ic('pen')}</div><textarea data-entry style="flex:1" placeholder="Что было, о чём думаешь, чего хочется…" aria-label="Запись">${esc(e.text)}</textarea></section>`;
  },

  entries() {
    const [y, m] = ui.entMonth.split('-').map(Number);
    const offset = (new Date(y, m-1, 1).getDay()+6)%7, len = new Date(y, m, 0).getDate();
    let cells = ['пн','вт','ср','чт','пт','сб','вс'].map(w => `<span class="wd">${w}</span>`).join('') + '<span></span>'.repeat(offset);
    for (let n = 1; n <= len; n++) {
      const d = `${ui.entMonth}-${pad(n)}`, e = db.diary[d], has = e && (e.text || e.mood), future = d > today();
      cells += `<button data-act="entday:${d}" class="${d===ui.entDate?'sel':''} ${future?'future':''}" ${future?'disabled':''} aria-label="${dayName(d)}${has?', есть запись':''}" aria-pressed="${d===ui.entDate}"><b>${n}</b>${has?`<i class="md m${e.mood||0}"></i>`:''}</button>`;
    }
    const d = ui.entDate, e = db.diary[d] || {text:'', mood:0};
    return header(`<button data-act="entmonth:-1" aria-label="Предыдущий месяц">${ic('l',18)}</button>${MONTHS_NOM[m-1]} ${y}<button data-act="entmonth:1" aria-label="Следующий месяц">${ic('r',18)}</button>`, backBtn(), rb('entry:'+today(),'plus','Новая запись')) +
      `<div class="cal moods">${cells}</div>
      <button class="dayentry" data-act="entry:${d}"><span class="dhead"><span><b>${dayName(d)}</b><span class="mut">${e.mood ? MOODS[e.mood-1] : ''}</span></span><span class="mut">${ic('pen')}</span></span><p class="${e.text?'':'mut'}">${esc(e.text || 'В этот день записи нет. Нажми, чтобы написать.')}</p></button>`;
  },

  french() {
    const F = db.fr, st = streak(d => frMin(d) > 0), week = lastDays(7).reduce((a,d) => a + frMin(d), 0);
    const total = F.sessions.reduce((a,s) => a + s.min, 0);
    const w = F.vocab.length ? F.vocab[ui.word % F.vocab.length] : {fr:'Bonjour', ru:'здравствуйте'};
    return header(`Français · ${F.level}`, calBtn(), rb('go:settings','gear','Настройки')) +
      `<div class="hero">${dust()}<p class="lead">Серия</p><div class="huge">${st} ${plural(st,'день','дня','дней')}</div></div>
      <section class="dark" style="min-height:208px"><div class="dhead"><span class="tag">Слово дня</span></div><p style="font-size:40px;font-weight:600;margin-top:22px;line-height:1.15;overflow-wrap:anywhere">${esc(w.fr)}</p><div style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px"><p class="dim">${esc(w.ru)}</p><button class="rb" style="color:var(--ink)" data-act="nextword" aria-label="Следующее слово">${ic('arrow')}</button></div></section>
      <div class="rows"><div><span class="k grow">За неделю</span><b style="font-weight:500">${week} мин</b></div>${kv('В словаре', `${F.vocab.length} ${plural(F.vocab.length,'слово','слова','слов')}`, 'go:vocab')}<div><span class="k grow">Всего</span><b style="font-weight:500">${String(Math.round(total/6)/10).replace('.',',')} ч</b></div></div>
      ${swipe('lesson','Записать занятие')}` + nav();
  },

  lesson() {
    const x = draft;
    return header('Занятие', backBtn()) +
      `<div class="hero">${dust()}<p class="lead">Сегодня</p><div style="display:flex;align-items:center;justify-content:space-between">${rb('min:-5','minus','Меньше')}<div class="huge">${x.min} мин</div>${rb('min:5','plus','Больше')}</div></div>
      <section class="dark"><div class="dhead"><span class="tag">Что делала</span></div>${chips(TOPICS, x.type, 'topic')}</section>
      <div class="rows"><label><span class="k">Новых слов</span><input data-draft="words" inputmode="numeric" value="${x.words || ''}" placeholder="0"></label><label><span class="k">Заметка</span><input data-draft="note" value="${esc(x.note)}" placeholder="Добавить"></label></div>` + swipe('savelesson','Сохранить');
  },

  vocab() {
    const V = db.fr.vocab.slice().reverse();
    const w = db.fr.vocab.length ? db.fr.vocab[ui.word % db.fr.vocab.length] : null;
    return header('Словарь', backBtn(), rb('go:word','plus','Новое слово')) + (w ?
      `<section class="dark"><div class="dhead"><span class="tag">Повторить</span><button data-act="find" aria-label="Поиск">${ic('search')}</button></div><p style="font-size:40px;font-weight:600;margin-top:18px;overflow-wrap:anywhere">${esc(w.fr)}</p><div style="display:flex;justify-content:space-between;align-items:flex-end"><p class="dim">${esc(w.ru)}</p><button class="rb" style="color:var(--ink)" data-act="nextword" aria-label="Следующее слово">${ic('arrow')}</button></div></section>
       ${ui.find ? `<div class="field">${ic('search',18)}<input data-search placeholder="Найти слово" aria-label="Найти слово"></div>` : ''}
       <div class="rows">${V.map(x => `<button data-act="delword:${x.id}" data-word="${esc((x.fr+' '+x.ru).toLowerCase())}"><b class="grow" style="font-weight:500">${esc(x.fr)}</b><span class="k">${esc(x.ru)}</span></button>`).join('')}</div>`
      : `<p class="lead">Добавь первое слово, и оно появится здесь.</p><button class="black push" data-act="go:word">Новое слово</button>`);
  },

  word() {
    return header('Новое слово', backBtn()) +
      `<section class="dark"><div class="dhead"><span class="tag">По-французски</span></div><input data-draft="fr" value="${esc(draft.fr)}" placeholder="Bonsoir" aria-label="Слово по-французски" style="font-size:40px;font-weight:600;margin:18px 0 6px" autocapitalize="off">
        <label class="panel" style="display:block;text-align:left;margin-bottom:-16px"><span class="small dim">Перевод</span><input data-draft="ru" value="${esc(draft.ru)}" placeholder="добрый вечер" aria-label="Перевод"></label></section>` + swipe('saveword','Добавить слово').replace(' push','');
  },

  settings() {
    const g = db.goal, a = db.ai;
    return header('Настройки', backBtn()) +
      `<div class="dial mini"><div class="ring">${ticks(180, 1, 41)}<div class="num"><b>${fmt(g.kcal)}</b><span class="small mut">цель, ккал</span></div></div></div>
      <div class="rows">${kv('Калории и БЖУ', `${g.p} · ${g.f} · ${g.c}`, 'go:goal')}
        <label><span class="k">Французский, мин в день</span><input data-frgoal inputmode="numeric" value="${db.fr.goalMin}"></label>
        <label><span class="k">Уровень языка</span><input data-level value="${esc(db.fr.level)}" maxlength="2"></label>
        ${kv('Подсчёт с ИИ', a.provider === 'gemini' ? 'Gemini' : 'Claude', 'provider')}
        <label><span class="k">Ключ</span><input data-key type="password" autocomplete="off" value="${esc(a.key)}" placeholder="Вставить"></label>
        ${kv('Сохранить копию','','export')}${kv('Восстановить из копии','','import')}</div>
      <p class="small mut c">${a.provider === 'gemini' ? 'Бесплатный ключ: aistudio.google.com → Get API key.' : 'Ключ Claude платный: console.anthropic.com.'} Ключ и фото уходят только в выбранный сервис, когда ты нажимаешь «Посчитать».</p>
      <p class="small mut c push">Записи и фото хранятся на телефоне</p>`;
  },

  goal() {
    const g = db.goal; let w = '';
    for (let k = 1200; k <= 3500; k += 50) w += `<div data-kcal="${k}" class="${k===g.kcal?'on':''}">${k} ккал</div>`;
    return `<header class="top">${backBtn()}<span></span><span></span></header>
      <div><h1 style="font-size:34px">Цель на день</h1><p class="k">По ней считается остаток калорий.</p></div>
      <div class="wheel" data-wheel>${w}</div>
      <div><b style="font-size:15px">Белки, жиры и углеводы</b><p class="small mut">Средние значения — подставляются сами</p></div>
      <div class="three stat"><div><b id="gp">${g.p} г</b><span>Белки</span></div><div><b id="gf">${g.f} г</b><span>Жиры</span></div><div><b id="gc">${g.c} г</b><span>Углеводы</span></div></div>
      <p class="small mut">Это ориентир, а не медицинская рекомендация</p>
      <button class="black push" data-act="back">Готово</button>`;
  }
};
