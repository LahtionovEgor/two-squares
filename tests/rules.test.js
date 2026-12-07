const assert=require('node:assert/strict');const R=require('../src/rules.js');
assert.equal(R.ready(0,100,5),true);assert.equal(R.ready(0,99,5),false);assert.equal(R.ready(0,100,4),false);assert.equal(R.ready(1,100,4),true);assert.equal(R.ready(1,100,3),false);assert.equal(R.ready(2,200,6),false);assert.equal(R.paint(4,10),6);assert.equal(R.paint(11,10),0);assert.equal(R.hit({x:0,y:0},{x:3,y:4},6),true);assert.equal(R.hit({x:0,y:0},{x:3,y:4},5),false);console.log('10 rule assertions passed');

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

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
