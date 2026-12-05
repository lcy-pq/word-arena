const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMatch, parseWords } = require('./src/game.js');

const words = parseWords('cloud,云\nriver\t河\nstream 河\ntree 树\nroad 路\nturn down 调低');
const config = { target: 12, seconds: 5, mode: 'en' };
const chooseCorrect = (game, side, time) => game.answer(side, game.players[side].question.correctIndex, time);
const chooseWrong = (game, side, time) => game.answer(side, (game.players[side].question.correctIndex + 1) % 4, time);

test('两方向均生成四个不同的选项，中文同义项不同时出现在选项里', () => {
  for (const mode of ['en', 'zh', 'mix']) {
    const game = createMatch(words, { ...config, mode, target: 200 }, 0);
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

test('两人可独立作答，反馈期间重复输入无效，三次答对后可加速', () => {
  const game = createMatch(words, config, 0);
  assert.notEqual(game.players[0].question.prompt, game.players[1].question.prompt);
  assert.equal(chooseCorrect(game, 0, 100).correct, true);
  assert.equal(chooseCorrect(game, 1, 100).correct, true);
  assert.equal(chooseCorrect(game, 0, 101), null);
  assert.equal(game.boost(0, 101), false);
  for (const time of [1000, 2000]) {
    game.tick(time);
    chooseCorrect(game, 0, time);
  }
  assert.equal(game.players[0].score, 6);
  assert.equal(game.boost(0, 2000), true);
  assert.equal(game.players[0].score, 9);
  game.tick(3000);
  chooseCorrect(game, 0, 3000);
  assert.equal(game.result.winner, 0);
});

test('暂停停止计时，保护仅挡住一次失误，答错和超时记录错词', () => {
  const game = createMatch(words, config, 0);
  game.pause(2000);
  game.tick(12000);
  assert.equal(game.players[1].timeouts, 0);
  assert.equal(chooseWrong(game, 1, 12000), null);
  game.resume(12000);
  assert.equal(game.players[1].deadline, 15000);
  chooseWrong(game, 1, 14999);
  assert.equal(game.players[0].score, 0);
  assert.equal(game.players[1].guard, false);
  game.tick(15849);
  game.tick(20849);
  assert.equal(game.players[0].score, 1);
  assert.equal(game.players[1].missed.size, 2);
  assert.equal(game.players[1].timeouts, 1);
});

test('同时超时且都达到目标时判平局', () => {
  const game = createMatch(words, { ...config, target: 1 }, 0);
  game.tick(5000);
  game.tick(5850);
  game.tick(10850);
  assert.equal(game.result.winner, null);
  assert.deepEqual(game.players.map((player) => player.timeouts), [2, 2]);
});
