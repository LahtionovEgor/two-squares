const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const scripts = ['world.js', 'game.js'].map(file =>
  new vm.Script(readFileSync(join(__dirname, '..', file), 'utf8'), { filename: file })
);

function newGame(kind = 'red') {
  const context = vm.createContext({});
  for (const script of scripts) script.runInContext(context);
  const state = vm.runInContext('({ Game, World, CONTROL })', context);
  state.Game.w = 390;
  state.Game.h = 844;
  state.Game.startRun(kind);
  return state;
}

test('White builds 150 collectible dots outside obstacles', () => {
  const { World } = newGame();
  assert.equal(World.dots.length, World.DOTS_PER_ZONE);
  assert.equal(World.dots.length, 150);
  for (const dot of World.dots) {
    assert.equal(dot.taken, false);
    assert.equal(World.inWall(dot.x, dot.y, World.CELL * 0.6), false);
  }
  assert.equal(new Set(World.dots.map(d => d.x + ':' + d.y)).size, 150);
});

test('same stick input accelerates red faster than black', () => {
  const red = newGame('red').Game;
  const black = newGame('black').Game;
  for (const game of [red, black]) {
    game.stick.active = true;
    game.stick.x = 40;
    for (let frame = 0; frame < 5; frame++) game.update(1 / 60);
  }
  assert.ok(red.hero.vx > black.hero.vx && black.hero.vx > 0);
  assert.ok(red.hero.x > black.hero.x);
});

test('dash cannot cross an actual thin wall in White', () => {
  const { Game, World } = newGame();
  const wall = World.walls.find(w => w.kind === 'black' && w.w === World.CELL && w.h > w.w);
  assert.ok(wall);
  Game.hero.x = wall.x - Game.hero.half - 12;
  Game.hero.y = wall.y + wall.h / 2;
  const x = Game.hero.x;
  Game.dash(1, 0);
  for (let frame = 0; frame < 4; frame++) Game.update(0.05);
  assert.ok(Game.hero.x > x);
  assert.ok(Game.hero.x + Game.hero.half <= wall.x + 1e-8);
  assert.equal(Game.hero.dash, 0);
});

test('dash cooldown prevents an immediate second dash', () => {
  const { Game, CONTROL } = newGame();
  Game.dash(1, 0);
  Game.update(1 / 60);
  const remaining = Game.hero.dash;
  assert.ok(remaining > 0);
  Game.dash(0, 1);
  assert.equal(Game.hero.dash, remaining);
  assert.equal(Game.hero.dx, 1);
  assert.equal(Game.hero.dy, 0);
  for (let frame = 0; frame < Math.ceil(CONTROL.dashCooldown * 60) + 1; frame++) Game.update(1 / 60);
  Game.dash(0, 1);
  assert.ok(Game.hero.dash > 0);
  assert.equal(Game.hero.dy, 1);
});

test('one dot counts only once and a new run resets progress', () => {
  const { Game, World } = newGame();
  const dot = World.dots[0];
  Game.hero.x = dot.x;
  Game.hero.y = dot.y;
  Game.update(1 / 60);
  Game.update(1 / 60);
  assert.equal(dot.taken, true);
  assert.equal(Game.stats.taken, 1);
  assert.equal(Game.stats.energy, 1);
  Game.startRun('red');
  assert.equal(Game.stats.taken, 0);
  assert.equal(Game.stats.energy, 0);
  assert.equal(Game.stats.lives, 3);
  assert.ok(World.dots.every(item => !item.taken));
});

test('100 energy grants exactly one extra life', () => {
  const { Game, World } = newGame();
  Game.stats.energy = 99;
  Game.hero.x = World.dots[0].x;
  Game.hero.y = World.dots[0].y;
  Game.update(1 / 60);
  Game.update(1 / 60);
  assert.equal(Game.stats.energy, 0);
  assert.equal(Game.stats.lives, 4);
  assert.equal(Game.stats.taken, 1);
});
