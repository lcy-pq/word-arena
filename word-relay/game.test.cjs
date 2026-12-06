const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMatch, parseWords } = require('./src/game.js');

const words = parseWords('cloud,云\nriver\t河\nstream 河\ntree 树\nroad 路\nturn down 调低');
const config = { maxHp: 2000, seconds: 5, mode: 'en' };
const chooseCorrect = (game, side, time) => {
  game.tick(time);
  return game.answer(side, game.players[side].question.correctIndex, time);
};
const chooseWrong = (game, side, time) => {
  game.tick(time);
  return game.answer(side, (game.players[side].question.correctIndex + 1) % 4, time);
};

test('两方向均生成四个不同的选项，中文同义项不同时出现在选项里', () => {
  for (const mode of ['en', 'zh', 'mix']) {
    const game = createMatch(words, { ...config, mode, maxHp: 10000 }, 0);
    for (let time = 0; time < 20_000; time += 1000) {
      game.tick(time);
      const { question } = game.players[0];
      assert.equal(new Set(question.choices).size, 4);
      if (question.prompt === '河') {
        assert.equal(question.choices.filter((choice) => ['river', 'stream'].includes(choice)).length, 1);
      }
      assert.equal(chooseCorrect(game, 0, time).correct, true);
    }
  }
});

test('两人独立作答，攻击按 100、150、220 递增，三个正确答案充满大招', () => {
  const game = createMatch(words, config, 0);
  assert.notEqual(game.players[0].question.prompt, game.players[1].question.prompt);
  assert.equal(chooseCorrect(game, 0, 100).correct, true);
  assert.equal(chooseCorrect(game, 1, 100).correct, true);
  assert.equal(chooseCorrect(game, 0, 101), null);
  assert.equal(game.special(0, 101), false);
  for (const time of [1000, 2000]) {
    game.tick(time);
    chooseCorrect(game, 0, time);
  }
  assert.equal(game.players[1].hp, 1530);
  assert.equal(game.players[0].hp, 1900);
  assert.equal(game.special(0, 2000), true);
  assert.equal(game.players[1].hp, 1230);
  assert.equal(game.players[0].charge, 0);
  assert.equal(game.players[0].damage, 770);
});

test('暂停停止计时，答错给对方回血，超时记录错词且回血不超过满血', () => {
  const game = createMatch(words, config, 0);
  chooseCorrect(game, 1, 0);
  game.tick(1000);
  game.pause(2000);
  game.tick(12000);
  assert.equal(game.players[1].timeouts, 0);
  assert.equal(chooseWrong(game, 1, 12000), null);
  game.resume(12000);
  assert.equal(game.players[1].deadline, 16000);
  chooseWrong(game, 1, 15999);
  assert.equal(game.players[0].hp, 2000);
  assert.equal(game.players[1].streak, 0);
  assert.equal(game.players[1].charge, 1);
  game.tick(16649);
  game.tick(21649);
  assert.equal(game.players[0].hp, 2000);
  assert.equal(game.players[1].missed.size, 2);
  assert.equal(game.players[1].timeouts, 1);
});

test('护盾挡一次致命普攻并保留 1 点生命，下次普攻触发 KO', () => {
  const game = createMatch(words, { ...config, maxHp: 100, seconds: 0 }, 0);
  chooseCorrect(game, 0, 0);
  assert.equal(game.players[1].hp, 1);
  assert.equal(game.players[1].shield, false);
  assert.equal(game.events.at(-1).shielded, true);
  assert.equal(game.result, null);
  chooseCorrect(game, 0, 650);
  assert.equal(game.players[1].hp, 0);
  assert.equal(game.result.winner, 0);
});

test('大招在对手有护盾时仍可直接 KO', () => {
  const game = createMatch(words, { ...config, maxHp: 700, seconds: 0 }, 0);
  for (const time of [0, 650, 1300]) chooseCorrect(game, 0, time);
  assert.equal(game.players[1].hp, 230);
  assert.equal(game.players[1].shield, true);
  game.special(0, 1300);
  assert.equal(game.players[1].hp, 0);
  assert.equal(game.players[1].shield, true);
  assert.equal(game.result.winner, 0);
});

test('双方同时超时会各自记录错词并进入下一题', () => {
  const game = createMatch(words, config, 0);
  game.tick(5000);
  assert.deepEqual(game.players.map((player) => player.timeouts), [1, 1]);
  assert.deepEqual(game.players.map((player) => player.missed.size), [1, 1]);
  game.tick(5650);
  assert.deepEqual(game.players.map((player) => player.feedback), [null, null]);
});

test('换题边界的旧按钮输入不会被算到下一题', () => {
  const game = createMatch(words, config, 0);
  const oldQuestion = game.players[0].question;
  chooseCorrect(game, 0, 0);
  assert.equal(game.answer(0, oldQuestion.correctIndex, 650), null);
  assert.notEqual(game.players[0].question, oldQuestion);
  assert.equal(game.players[0].correct, 1);
});
