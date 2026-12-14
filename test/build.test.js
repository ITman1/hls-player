const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { unzipSync, strFromU8 } = require('fflate');
const { build, buildLocal } = require('../build');

test('public package has no preset, includes notices and loads settings before playback', () => {
  const files = unzipSync(build());
  const ctx = { window: {} };
  vm.runInNewContext(strFromU8(files['config.js']), ctx);
  assert.equal(ctx.window.defaultStreamUrl, '');
  assert.equal(ctx.window.playerText.live, 'Live');
  for (const name of ['logo.svg', 'icon.png']) {
    assert.ok(fs.readFileSync(path.join(__dirname, '..', 'tv', name)).equals(files[name]));
  }
  assert.match(strFromU8(files['config.xml']), /<name>HLS Player<\/name>/);
  assert.match(strFromU8(files['index.html']), /<title>HLS Player<\/title>/);
  assert.match(strFromU8(files['index.html']), /src="config\.js"[\s\S]*src="player\.js"/);
  assert.match(strFromU8(files['LICENSE.txt']), /MIT License/);
  assert.match(strFromU8(files['hls.LICENSE.txt']), /Dailymotion/);
  assert.match(strFromU8(files['Apache-2.0.txt']), /Apache License/);
});

test('local URL stays in its own package and is treated as data', () => {
  const url = 'https://example.org/live.m3u8?key=";throw(1);//&p=A%2Fb';
  const files = unzipSync(build({ STREAM_URL: url }));
  const ctx = { window: {} };
  vm.runInNewContext(strFromU8(files['config.js']), ctx);
  assert.equal(ctx.window.defaultStreamUrl, url);
  assert.equal(Object.keys(files).some(name => name.startsWith('.env')), false);
});

test('each package contains just the selected language and cz maps to cs', () => {
  const en = unzipSync(build());
  const cs = unzipSync(build({ APP_LANG: 'cs' }));
  const sk = unzipSync(build({ APP_LANG: 'sk' }));
  assert.deepEqual(unzipSync(build({ APP_LANG: 'cz' })), cs);
  assert.match(strFromU8(en['index.html']), /lang="en"[\s\S]*Save and play/);
  assert.match(strFromU8(cs['index.html']), /lang="cs"[\s\S]*Uložit a přehrát/);
  assert.match(strFromU8(sk['index.html']), /lang="sk"[\s\S]*Uložiť a prehrať/);
  const contents = files => Buffer.concat(Object.values(files)).toString();
  assert.doesNotMatch(contents(en), /Uložit a přehrát|Připojuji se|Uložiť a prehrať|Pripájam sa/);
  assert.doesNotMatch(contents(cs), /Save and play|Connecting to stream|Uložiť a prehrať|Pripájam sa/);
  assert.doesNotMatch(contents(sk), /Save and play|Connecting to stream|Uložit a přehrát|Připojuji se/);
  assert.throws(() => build({ APP_LANG: 'fr' }), /Unsupported language/);
});

test('all translations provide the same UI strings and retry placeholder', () => {
  const en = require('../locales/en.json');
  for (const name of fs.readdirSync(path.join(__dirname, '../locales'))) {
    const locale = require('../locales/' + name);
    for (const group of ['html', 'player']) {
      assert.deepEqual(Object.keys(locale[group]).sort(), Object.keys(en[group]).sort(), name);
      for (const value of Object.values(locale[group])) assert.ok(value.trim());
    }
    assert.match(locale.player.retry, /\{seconds\}/);
  }
});

test('local language can be set without changing the standard build', t => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), 'hls-lang-'));
  t.after(() => tmp.remove());
  fs.writeFileSync(path.join(tmp.path, '.env.local'), 'APP_LANG=cs\n');
  const html = widget => strFromU8(unzipSync(widget)['index.html']);
  assert.match(html(buildLocal(tmp.path)), /lang="cs"/);
  assert.match(html(buildLocal(tmp.path, 'en')), /lang="en"/);
  assert.match(html(build()), /lang="en"/);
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

test('only private builds use local artwork and only the requested assets are included', t => {
  const tmp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), 'hls-artwork-'));
  t.after(() => tmp.remove());
  const dir = path.join(tmp.path, 'branding.local');
  const standard = unzipSync(build());
  const local = () => unzipSync(buildLocal(tmp.path));
  assert.deepEqual(local(), standard);

  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'logo.svg'), '<svg id="custom"/>');
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'private notes');
  const branded = local();
  assert.equal(strFromU8(branded['logo.svg']), '<svg id="custom"/>');
  assert.match(strFromU8(branded['index.html']), /<img src="logo\.svg" alt="HLS Player"><\/h1>/);
  assert.deepEqual(branded['icon.png'], standard['icon.png']);
  assert.equal(branded['notes.txt'], undefined);

  fs.writeFileSync(path.join(dir, 'logo.png'), 'custom PNG');
  assert.throws(local, /either logo.svg or logo.png/);
  fs.unlinkSync(path.join(dir, 'logo.svg'));
  fs.writeFileSync(path.join(dir, 'icon.png'), 'custom icon');
  const png = local();
  assert.equal(strFromU8(png['logo.png']), 'custom PNG');
  assert.match(strFromU8(png['index.html']), /src="logo\.png"/);
  assert.equal(png['logo.svg'], undefined);
  assert.equal(strFromU8(png['icon.png']), 'custom icon');
  fs.unlinkSync(path.join(dir, 'logo.png'));
  const iconOnly = local();
  assert.deepEqual(iconOnly['logo.svg'], standard['logo.svg']);
  assert.deepEqual(iconOnly['index.html'], standard['index.html']);
  assert.deepEqual(unzipSync(build()), standard);
});
