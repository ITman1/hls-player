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
  assert.equal(ctx.window.streamStorageKey, '');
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

test('an existing installation can retain its own identifiers and saved address key', () => {
  const files = unzipSync(build({
    TIZEN_APP_ID: 'camera0001.Camera',
    WIDGET_ID: 'http://camera.local/Camera',
    STORAGE_KEY: 'camera.streamUrl'
  }));
  const xml = strFromU8(files['config.xml']);
  assert.ok(xml.includes('id="camera0001.Camera" package="camera0001"'));
  assert.ok(xml.includes('id="http://camera.local/Camera"'));
  const ctx = { window: {} };
  vm.runInNewContext(strFromU8(files['stream.js']), ctx);
  assert.equal(ctx.window.streamStorageKey, 'camera.streamUrl');
  assert.throws(() => build({ TIZEN_APP_ID: 'camera0001.../bad' }), /TIZEN_APP_ID/);
});
