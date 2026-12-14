const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { unzipSync, strFromU8 } = require('fflate');
const { build } = require('../build');

const exampleUrl = 'https://example.org/live/index.m3u8';

// Stub Samsung's TV-only APIs and control time without a network connection.
function setup(t, mse = true, storage = new Map(), defaultStreamUrl = exampleUrl, lang) {
  const files = unzipSync(build({ STREAM_URL: defaultStreamUrl, APP_LANG: lang }));
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const events = {};
  const elements = {};
  const document = {
    addEventListener(name, fn) { events[name] = fn; },
    getElementById(id) {
      return elements[id] ||= {
        style: {},
        focus() { document.activeElement = this; this.onfocus?.(); },
        blur() {
          if (document.activeElement !== this) return;
          document.activeElement = null;
          this.onblur?.();
        },
        click() { this.onclick(); }
      };
    }
  };
  const noop = () => {};
  Object.assign(document.getElementById('video'), {
    load: noop, pause: noop, removeAttribute: noop, play: noop
  });
  const av = {
    open: t.mock.fn(), play: t.mock.fn(), close: t.mock.fn(),
    stop: noop, setDisplayRect: noop,
    setListener(listener) { this.listener = listener; },
    prepareAsync(ready, fail) { this.ready = ready; this.fail = fail; }
  };
  const loadSource = t.mock.fn();
  class Hls {
    static isSupported() { return mse; }
    static Events = { ERROR: 'error', MANIFEST_PARSED: 'parsed' };
    on(name, fn) { this[name] = fn; }
    loadSource(url) { loadSource(url); }
    attachMedia() { this.parsed(); }
    destroy() {}
  }
  const exit = t.mock.fn();
  const ctx = {
    document, webapis: { avplay: av }, Hls, addEventListener: noop,
    tizen: { application: { getCurrentApplication: () => ({ exit }) } },
    localStorage: {
      getItem: key => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    },
    setTimeout, clearTimeout, Date, URL
  };
  ctx.window = ctx;
  vm.runInNewContext(strFromU8(files['config.js']), ctx);
  vm.runInNewContext(strFromU8(files['player.js']), ctx);
  return {
    av, elements, exit, storage, loadSource, document,
    tick: ms => t.mock.timers.tick(ms),
    key: keyCode => events.keydown({ keyCode, preventDefault: noop }),
    hide(hidden) { document.hidden = hidden; events.visibilitychange(); }
  };
}

test('AVPlay starts automatically, hides controls and ignores old callbacks on reload', t => {
  const { av, key, elements } = setup(t);
  assert.equal(elements.status.textContent, 'Connecting to stream…');
  assert.equal(av.open.mock.calls[0].arguments[0], exampleUrl);
  const stale = av.ready;
  key(13);
  stale();
  av.ready();
  assert.equal(av.play.mock.callCount(), 1);
  av.listener.oncurrentplaytime(1000);
  assert.equal(elements.loading.style.display, 'none');
  assert.equal(elements.info.style.display, 'none');
  key(38);
  assert.equal(elements.info.style.display, 'block');
  assert.match(elements.mode.textContent, /Live/);
});

test('Czech widget uses Czech controls, playback errors and retry messages', t => {
  const { av, key, elements } = setup(t, true, new Map(), exampleUrl, 'cs');
  assert.equal(elements.status.textContent, 'Připojuji se k přenosu…');
  key(39);
  assert.match(elements.hint.textContent, /Hotovo/);
  key(65376);
  assert.match(elements.hint.textContent, /potvrdit/);
  key(10009);
  av.listener.onstreamcompleted();
  assert.match(elements.detail.textContent, /Poslední chyba .*konec přenosu/);
  assert.equal(elements.status.textContent, 'Další pokus za 2 s…');
});

test('Slovak widget uses Slovak settings, live status and retry messages', t => {
  const { av, key, elements } = setup(t, true, new Map(), exampleUrl, 'sk');
  assert.equal(elements.status.textContent, 'Pripájam sa k prenosu…');
  key(39);
  assert.match(elements.hint.textContent, /Zadajte adresu/);
  key(10009);
  av.ready();
  av.listener.oncurrentplaytime(1000);
  assert.match(elements.mode.textContent, /Naživo/);
  av.listener.onstreamcompleted();
  assert.match(elements.detail.textContent, /Posledná chyba .*koniec prenosu/);
  assert.equal(elements.status.textContent, 'Ďalší pokus o 2 s…');
});

test('failed prepare switches to hls.js once and end of stream retries AVPlay', t => {
  const { av, tick, elements } = setup(t);
  av.fail({ name: 'InvalidAccessError' });
  assert.equal(elements.status.textContent, 'Retrying in 2 s…');
  av.listener.onerror('late error');
  tick(2000);
  assert.match(elements.mode.textContent, /hls.js/);
  assert.match(elements.detail.textContent, /InvalidAccessError/);
  elements.video.onended();
  tick(5000);
  assert.equal(av.open.mock.callCount(), 2);
});

test('stalled clock triggers retry even when callbacks continue, without MSE', t => {
  const { av, tick } = setup(t, false);
  av.ready();
  av.listener.oncurrentplaytime(500);
  tick(20000);
  av.listener.oncurrentplaytime(500);
  tick(5000);
  tick(2000);
  assert.equal(av.open.mock.callCount(), 2);
});

test('hidden app and Back cancel pending retries, foreground reconnects', t => {
  const { av, tick, hide, exit, key } = setup(t);
  tick(30000);
  hide(true);
  tick(60000);
  assert.equal(av.open.mock.callCount(), 1);
  hide(false);
  assert.equal(av.open.mock.callCount(), 2);
  av.listener.onerror('network');
  key(10009);
  tick(60000);
  assert.equal(exit.mock.callCount(), 1);
  assert.equal(av.open.mock.callCount(), 2);
});

const otherUrl = 'https://other.example:8443/cam/live.m3u8?token=A%2Fb&lang=cs';

test('public build asks once for a URL and never tries to play an empty address', t => {
  const { av, key, storage, elements, document, loadSource, hide, tick } = setup(t, true, new Map(), '');
  assert.equal(document.activeElement, elements.address);
  assert.equal(elements.address.value, '');
  assert.equal(elements.reset.style.display, 'none');
  assert.match(elements.hint.textContent, /Done/);
  key(65376);
  key(37);
  assert.equal(document.activeElement, elements.cancel);
  key(39);
  assert.equal(document.activeElement, elements.save);
  key(39);
  assert.equal(document.activeElement, elements.cancel);
  key(13);
  assert.equal(elements.settings.style.display, 'none');
  assert.match(elements.status.textContent, /m3u8/);
  key(39);
  elements.address.value = otherUrl;
  hide(true);
  hide(false);
  tick(60000);
  assert.equal(av.open.mock.callCount(), 0);
  assert.equal(loadSource.mock.callCount(), 0);
  key(65376);
  key(13);
  assert.equal(av.open.mock.calls[0].arguments[0], otherUrl);
  assert.equal(storage.get('player.streamUrl'), otherUrl);
  t.mock.timers.reset();
  const next = setup(t, true, storage, '');
  assert.equal(next.av.open.mock.calls[0].arguments[0], otherUrl);
});

test('Samsung Done allows confirmation, saved URL survives restart and feeds both players', t => {
  const { av, key, storage, elements, document, loadSource } = setup(t);
  key(39);
  assert.equal(document.activeElement, elements.address);
  assert.equal(elements.address.value, av.open.mock.calls[0].arguments[0]);
  elements.address.value = otherUrl;
  key(37);
  key(39);
  assert.equal(loadSource.mock.callCount(), 0);
  key(65376);
  assert.equal(document.activeElement, elements.save);
  assert.equal(storage.size, 0);
  key(13);
  assert.equal(av.open.mock.calls[1].arguments[0], otherUrl);
  key(37);
  assert.equal(loadSource.mock.calls[0].arguments[0], otherUrl);
  t.mock.timers.reset();
  const next = setup(t, true, storage);
  assert.equal(next.av.open.mock.calls[0].arguments[0], otherUrl);
});

test('Cancel and Back discard edits, and reset requires a separate save', t => {
  const { key, elements, av, exit, storage } = setup(t);
  key(39);
  const original = elements.address.value;
  elements.address.value = otherUrl;
  key(65385);
  key(39);
  assert.equal(elements.address.value, original);
  elements.address.value = otherUrl;
  key(65376);
  key(13);
  key(39);
  key(65376);
  key(39);
  key(13);
  assert.equal(elements.address.value, original);
  assert.equal(storage.size, 1);
  key(10009);
  assert.equal(exit.mock.callCount(), 0);
  key(39);
  assert.equal(elements.address.value, otherUrl);
  key(65376);
  key(39);
  key(13);
  key(13);
  assert.equal(storage.size, 0);
  assert.equal(av.open.mock.calls.at(-1).arguments[0], original);
});

test('invalid inputs and failed storage do not restart playback or lose the saved URL', t => {
  const storage = new Map([['player.streamUrl', otherUrl]]);
  const { key, elements, av } = setup(t, true, storage);
  key(39);
  key(65376);
  for (const bad of ['', 'file:///a.m3u8', 'https://host/cam.mp4', 'https://bad host/a.m3u8']) {
    elements.address.value = bad;
    key(13);
    assert.equal(elements.hint.className, 'error');
    assert.equal(elements.settings.style.display, 'block');
  }
  storage.set = () => { throw Error('quota'); };
  elements.address.value = 'https://example.org/live.m3u8';
  key(13);
  assert.match(elements.hint.textContent, /could not save/);
  assert.equal(av.open.mock.callCount(), 1);
  assert.equal(storage.get('player.streamUrl'), otherUrl);
});
