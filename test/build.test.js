const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { unzipSync, strFromU8 } = require('fflate');
const { build } = require('../build');

test('public package has no preset, includes notices and loads settings before playback', () => {
  const files = unzipSync(build());
  const ctx = { window: {} };
  vm.runInNewContext(strFromU8(files['stream.js']), ctx);
  assert.equal(ctx.window.defaultStreamUrl, '');
  assert.match(strFromU8(files['index.html']), /src="stream\.js"[\s\S]*src="player\.js"/);
  assert.match(strFromU8(files['LICENSE.txt']), /MIT License/);
  assert.match(strFromU8(files['hls.LICENSE.txt']), /Dailymotion/);
  assert.match(strFromU8(files['Apache-2.0.txt']), /Apache License/);
});

test('local URL stays in its own package and is treated as data', () => {
  const url = 'https://example.org/live.m3u8?key=";throw 1;//&p=A%2Fb';
  const files = unzipSync(build(url));
  const ctx = { window: {} };
  vm.runInNewContext(strFromU8(files['stream.js']), ctx);
  assert.equal(ctx.window.defaultStreamUrl, url);
  assert.equal(Object.keys(files).some(name => name.startsWith('.env')), false);
});
