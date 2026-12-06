const app = document.querySelector('#app');
const dialog = document.querySelector('#pause-dialog');
const notice = document.querySelector('#notice');
const listKey = 'word-relay.lists';
const fighters = {
  courier: { name: '疾风信使', special: '回旋疾拳' },
  boxer: { name: '红岩拳手', special: '重拳风暴' },
  acrobat: { name: '紫燕', special: '燕返连击' },
  robot: { name: '发条阿金', special: '发条重击' }
};
const keys = ['ASDF', 'JKL;'];
const settings = { list: builtinLists[0].id, mode: 'en', seconds: 10, maxHp: 2000,
  left: '', right: '', leftSkin: 'courier', rightSkin: 'boxer' };
let custom = [];
let listFilter = '全部';
let listPage = 0;
let missedPages = [0, 0];
let screen = 'home';
let match;
let players;
let views;
let matchTimer;
let musicTimer;
let musicStep = 0;
let sound = false;
let audio;
let warningTimer;

const sanitize = (value) => String(value).replace(/[&<>"']/g,
  (token) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[token]);
const lists = () => builtinLists.concat(custom);
const selectedList = () => lists().find((list) => list.id === settings.list) || builtinLists[0];

try {
  const stored = JSON.parse(localStorage.getItem(listKey) || '[]');
  custom = stored.map((list) => ({ ...readList(list), id: list.id }));
} catch {
  custom = [];
}

function readList(list) {
  const name = typeof list?.name === 'string' ? list.name.trim() : '';
  if (!name || name.length > 40) throw new Error('词表名称需要 1 到 40 个字符。');
  return { name, grade: '自定义', words: Relay.validateWords(list.words) };
}

function saveLists(next) {
  custom = next;
  try {
    localStorage.setItem(listKey, JSON.stringify(custom));
    message('词表已保存在此浏览器。');
  } catch {
    message('当前浏览器无法保存词表。关闭页面前请导出备份。');
  }
}

function message(text) {
  clearTimeout(warningTimer);
  notice.textContent = text;
  notice.hidden = false;
  warningTimer = setTimeout(() => { notice.hidden = true; }, 5200);
}

function display(next, html) {
  screen = next;
  document.body.dataset.screen = next;
  app.innerHTML = html;
  app.className = next;
  const playing = screen === 'battle';
  document.querySelector('[data-action="lists"]').disabled = playing;
  document.querySelector('[data-action="home"]').disabled = playing;
  updateSoundButtons();
}

function updateSoundButtons() {
  document.querySelectorAll('[data-action="sound"]').forEach((button) => {
    button.setAttribute('aria-pressed', String(sound));
    button.textContent = sound ? '音效开' : '音效';
  });
}

function choices(name, options) {
  return options.map(([value, label]) => `<label class="choice">
    <input type="radio" name="${name}" value="${value}" ${String(settings[name]) === String(value) ? 'checked' : ''}>
    <span>${label}</span></label>`).join('');
}

function fighterImage(id, pose = 'idle') {
  return `<img class="fighter-img fighter-${pose}" src="${fighterArt[id][pose]}" alt="" draggable="false">`;
}

function playerSetup(side, name) {
  return `<fieldset class="entrant ${side}">
    <legend><span class="side-dot"></span>${name}</legend>
    <input aria-label="${name}名字" name="${side}" maxlength="16" value="${sanitize(settings[side])}" placeholder="${name}">
    <div class="skins" aria-label="${name}角色">${Object.entries(fighters).map(([id, fighter]) =>
    `<label class="skin"><input type="radio" name="${side}Skin" aria-label="${fighter.name}" value="${id}"
      ${settings[side + 'Skin'] === id ? 'checked' : ''}><span>${fighterImage(id)}<b>${fighter.name}</b></span></label>`).join('')}</div>
  </fieldset>`;
}

function home() {
  display('home', `<section class="front-stage">
    <div class="intro-copy">
      <h1>词力<span>格斗</span></h1>
      <p>双人同屏，答对就出拳。</p>
      <div class="title-actions">
        <button class="primary" data-action="setup">开始对战 <span aria-hidden="true">↗</span></button>
        <button class="ghost" data-action="lists">词表管理</button>
      </div>
    </div>
    <div class="hero-cast" aria-hidden="true">
      <div class="hero-left">${fighterImage('courier')}</div>
      <div class="hero-right">${fighterImage('boxer')}</div>
    </div>
    <footer>同屏双人 <span>·</span> 离线可用</footer>
  </section>
  `);
}

function setupPage() {
  const list = selectedList();
  settings.list = list.id;
  display('setup-view', `<div class="page-heading"><h1>开局设置</h1><button class="ghost" data-action="home">返回首页</button></div>
  <form id="settings-form" class="setup">
    <section class="panel vocabulary">
      <label class="list-field">练习词表<select name="list">
        ${lists().map((item) => `<option value="${sanitize(item.id)}" ${item.id === list.id ? 'selected' : ''}>
          ${sanitize(item.name)} · ${item.words.length} 词</option>`).join('')}
      </select></label>
      <div class="featured-lists" aria-label="内置词表">${builtinLists.map((item) => `<button type="button"
        class="ghost list-tile" data-action="pick-list" data-id="${item.id}" aria-pressed="${item.id === list.id}">
        <strong>${item.name}</strong><span>${item.grade} · ${item.words.length} 词</span></button>`).join('')}</div>
    </section>
    <section class="panel setup-profile">
      <div class="rules">
        <fieldset><legend>出题方向</legend><div class="choices">${choices('mode',
          [['en', '英 → 中'], ['zh', '中 → 英'], ['mix', '混合']])}</div></fieldset>
        <fieldset><legend>每题限时</legend><div class="choices">${choices('seconds',
          [[5, '5 秒'], [8, '8 秒'], [10, '10 秒'], [15, '15 秒'], [0, '不限时']])}</div></fieldset>
        <fieldset><legend>对局长度</legend><div class="choices">${choices('maxHp',
          [[1200, '短局'], [2000, '标准'], [3000, '长局']])}</div></fieldset>
      </div>
      <div class="lineup">
        <div class="panel-title"><h2>选手准备</h2></div>
        <div class="entrants">${playerSetup('left', '左侧选手')}${playerSetup('right', '右侧选手')}</div>
      </div>
    </section>
    <div class="setup-footer"><p>支持触控和键盘</p><button class="primary start" type="submit">开战 <span aria-hidden="true">↗</span></button></div>
  </form>`);
}

function pickList(id) {
  settings.list = id;
  app.querySelector('select[name="list"]').value = id;
  app.querySelectorAll('[data-action="pick-list"]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.id === id));
  });
}

function pager(action, page, count, side) {
  if (count < 2) return '';
  return `<div class="pager" aria-label="翻页">
    <button type="button" class="ghost" data-action="${action}" data-id="${page - 1}" data-side="${side ?? ''}"
      aria-label="上一页" ${page === 0 ? 'disabled' : ''}>‹</button>
    <span>${page + 1} / ${count}</span>
    <button type="button" class="ghost" data-action="${action}" data-id="${page + 1}" data-side="${side ?? ''}"
      aria-label="下一页" ${page >= count - 1 ? 'disabled' : ''}>›</button>
  </div>`;
}

function listsPage() {
  const filtered = lists().filter((list) => listFilter === '全部' || list.grade === listFilter);
  const pageSize = innerHeight < 500 ? (innerWidth < 620 ? 2 : 3) : innerWidth < 740 ? 4 : 6;
  const count = Math.ceil(filtered.length / pageSize);
  listPage = Math.min(listPage, Math.max(0, count - 1));
  display('lists', `<div class="page-heading">
    <h1>词表管理</h1>
    <button class="ghost" data-action="home">返回首页</button>
  </div><div class="actions list-actions">
    <button class="primary" data-action="new">新建词表</button>
    <button class="ghost" data-action="import">导入</button>
    <button class="ghost" data-action="export" ${custom.length ? '' : 'disabled'}>导出自定义词表</button>
    <input id="import" type="file" accept=".json,.txt,.csv,.tsv" hidden>
  </div>
  <div class="actions list-filters" aria-label="按词表类别筛选">${['全部', '基础', '进阶', '自定义'].map((filter) =>
    `<button class="ghost filter" data-action="filter" data-id="${filter}" aria-pressed="${filter === listFilter}">${filter}</button>`).join('')}</div>
  <div class="library">${filtered.slice(listPage * pageSize, (listPage + 1) * pageSize).map((list) => `<article class="panel list-card">
    <span>${list.grade} · ${list.words.length} 词</span><h2>${sanitize(list.name)}</h2>
    <p>${list.words.slice(0, 3).map((word) => sanitize(word.en)).join(' · ')}</p>
    <button class="ghost" data-action="edit" data-id="${sanitize(list.id)}">${list.grade === '自定义' ? '编辑' : '查看和复制'}</button>
  </article>`).join('') || '<p>这个类别还没有词表。</p>'}</div>
  ${pager('list-page', listPage, count)}`);
}

function editorPage(id) {
  const list = lists().find((item) => item.id === id);
  const editing = list?.grade === '自定义';
  display('editor', `<div class="page-heading">
    <h1>${editing ? '编辑词表' : list ? '复制词表' : '新建词表'}</h1>
    <button class="ghost" data-action="lists">返回词表</button>
  </div><form id="list-form" class="panel editor-panel" data-id="${editing ? sanitize(id) : ''}">
    <label>词表名称<input name="name" maxlength="40" required value="${sanitize(list ? list.name + (editing ? '' : '（副本）') : '')}"></label>
    <label>中英词对<textarea name="words" required rows="12" spellcheck="false"
      placeholder="例如&#10;river 河流&#10;mountain 山&#10;leaf 叶子&#10;cloud 云">${sanitize(list ? list.words.map((word) =>
        word.en + '\t' + word.zh).join('\n') : '')}</textarea></label>
    <p>每行一对词。支持逗号、空格或制表符，可从 Excel 粘贴两列。至少需要 4 个不同的英文词和中文释义。</p>
    <p class="error" id="list-error" role="alert" hidden></p>
    <div class="actions">
      <button class="primary" type="submit">保存词表</button>
      ${editing ? `<button type="button" class="ghost" data-action="delete" data-id="${sanitize(id)}">删除</button>` : ''}
    </div>
  </form>`);
}

function nextId() {
  return 'mine-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

async function importFile(file) {
  if (!file) return;
  try {
    if (file.size > 4 * 1024 * 1024) throw new Error('请导入 4 MB 以下的词表文件。');
    const text = (await file.text()).replace(/^\uFEFF/, '');
    const data = /\.json$/i.test(file.name) ? JSON.parse(text) :
      { name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), words: Relay.parseWords(text) };
    const entries = Array.isArray(data) ? data : Array.isArray(data?.lists) ? data.lists : [data];
    if (!entries.length) throw new Error('文件中没有词表。');
    const imported = entries.map((entry) => ({ ...readList(entry), id: nextId() }));
    saveLists(custom.concat(imported));
    listFilter = '自定义';
    listPage = 0;
    if (screen === 'lists') listsPage();
  } catch (error) {
    message('导入失败。' + error.message);
  }
}

function exportLists() {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, lists: custom }, null, 2)],
    { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = '词力格斗-词表.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function tones(notes, volume, spacing) {
  if (!sound) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    audio ||= new Audio();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    notes.forEach((note, index) => {
      const start = audio.currentTime + index * spacing;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = note;
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.14);
    });
  } catch {
    // 浏览器缺少可用音频设备时，仍可正常完成比赛。
  }
}

function beep(type) {
  const notes = { correct: [330, 495], wrong: [228, 173], special: [165, 247, 330, 660], finish: [330, 440, 550, 660] };
  tones(notes[type], 0.12, 0.065);
}

function stopMusic() {
  clearInterval(musicTimer);
}

function syncMusic() {
  stopMusic();
  if (!sound || screen !== 'battle' || match.pausedAt !== null || match.result) return;
  const phrase = [110, 165, 110, 220, 98, 147, 98, 196, 130, 196, 130, 261, 123, 185, 123, 247];
  musicTimer = setInterval(() => {
    const note = phrase[musicStep++ % phrase.length];
    tones([note, note * 2], 0.035, 0.015);
  }, 200);
}

function play() {
  clearInterval(matchTimer);
  if (dialog.open) dialog.close();
  missedPages = [0, 0];
  const list = selectedList();
  players = [
    { name: settings.left.trim() || '左侧选手', skin: settings.leftSkin, color: 'left' },
    { name: settings.right.trim() || '右侧选手', skin: settings.rightSkin, color: 'right' }
  ];
  match = Relay.createMatch(list.words, settings, performance.now() + 2500);
  display('battle', `<section class="scoreboard" aria-label="对局进度">
    ${players.map(({ color, skin, name }, side) => `<div class="score-row ${color}" data-score="${side}">
      <div class="score-name"><span class="player-tag">P${side + 1}</span><strong>${sanitize(name)}</strong><span>${fighters[skin].name}</span></div>
      <div class="meter" role="progressbar" aria-label="${sanitize(name)}的生命值" aria-valuemin="0" aria-valuemax="${match.maxHp}"
        aria-valuenow="${match.maxHp}"><span class="hp-trail"></span><span class="fill"></span></div>
      <div class="hp-total"><strong class="hp-number">${match.maxHp}</strong><span> / ${match.maxHp}</span></div></div>`).join('')}
    <div class="battle-meta">
      <span class="battle-list" title="${sanitize(list.name)}">${sanitize(list.name)}</span>
      <button class="ghost" data-action="pause" aria-label="暂停" disabled>Ⅱ <kbd>Esc</kbd></button>
    </div>
  </section>
  <section class="ring" aria-label="人物擂台">
    <div class="ring-light"></div>
    <div class="ring-flag" id="round-call" aria-live="polite"></div>
    ${players.map(({ color, skin }, side) => `<div class="fighter-slot ${color}" data-fighter="${side}">
      <div class="fighter-shadow"></div>
      <div class="actor">
        <div class="fighter-sprite">${fighterImage(skin)}${fighterImage(skin, 'punch')}</div>
      </div>
    </div>`).join('')}
  </section>
  <div class="duel">${players.map(({ color, name }, side) => `<section class="panel question-panel ${color}" data-player="${side}">
    <div class="question-top"><h2><span class="side-dot"></span>${sanitize(name)}</h2>
      <div class="question-meta"><p class="direction"></p><strong class="time">准备</strong></div></div>
    <div class="clock-line" aria-hidden="true"><span></span></div>
    <div class="question-area"><h3 class="prompt">准备开始</h3></div>
    <div class="answers">${Array.from(keys[side], (key, index) => `<button class="answer" data-side="${side}" data-answer="${index}" disabled>
      <kbd>${key}</kbd><span></span></button>`).join('')}</div>
    <div class="feedback" aria-live="polite"></div>
    <div class="special-row"><button class="special" data-action="special" data-side="${side}" disabled>
      <span class="special-pips" aria-hidden="true"><i></i><i></i><i></i></span>${fighters[players[side].skin].special}
      <kbd>${side === 0 ? 'G' : 'H'}</kbd><span class="special-count"></span></button>
      <span class="combo"></span></div>
    </section>`).join('')}</div>`);
  views = players.map((_, side) => {
    const panel = app.querySelector(`[data-player="${side}"]`);
    const row = app.querySelector(`[data-score="${side}"]`);
    const slot = app.querySelector(`[data-fighter="${side}"]`);
    return { panel, row, slot, question: null, feedback: undefined, answers: [...panel.querySelectorAll('.answer')] };
  });
  matchTimer = setInterval(() => {
    const time = performance.now();
    match.tick(time);
    updateBattle(time);
  }, 65);
  syncMusic();
  updateBattle(performance.now());
}

function updateBattle(time) {
  const ready = time >= match.started;
  const playing = ready && match.pausedAt === null && !match.result;
  app.querySelector('[data-action="pause"]').disabled = !playing;
  const call = app.querySelector('#round-call');
  const stageText = !ready ? String(Math.ceil((match.started - time) / 1000)) :
    time < match.started + 650 ? '开打' : '';
  if (call.textContent !== stageText) call.textContent = stageText;
  match.players.forEach((player, side) => {
    const view = views[side];
    const { panel, row } = view;
    const { question, feedback } = player;
    const left = Math.max(0, player.deadline - (match.pausedAt ?? time));
    const remaining = ready ? (match.seconds ? Math.ceil(left / 1000) + ' 秒' : '不限时') :
      Math.ceil((match.started - time) / 1000) + ' 秒';
    panel.querySelector('.time').textContent = remaining;
    panel.querySelector('.clock-line span').style.width = (!ready || !match.seconds || feedback ?
      100 : Math.min(100, left / (match.seconds * 10))) + '%';
    if (ready && view.question !== question) {
      panel.querySelector('.prompt').textContent = question.prompt;
      panel.querySelector('.direction').textContent = question.toEnglish ? '选择对应的英文' : '选择对应的中文';
      view.answers.forEach((button, index) => { button.querySelector('span').textContent = question.choices[index]; });
      view.question = question;
    }
    view.answers.forEach((button, index) => {
      button.disabled = !playing || Boolean(feedback);
      button.classList.toggle('answer-correct', Boolean(feedback) && index === question.correctIndex);
      button.classList.toggle('answer-wrong', Boolean(feedback) && !feedback.correct && index === feedback.choice);
    });
    if (feedback !== view.feedback) {
      panel.querySelector('.feedback').textContent = !feedback ? '' : feedback.correct ?
        '答对，发动攻击' : feedback.choice === null ? '超时，对手回血' : '答错，对手回血';
      view.feedback = feedback;
    }
    const special = panel.querySelector('.special');
    special.disabled = !playing || player.charge !== 3;
    special.dataset.charge = player.charge;
    special.querySelector('.special-count').textContent = player.charge + '/3';
    panel.querySelector('.combo').textContent = '连击 ×' + player.streak + ' · ' + (player.shield ? '护盾就绪' : '护盾已破');
    row.querySelector('.meter').style.setProperty('--health', player.hp / match.maxHp * 100 + '%');
    row.querySelector('.meter').setAttribute('aria-valuenow', player.hp);
    row.querySelector('.hp-number').textContent = player.hp;
  });
  for (const event of match.events.splice(0)) animateFight(event);
  if (match.result) endBattle(call);
}

function animateFight({ type, side, amount, shielded }) {
  const slot = views[side].slot;
  if (type === 'heal') {
    if (amount) floatOver(slot, '+' + amount, 'healing');
    return;
  }
  const opponent = views[1 - side].slot;
  pose(slot, type === 'special' ? 'super-punch' : 'punching');
  pose(opponent, shielded ? 'shielding' : 'hit');
  floatOver(opponent, shielded ? '护盾破裂' : '−' + amount, shielded ? 'blocked' : 'damage');
  if (!shielded) floatOver(opponent, '', 'hit-spark');
  if (type === 'special') {
    const sweep = document.createElement('div');
    sweep.className = 'arena-sweep ' + players[side].color;
    sweep.setAttribute('aria-hidden', 'true');
    slot.parentElement.append(sweep);
    setTimeout(() => sweep.remove(), 570);
    floatOver(slot, fighters[players[side].skin].special, 'special-name');
    floatOver(opponent, '', 'burst');
  } else if (match.players[side].streak > 1) {
    floatOver(slot, '连击 ×' + match.players[side].streak, 'streak');
  }
}

function pose(slot, state) {
  slot.classList.remove(state);
  void slot.offsetWidth;
  slot.classList.add(state);
  slot.addEventListener('animationend', function done(event) {
    const statuses = { punching: 'lunge', 'super-punch': 'super-lunge', shielding: 'shield', hit: 'recoil' };
    if (event.animationName !== statuses[state]) return;
    slot.classList.remove(state);
    slot.removeEventListener('animationend', done);
  });
}

function floatOver(slot, text, state) {
  const effect = document.createElement('span');
  effect.className = 'combat-effect ' + state;
  effect.textContent = text;
  slot.append(effect);
  setTimeout(() => effect.remove(), 790);
}

function endBattle(call) {
  clearInterval(matchTimer);
  stopMusic();
  if (dialog.open) dialog.close();
  if (match.result.stopped) {
    results();
    return;
  }
  call.textContent = 'K.O.';
  call.classList.add('ko');
  const loser = 1 - match.result.winner;
  views[loser].slot.classList.add('fallen');
  views[match.result.winner].slot.classList.add('victory');
  beep('finish');
  setTimeout(results, 1300);
}

function answer(side, index) {
  const time = performance.now();
  if (screen !== 'battle' || match.result || time < match.started) return;
  const feedback = match.answer(side, index, time);
  if (feedback) beep(feedback.correct ? 'correct' : 'wrong');
  updateBattle(time);
}

function special(side) {
  const time = performance.now();
  if (screen !== 'battle' || match.result || time < match.started) return;
  if (match.special(side, time)) beep('special');
  updateBattle(time);
}

function pause() {
  const time = performance.now();
  if (time < match.started || match.result || match.pausedAt !== null) return;
  match.pause(time);
  stopMusic();
  updateBattle(time);
  if (!match.result) dialog.showModal();
}

function results() {
  const { winner, duration, stopped } = match.result;
  const title = winner === null ? '双方打平' : players[winner].name + (stopped ? '领先' : '获胜');
  display('result', `<div class="result-head">
    <h1>${sanitize(title)}</h1><p>对局结算 · ${Math.floor(duration / 1000)} 秒</p>
  </div><div class="duel">${match.players.map((player, side) => {
    const { color, name, skin } = players[side];
    const total = player.correct + player.wrong + player.timeouts;
    const size = innerHeight < 500 ? 2 : Math.min(6, Math.max(2, Math.floor((innerHeight - 400) / 52)));
    const pages = Math.ceil(player.missed.size / size);
    const page = Math.min(missedPages[side], Math.max(0, pages - 1));
    missedPages[side] = page;
    const isWinner = side === winner && !stopped;
    return `<section class="panel result-card ${color}${isWinner ? ' won' : ''}">
      <div class="result-player">${fighterImage(skin, isWinner ? 'punch' : 'idle')}
        <div><h2>${sanitize(name)}</h2><p>${fighters[skin].name}</p>
        <strong class="accuracy">${total ? Math.round(player.correct * 100 / total) : 0}% <small>正确率</small></strong></div></div>
      <dl><div><dt>剩余生命</dt><dd>${player.hp}</dd></div><div><dt>最高连对</dt><dd>${player.best}</dd></div></dl>
      <p>答对 ${player.correct} · 答错 ${player.wrong} · 超时 ${player.timeouts} · 造成伤害 ${player.damage}</p>
      <h3>需要再练的词 <span>${player.missed.size}</span></h3>
      ${player.missed.size ? `<ul>${Array.from(player.missed.values()).slice(page * size, (page + 1) * size).map(({ en, zh }) =>
        `<li><strong>${sanitize(en)}</strong><span>${sanitize(zh)}</span></li>`).join('')}</ul>` : '<p>这局暂无错词。</p>'}
      ${pager('missed-page', page, pages, side)}
    </section>`;
  }).join('')}</div>
  <div class="actions result-actions"><button class="primary" data-action="replay">再来一局</button>
    <button class="ghost" data-action="setup">换词表／换人</button><button class="ghost" data-action="home">回首页</button></div>`);
}

document.addEventListener('change', (event) => {
  if (event.target.id === 'import') importFile(event.target.files[0]);
});

document.addEventListener('input', ({ target }) => {
  if (target.form?.id !== 'settings-form') return;
  if (target.name === 'list') {
    pickList(target.value);
    return;
  }
  settings[target.name] = ['seconds', 'maxHp'].includes(target.name) ? Number(target.value) : target.value;
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  event.preventDefault();
  const values = new FormData(form);
  if (form.id === 'settings-form') {
    for (const [name, value] of values) settings[name] = ['seconds', 'maxHp'].includes(name) ? Number(value) : value;
    play();
  } else if (form.id === 'list-form') {
    try {
      const id = form.dataset.id || nextId();
      const list = readList({ name: values.get('name'), words: Relay.parseWords(values.get('words')) });
      const index = custom.findIndex((item) => item.id === id);
      const next = custom.slice();
      next.splice(index < 0 ? next.length : index, index < 0 ? 0 : 1, { ...list, id });
      saveLists(next);
      settings.list = id;
      listFilter = '自定义';
      listPage = 0;
      listsPage();
    } catch (error) {
      const output = form.querySelector('#list-error');
      output.textContent = error.message;
      output.hidden = false;
    }
  }
});

document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  const { action, id, side } = button.dataset;
  if (button.dataset.answer != null) answer(Number(side), Number(button.dataset.answer));
  switch (action) {
    case 'home': home(); break;
    case 'setup': setupPage(); break;
    case 'pick-list': pickList(id); break;
    case 'lists': listsPage(); break;
    case 'filter': listFilter = id; listPage = 0; listsPage(); break;
    case 'list-page': listPage = Number(id); listsPage(); break;
    case 'missed-page': missedPages[Number(side)] = Number(id); results(); break;
    case 'new': editorPage(); break;
    case 'edit': editorPage(id); break;
    case 'delete':
      if (window.confirm('删除此词表？')) {
        saveLists(custom.filter((list) => list.id !== id));
        listsPage();
      }
      break;
    case 'import': document.querySelector('#import').click(); break;
    case 'export': exportLists(); break;
    case 'replay': play(); break;
    case 'restart': play(); break;
    case 'pause': pause(); break;
    case 'resume': resume(); break;
    case 'quit': {
      const time = performance.now();
      match.stop(time);
      updateBattle(time);
      break;
    }
    case 'special': special(Number(side)); break;
    case 'sound':
      sound = !sound;
      updateSoundButtons();
      if (sound) beep('correct');
      syncMusic();
      break;
    case 'fullscreen':
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        message('当前浏览器无法切换全屏，可尝试按 F11。');
      }
      break;
  }
});

document.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' || screen !== 'battle') return;
  const button = event.target.closest('.answer, .special');
  if (!button || button.disabled) return;
  event.preventDefault();
  if (button.matches('.special')) special(Number(button.dataset.side));
  else answer(Number(button.dataset.side), Number(button.dataset.answer));
});

function resume() {
  const time = performance.now();
  match.resume(time);
  dialog.close();
  syncMusic();
  updateBattle(time);
}

dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  resume();
});

window.addEventListener('resize', () => {
  if (screen === 'lists') listsPage();
  if (screen === 'result') results();
});

document.addEventListener('keydown', (event) => {
  if (screen !== 'battle' || match.result || dialog.open || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (performance.now() >= match.started) pause();
    return;
  }
  const key = event.key.toUpperCase();
  if (key === 'G' || key === 'H') special(Number(key === 'H'));
  else keys.forEach((sequence, side) => {
    const index = sequence.indexOf(key);
    if (key.length === 1 && index >= 0) answer(side, index);
  });
});

home();
