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

  function createMatch(words, { target, seconds, mode }, now, random = Math.random) {
    const entries = validateWords(words);
    const players = Array.from({ length: 2 }, () => ({
      score: 0, streak: 0, best: 0, charge: 0, guard: true,
      correct: 0, wrong: 0, timeouts: 0, missed: new Map(),
      deck: [], question: null, deadline: Infinity, nextAt: 0, feedback: null
    }));
    const match = { players, target, seconds, started: now, pausedAt: null, pausedFor: 0, result: null };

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
      if (!stopped && Math.max(left.score, right.score) < target) return;
      match.result = {
        winner: left.score === right.score ? null : Number(right.score > left.score),
        duration: Math.max(0, (match.pausedAt ?? time) - now - match.pausedFor),
        stopped
      };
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
        player.score += Math.min(3, player.streak);
      } else {
        if (choice === null) player.timeouts++;
        else player.wrong++;
        player.streak = 0;
        player.missed.set(player.question.word.en, player.question.word);
        if (player.guard) player.guard = false;
        else opponent.score++;
      }
      player.feedback = { choice, correct };
      player.nextAt = time + 850;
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
        tick(time);
        const player = players[side];
        if (match.pausedAt !== null || match.result || player.feedback ||
            !Number.isInteger(choice) || choice < 0 || choice > 3) return null;
        score(side, choice, time);
        finish(time);
        return player.feedback;
      },
      boost(side, time) {
        tick(time);
        if (match.pausedAt !== null || match.result || players[side].charge !== 3) return false;
        players[side].charge = 0;
        players[side].score += 3;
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
