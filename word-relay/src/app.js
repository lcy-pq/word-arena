const app = document.querySelector('#app');
const dialog = document.querySelector('#pause-dialog');
const notice = document.querySelector('#notice');
const soundButton = document.querySelector('[data-action="sound"]');
const listKey = 'word-relay.lists';
const skins = { kite: '风筝', sail: '帆船', orbit: '轨道', spark: '火花' };
const keys = ['QWER', 'UIOP'];
const settings = { list: builtinLists[0].id, mode: 'en', seconds: 10, target: 20,
  left: '', right: '', leftSkin: 'kite', rightSkin: 'sail' };
let custom = [];
let screen = 'home';
let match;
let players;
let views;
let matchTimer;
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
  app.innerHTML = html;
  app.className = next;
  const playing = screen === 'race';
  document.querySelector('[data-action="lists"]').disabled = playing;
  document.querySelector('[data-action="home"]').disabled = playing;
  window.scrollTo(0, 0);
}

function choices(name, options) {
  return options.map(([value, label]) => `<label class="choice">
    <input type="radio" name="${name}" value="${value}" ${String(settings[name]) === String(value) ? 'checked' : ''}>
    <span>${label}</span></label>`).join('');
}

function racer(icon, extra = '') {
  return `<span class="racer ${icon} ${extra}" aria-hidden="true"></span>`;
}

function playerSetup(side, name) {
  return `<fieldset class="entrant ${side}">
    <legend><span class="side-dot"></span>${name}</legend>
    <input aria-label="${name}名字" name="${side}" maxlength="16" value="${sanitize(settings[side])}" placeholder="${name}">
    <div class="skins" aria-label="${name}图标">${Object.entries(skins).map(([id, label]) =>
    `<label class="skin" title="${label}"><input type="radio" name="${side}Skin" aria-label="${label}" value="${id}"
      ${settings[side + 'Skin'] === id ? 'checked' : ''}><span>${racer(id)}</span></label>`).join('')}</div>
  </fieldset>`;
}

function home() {
  const list = selectedList();
  settings.list = list.id;
  display('home', `<section class="intro">
    <div class="intro-copy">
      <p class="eyebrow"><span></span> 课堂 · 双人对战</p>
      <h1>词力<span>接力</span></h1>
      <p>两位选手，各答各的题。答对推进能量，率先抵达终点获胜。</p>
    </div>
    <div class="hero-track" aria-hidden="true">
      <div class="finish-stripe"></div>
      <div class="hero-lane left"><i></i>${racer('kite')}</div>
      <div class="hero-lane right"><i></i>${racer('sail')}</div>
      <span class="track-start">START</span><span class="track-end">FINISH</span>
    </div>
  </section>
  <form id="settings-form" class="setup">
    <section class="panel rules">
      <div class="panel-title"><h2>对局设置</h2></div>
      <label class="list-field">练习词表<select name="list">
        ${lists().map((item) => `<option value="${sanitize(item.id)}" ${item.id === list.id ? 'selected' : ''}>
          ${sanitize(item.name)} · ${item.words.length} 词</option>`).join('')}
      </select></label>
      <fieldset><legend>出题方向</legend><div class="choices">${choices('mode',
        [['en', '英 → 中'], ['zh', '中 → 英'], ['mix', '混合']])}</div></fieldset>
      <fieldset><legend>每题限时</legend><div class="choices">${choices('seconds',
        [[5, '5 秒'], [8, '8 秒'], [10, '10 秒'], [15, '15 秒'], [0, '不限时']])}</div></fieldset>
      <fieldset><legend>对局长度</legend><div class="choices">${choices('target',
        [[12, '快局'], [20, '标准'], [28, '长局']])}</div></fieldset>
    </section>
    <section class="panel lineup">
      <div class="panel-title"><h2>选手准备</h2></div>
      <div class="entrants">${playerSetup('left', '左侧选手')}${playerSetup('right', '右侧选手')}</div>
      <button class="primary start" type="submit">开始对战 <span aria-hidden="true">↗</span></button>
      <p class="setup-hint">可用触控、鼠标或键盘作答</p>
    </section>
  </form>
  <footer>词表保存在当前浏览器 <span>·</span> 支持离线运行</footer>`);
}

function listsPage() {
  display('lists', `<div class="page-heading">
    <div><p class="eyebrow"><span></span> 备课工具</p><h1>词表管理</h1></div>
    <button class="ghost" data-action="home">返回设置</button>
  </div><div class="actions list-actions">
    <button class="primary" data-action="new">新建词表</button>
    <button class="ghost" data-action="import">导入</button>
    <button class="ghost" data-action="export" ${custom.length ? '' : 'disabled'}>导出自定义词表</button>
    <input id="import" type="file" accept=".json,.txt,.csv,.tsv" hidden>
  </div>
  <div class="library">${lists().map((list) => `<article class="panel list-card">
    <span>${list.grade} · ${list.words.length} 词</span><h2>${sanitize(list.name)}</h2>
    <p>${list.words.slice(0, 3).map((word) => sanitize(word.en)).join(' · ')}</p>
    <button class="ghost" data-action="edit" data-id="${sanitize(list.id)}">${list.grade === '自定义' ? '编辑' : '查看和复制'}</button>
  </article>`).join('')}</div>`);
}

function editorPage(id) {
  const list = lists().find((item) => item.id === id);
  const editing = list?.grade === '自定义';
  display('editor', `<div class="page-heading">
    <div><p class="eyebrow"><span></span> 备课工具</p><h1>${editing ? '编辑词表' : list ? '复制词表' : '新建词表'}</h1></div>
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
  link.download = '词力接力-词表.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function beep(type) {
  if (!sound) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    audio ||= new Audio();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const notes = { correct: [523, 784], wrong: [261, 196], boost: [392, 523, 784], finish: [523, 659, 784] }[type];
    notes.forEach((note, index) => {
      const start = audio.currentTime + index * 0.07;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = note;
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.14);
    });
  } catch {
    // 浏览器缺少可用音频设备时，仍可正常完成比赛。
  }
}

function play() {
  clearInterval(matchTimer);
  const list = selectedList();
  players = [
    { name: settings.left.trim() || '左侧选手', skin: settings.leftSkin, color: 'left' },
    { name: settings.right.trim() || '右侧选手', skin: settings.rightSkin, color: 'right' }
  ];
  match = Relay.createMatch(list.words, settings, performance.now() + 2500);
  display('race', `<div class="race-top">
    <div><p class="eyebrow"><span></span> ${sanitize(list.name)} · 目标 ${match.target} 能量</p><h1>能量赛道</h1></div>
    <button class="ghost" data-action="pause" disabled>暂停 <kbd>Esc</kbd></button>
  </div>
  <section class="scoreboard panel" aria-label="对局进度">
    ${players.map(({ color, skin, name }, side) => `<div class="score-row ${color}" data-score="${side}">
      <div class="score-name">${racer(skin)}<strong>${sanitize(name)}</strong></div>
      <div class="meter" role="progressbar" aria-label="${sanitize(name)}的能量" aria-valuemin="0" aria-valuemax="${match.target}"
        aria-valuenow="0"><span class="fill"></span></div>
      <strong class="score-number">0</strong></div>`).join('')}
  </section>
  <div class="duel">${players.map(({ color, name }, side) => `<section class="panel question-panel ${color}" data-player="${side}">
    <div class="question-top"><h2><span class="side-dot"></span>${sanitize(name)}</h2><strong class="time">准备</strong></div>
    <div class="clock-line" aria-hidden="true"><span></span></div>
    <div class="question-area"><p class="direction"></p><h3 class="prompt">准备开始</h3></div>
    <div class="answers">${Array.from(keys[side], (key, index) => `<button class="answer" data-side="${side}" data-answer="${index}" disabled>
      <kbd>${key}</kbd><span></span></button>`).join('')}</div>
    <div class="feedback" aria-live="polite"></div>
    <div class="boost-row"><button class="boost" data-action="boost" data-side="${side}" disabled>加速
      <kbd>${side === 0 ? 'T' : 'Y'}</kbd><span></span></button>
      <span class="combo"></span></div>
  </section>`).join('')}</div>
  <footer>连对得 1 / 2 / 3 能量 <span>·</span> 答对 3 次可加速 <span>·</span> 每人有一次失误保护</footer>`);
  views = players.map((_, side) => {
    const panel = app.querySelector(`[data-player="${side}"]`);
    const row = app.querySelector(`[data-score="${side}"]`);
    return { panel, row, question: null, feedback: undefined, answers: [...panel.querySelectorAll('.answer')] };
  });
  matchTimer = setInterval(() => {
    const time = performance.now();
    match.tick(time);
    updateBattle(time);
  }, 65);
  updateBattle(performance.now());
}

function updateBattle(time) {
  if (match.result) {
    clearInterval(matchTimer);
    if (dialog.open) dialog.close();
    results();
    beep('finish');
    return;
  }
  const ready = time >= match.started;
  const playing = ready && match.pausedAt === null;
  app.querySelector('[data-action="pause"]').disabled = !playing;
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
        '回答正确 +' + Math.min(3, player.streak) : feedback.choice === null ? '超时，已记录到错词' : '答错，已标出正确答案';
      view.feedback = feedback;
    }
    const boost = panel.querySelector('.boost');
    boost.disabled = !playing || player.charge !== 3;
    boost.querySelector('span').textContent = player.charge + '/3';
    panel.querySelector('.combo').textContent = '连对 ' + player.streak + ' · ' + (player.guard ? '保护可用' : '保护已用');
    const value = Math.min(player.score, match.target);
    row.querySelector('.fill').style.width = value / match.target * 100 + '%';
    row.querySelector('.meter').setAttribute('aria-valuenow', value);
    row.querySelector('.score-number').textContent = value;
  });
}

function answer(side, index) {
  const time = performance.now();
  if (screen !== 'race' || time < match.started) return;
  const feedback = match.answer(side, index, time);
  if (feedback) beep(feedback.correct ? 'correct' : 'wrong');
  updateBattle(time);
}

function boost(side) {
  const time = performance.now();
  if (screen !== 'race' || time < match.started) return;
  if (match.boost(side, time)) beep('boost');
  updateBattle(time);
}

function pause() {
  const time = performance.now();
  if (time < match.started || match.pausedAt !== null) return;
  match.pause(time);
  updateBattle(time);
  if (screen === 'race') dialog.showModal();
}

function results() {
  const { winner, duration, stopped } = match.result;
  const title = winner === null ? '双方打平' : players[winner].name + (stopped ? '领先' : '获胜');
  display('result', `<div class="page-heading result-head">
    <div><p class="eyebrow"><span></span> 对局结算 · ${Math.floor(duration / 1000)} 秒</p><h1>${sanitize(title)}</h1></div>
    <div class="actions"><button class="ghost" data-action="home">回到设置</button>
      <button class="primary" data-action="replay">再来一局</button></div>
  </div><div class="duel">${match.players.map((player, side) => {
    const { color, name, skin } = players[side];
    const total = player.correct + player.wrong + player.timeouts;
    return `<section class="panel result-card ${color}"><div class="result-player">${racer(skin)}<h2>${sanitize(name)}</h2></div>
      <dl><div><dt>能量</dt><dd>${Math.min(player.score, match.target)}</dd></div>
        <div><dt>正确率</dt><dd>${total ? Math.round(player.correct * 100 / total) : 0}%</dd></div>
        <div><dt>最高连对</dt><dd>${player.best}</dd></div></dl>
      <p>答对 ${player.correct} · 答错 ${player.wrong} · 超时 ${player.timeouts}</p>
      <h3>需要再练的词 <span>${player.missed.size}</span></h3>
      ${player.missed.size ? `<ul>${Array.from(player.missed.values(), ({ en, zh }) =>
        `<li><strong>${sanitize(en)}</strong><span>${sanitize(zh)}</span></li>`).join('')}</ul>` : '<p>这局暂无错词。</p>'}
    </section>`;
  }).join('')}</div>`);
}

document.addEventListener('change', (event) => {
  if (event.target.id === 'import') importFile(event.target.files[0]);
});

document.addEventListener('input', ({ target }) => {
  if (target.form?.id !== 'settings-form') return;
  settings[target.name] = ['seconds', 'target'].includes(target.name) ? Number(target.value) : target.value;
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  event.preventDefault();
  const values = new FormData(form);
  if (form.id === 'settings-form') {
    for (const [name, value] of values) settings[name] = ['seconds', 'target'].includes(name) ? Number(value) : value;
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
    case 'lists': listsPage(); break;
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
    case 'pause': pause(); break;
    case 'resume': resume(); break;
    case 'quit': {
      const time = performance.now();
      match.stop(time);
      updateBattle(time);
      break;
    }
    case 'boost': boost(Number(side)); break;
    case 'sound':
      sound = !sound;
      soundButton.setAttribute('aria-pressed', String(sound));
      soundButton.textContent = sound ? '音效开' : '音效';
      if (sound) beep('correct');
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
  if (event.pointerType !== 'touch' || screen !== 'race') return;
  const button = event.target.closest('.answer, .boost');
  if (!button || button.disabled) return;
  event.preventDefault();
  if (button.matches('.boost')) boost(Number(button.dataset.side));
  else answer(Number(button.dataset.side), Number(button.dataset.answer));
});

function resume() {
  const time = performance.now();
  match.resume(time);
  dialog.close();
  updateBattle(time);
}

dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  resume();
});

document.addEventListener('keydown', (event) => {
  if (screen !== 'race' || dialog.open || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (performance.now() >= match.started) pause();
    return;
  }
  const key = event.key.toUpperCase();
  if (key === 'T' || key === 'Y') boost(Number(key === 'Y'));
  else keys.forEach((sequence, side) => {
    const index = sequence.indexOf(key);
    if (key.length === 1 && index >= 0) answer(side, index);
  });
});

home();
