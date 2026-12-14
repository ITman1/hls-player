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
  assert.match(strFromU8(files['config.xml']), /<name>HLS Player<\/name>/);
  assert.match(strFromU8(files['index.html']), /<title>HLS Player<\/title>/);
  assert.match(strFromU8(files['index.html']), /src="stream\.js"[\s\S]*src="player\.js"/);
  assert.match(strFromU8(files['LICENSE.txt']), /MIT License/);
  assert.match(strFromU8(files['hls.LICENSE.txt']), /Dailymotion/);
  assert.match(strFromU8(files['Apache-2.0.txt']), /Apache License/);
});

test('local URL stays in its own package and is treated as data', () => {
  const url = 'https://example.org/live.m3u8?key=";throw(1);//&p=A%2Fb';
  const files = unzipSync(build({ STREAM_URL: url }));
  const ctx = { window: {} };
  vm.runInNewContext(strFromU8(files['stream.js']), ctx);
  assert.equal(ctx.window.defaultStreamUrl, url);
  assert.equal(Object.keys(files).some(name => name.startsWith('.env')), false);
});

test('local name is escaped in the TV menu, title and loading screen', () => {
  const files = unzipSync(build({ APP_NAME: 'Přístav & <Jih> $&' }));
  const escaped = 'Přístav &amp; &lt;Jih&gt; $&amp;';
  assert.ok(strFromU8(files['config.xml']).includes('<name>' + escaped + '</name>'));
  const html = strFromU8(files['index.html']);
  assert.ok(html.includes('<title>' + escaped + '</title>'));
  assert.ok(html.includes(escaped + '</h1>'));
});

test('changing the display name keeps the same installation ID', () => {
  const standard = strFromU8(unzipSync(build())['config.xml']);
  const custom = strFromU8(unzipSync(build({ APP_NAME: 'My Camera' }))['config.xml']);
  assert.ok(standard.includes('id="hlsplayer1.HLSPlayer" package="hlsplayer1"'));
  assert.equal(custom, standard.replace('<name>HLS Player</name>', '<name>My Camera</name>'));
});
