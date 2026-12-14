const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');
const { zipSync } = require('fflate');

const defaultAppId = 'hlsplayer1.HLSPlayer';

function validateUrl(value) {
  const url = URL.parse(value);
  if (!url || !/^https?:\/\/[^/]/i.test(value) || /[\s\\]/.test(value) ||
      url.username || url.password || !/\.m3u8$/i.test(url.pathname)) {
    throw new Error('STREAM_URL must be an HTTP(S) URL ending in .m3u8 with no embedded credentials.');
  }
}

function render(name, values) {
  const template = fs.readFileSync(path.join(__dirname, 'tv', name), 'utf8');
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  return Buffer.from(template.replace(/{{(\w+)}}/g, (_, key) =>
    values[key].replace(/[&<>"']/g, ch => entities[ch])));
}

function build(config = {}) {
  const streamUrl = config.STREAM_URL || '';
  if (streamUrl) validateUrl(streamUrl);
  const appId = config.TIZEN_APP_ID || defaultAppId;
  if (!/^[a-zA-Z0-9]{10}\.[a-zA-Z0-9_]+$/.test(appId)) {
    throw new Error('Invalid TIZEN_APP_ID. Expected a 10-character package ID followed by a dot and the app ID.');
  }
  const values = {
    APP_NAME: config.APP_NAME?.trim() || 'HLS Player',
    TIZEN_APP_ID: appId,
    PACKAGE_ID: appId.split('.')[0],
    WIDGET_ID: config.WIDGET_ID || 'http://hlsplayer.local/HLSPlayer'
  };
  const files = {};
  for (const name of ['config.xml', 'index.html']) files[name] = render(name, values);
  for (const name of ['player.js', 'icon.png', 'logo.svg', 'Apache-2.0.txt']) {
    files[name] = fs.readFileSync(path.join(__dirname, 'tv', name));
  }
  files['LICENSE.txt'] = fs.readFileSync(path.join(__dirname, 'LICENSE'));
  files['stream.js'] = Buffer.from(
    'window.defaultStreamUrl = ' + JSON.stringify(streamUrl) + ';\n' +
    'window.streamStorageKey = ' + JSON.stringify(config.STORAGE_KEY || '') + ';\n'
  );
  const hls = path.dirname(require.resolve('hls.js'));
  files['hls.light.min.js'] = fs.readFileSync(path.join(hls, 'hls.light.min.js'));
  files['hls.LICENSE.txt'] = fs.readFileSync(path.join(hls, '..', 'LICENSE'));
  return zipSync(files);
}

if (require.main === module) {
  const local = process.argv.includes('--local');
  const config = local ? parseEnv(fs.readFileSync(path.join(__dirname, '.env.local'), 'utf8')) : {};
  const widget = build(config);
  const filename = (config.TIZEN_APP_ID || defaultAppId).split('.')[1] + '.wgt';
  const output = path.join(__dirname, 'dist', local ? 'local' : '', filename);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, widget);
  console.log(output);
}

module.exports = { build };
