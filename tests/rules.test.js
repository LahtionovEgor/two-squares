const assert=require('node:assert/strict');const R=require('../src/rules.js');
assert.equal(R.ready(0,100,5),true);assert.equal(R.ready(0,99,5),false);assert.equal(R.ready(0,100,4),false);assert.equal(R.ready(1,100,4),true);assert.equal(R.ready(1,100,3),false);assert.equal(R.ready(2,200,6),false);assert.equal(R.paint(4,10),6);assert.equal(R.paint(11,10),0);assert.equal(R.hit({x:0,y:0},{x:3,y:4},6),true);assert.equal(R.hit({x:0,y:0},{x:3,y:4},5),false);console.log('10 rule assertions passed');

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const unlockedZones = count => Array.from({ length: 8 }, (_, id) => id).filter(id => R.available(id, count));
assert.deepEqual(unlockedZones(0), [0, 1, 2, 3]);
assert.deepEqual(unlockedZones(1), [0, 1, 2, 3]);
assert.deepEqual(unlockedZones(2), [0, 1, 2, 3, 4, 5, 6]);
assert.deepEqual(unlockedZones(5), [0, 1, 2, 3, 4, 5, 6]);
assert.deepEqual(unlockedZones(6), [0, 1, 2, 3, 4, 5, 6, 7]);
assert.deepEqual(R.readBuildings([1]), [1], 'keep the MVP reward');
assert.deepEqual(R.readBuildings([1, 3, 3, 6, 7, Infinity, '2']), [1, 3, 6]);
console.log('Campaign unlock and legacy reward assertions passed');

const frames = new Map();
let nextFrameId = 0;
const context = vm.createContext({
  requestAnimationFrame(callback) {
    const id = nextFrameId++;
    frames.set(id, callback);
    return id;
  },
  cancelAnimationFrame(id) {
    frames.delete(id);
  },
});
const source = readFileSync(join(__dirname, '../game.js'), 'utf8');
const game = vm.runInContext(source + '\nGame;', context);
game.scene = 'check';
game.ctx = { clearRect() {} };

game.resume();
game.pause();
assert.equal(frames.size, 0, 'pausing must cancel the pending frame');
game.resume();
game.resume();
assert.equal(frames.size, 1, 'resuming must keep one frame pending');
const [[id, callback]] = frames;
frames.delete(id);
callback(16);
assert.equal(frames.size, 1, 'a resumed frame must schedule one successor');
game.pause();
assert.equal(frames.size, 0, 'the successor frame must also be cancellable');
console.log('Animation loop lifecycle passed');

context.Rules = R;
const campaignScripts = [
  'campaign.js', 'zones-motion.js', 'zones-construction.js', 'zones-finale.js',
].map(file => readFileSync(join(__dirname, '../src', file), 'utf8'));
const modes = vm.runInContext(campaignScripts.join('\n') + '\nCampaignModes;', context);
assert.deepEqual(Object.keys(modes), ['2', '3', '4', '5', '6', '7']);

const rhythm = modes[6];
const run = rhythm.create();
rhythm.input(run, 'activate');
rhythm.input(run, 'activate');
assert.equal(run.score, 0, 'pressing before the beat must leave the score at zero');
for (let frame = 0; frame < 113; frame++) rhythm.update(run, 1 / 60);
rhythm.input(run, 'activate');
rhythm.input(run, 'activate');
assert.equal(run.score, 1, 'a beat may score once');
assert.equal(rhythm.create(JSON.parse(JSON.stringify(run))).score, 1);

const finale = modes[7];
const mural = finale.create();
for (const [index, turns] of [3, 2, 1, 1, 1, 2].entries()) {
  if (index === 3) {
    finale.input(mural, 'down');
    finale.input(mural, 'left');
    finale.input(mural, 'left');
  } else if (index > 0) {
    finale.input(mural, 'right');
  }
  for (let turn = 0; turn < turns; turn++) finale.input(mural, 'activate');
}
assert.equal(mural.score, finale.goal);
assert.equal(finale.create(JSON.parse(JSON.stringify(mural))).score, finale.goal);
console.log('Rhythm timing and finale persistence passed');
