const Relay = (() => {
  const key = (value) => value.trim().toLowerCase();

  function validateWords(words) {
    if (!Array.isArray(words) || words.length > 2000) throw new Error('每份词表最多可有 2,000 个词。');
    const seen = new Set();
    const entries = words.map((word, index) => {
      if (typeof word?.en !== 'string' || typeof word.zh !== 'string' ||
          !word.en.trim() || !word.zh.trim() || word.en.length > 160 || word.zh.length > 160) {
        throw new Error(`第 ${index + 1} 个词需包含英文和中文，各不超过 160 个字符。`);
      }
      if (seen.has(key(word.en))) throw new Error(`英文重复：${word.en}`);
      seen.add(key(word.en));
      return { en: word.en.trim(), zh: word.zh.trim() };
    });
    if (new Set(entries.map((word) => key(word.zh))).size < 4) {
      throw new Error('四选一至少需要 4 个不同的英文词和中文释义。');
    }
    return entries;
  }

  function parseWords(text) {
    return validateWords(text.split(/\r\n?|\n/).flatMap((value, index) => {
      const line = value.trim();
      if (!line || line.startsWith('#')) return [];
      const split = line.match(/^(.+?)[\t,，](.+)$/) || line.match(/^([A-Za-z].*?)\s*([\u3400-\u9fff].*)$/);
      if (!split) throw new Error(`第 ${index + 1} 行需要英文和中文释义。`);
      return [{ en: split[1], zh: split[2] }];
    }));
  }

  function shuffled(values, random) {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function createMatch(words, { maxHp, seconds, mode }, now, random = Math.random) {
    const entries = validateWords(words);
    const players = Array.from({ length: 2 }, () => ({
      hp: maxHp, streak: 0, best: 0, charge: 0, shield: true,
      correct: 0, wrong: 0, timeouts: 0, damage: 0, missed: new Map(),
      deck: [], question: null, deadline: Infinity, nextAt: 0, feedback: null
    }));
    const match = { players, maxHp, seconds, started: now, pausedAt: null, pausedFor: 0, result: null, events: [] };
    const damageByStreak = [100, 150, 220];

    function deal(side, time) {
      const player = players[side];
      if (!player.deck.length) player.deck = shuffled(entries, random);
      const last = player.question?.word.en;
      const other = players[1 - side].question?.word.en;
      let index = player.deck.findIndex((entry) => entry.en !== last && entry.en !== other);
      if (index < 0) index = Math.max(0, player.deck.findIndex((entry) => entry.en !== last));
      const [word] = player.deck.splice(index, 1);
      const toEnglish = mode === 'zh' || (mode === 'mix' && random() < 0.5);
      const [prompt, answer] = toEnglish ? ['zh', 'en'] : ['en', 'zh'];
      const choices = [];
      const used = new Set([key(word[answer])]);
      for (const entry of shuffled(entries, random)) {
        if (key(entry[prompt]) === key(word[prompt]) || used.has(key(entry[answer]))) continue;
        choices.push(entry[answer]);
        used.add(key(entry[answer]));
        if (choices.length === 3) break;
      }
      const correctIndex = Math.floor(random() * 4);
      choices.splice(correctIndex, 0, word[answer]);
      player.question = { word, prompt: word[prompt], toEnglish, choices, correctIndex };
      player.deadline = seconds ? time + seconds * 1000 : Infinity;
      player.feedback = null;
      player.nextAt = 0;
    }

    function finish(time, stopped = false) {
      const [left, right] = players;
      if (!stopped && Math.min(left.hp, right.hp) > 0) return;
      match.result = {
        winner: left.hp === right.hp ? null : Number(right.hp > left.hp),
        duration: Math.max(0, (match.pausedAt ?? time) - now - match.pausedFor),
        stopped
      };
    }

    function strike(side, amount, special = false) {
      const target = players[1 - side];
      const before = target.hp;
      const shielded = !special && target.shield && amount >= before;
      if (shielded) target.shield = false;
      target.hp = shielded ? 1 : Math.max(0, before - amount);
      players[side].damage += before - target.hp;
      match.events.push({ type: special ? 'special' : 'strike', side, amount: before - target.hp, shielded });
    }

    function score(side, choice, time) {
      const player = players[side];
      const opponent = players[1 - side];
      const correct = choice === player.question.correctIndex;
      if (correct) {
        player.correct++;
        player.streak++;
        player.best = Math.max(player.best, player.streak);
        player.charge = Math.min(3, player.charge + 1);
        strike(side, damageByStreak[Math.min(3, player.streak) - 1]);
      } else {
        if (choice === null) player.timeouts++;
        else player.wrong++;
        player.streak = 0;
        player.missed.set(player.question.word.en, player.question.word);
        const before = opponent.hp;
        opponent.hp = Math.min(maxHp, opponent.hp + 100);
        match.events.push({ type: 'heal', side: 1 - side, amount: opponent.hp - before });
      }
      player.feedback = { choice, correct };
      player.nextAt = time + 650;
    }

    function tick(time) {
      if (match.pausedAt !== null || match.result) return false;
      let changed = false;
      players.forEach((player, side) => {
        if (!player.feedback && time >= player.deadline) {
          score(side, null, time);
          changed = true;
        } else if (player.feedback && time >= player.nextAt) {
          deal(side, time);
          changed = true;
        }
      });
      if (changed) finish(time);
      return changed;
    }

    deal(0, now);
    deal(1, now);
    return Object.assign(match, {
      tick,
      answer(side, choice, time) {
        const player = players[side];
        const question = player.question;
        tick(time);
        if (match.pausedAt !== null || match.result || player.feedback || player.question !== question ||
            !Number.isInteger(choice) || choice < 0 || choice > 3) return null;
        score(side, choice, time);
        finish(time);
        return player.feedback;
      },
      special(side, time) {
        tick(time);
        if (match.pausedAt !== null || match.result || players[side].charge !== 3) return false;
        players[side].charge = 0;
        strike(side, 300, true);
        finish(time);
        return true;
      },
      pause(time) {
        tick(time);
        if (!match.result && match.pausedAt === null) match.pausedAt = time;
      },
      resume(time) {
        if (match.pausedAt === null || match.result) return;
        const elapsed = time - match.pausedAt;
        players.forEach((player) => {
          player.deadline += elapsed;
          if (player.feedback) player.nextAt += elapsed;
        });
        match.pausedFor += elapsed;
        match.pausedAt = null;
      },
      stop(time) {
        if (!match.result) finish(time, true);
      }
    });
  }

  return { createMatch, parseWords, validateWords };
})();

if (typeof module !== 'undefined') module.exports = Relay;
