const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');
const { zipSync } = require('fflate');

function validateUrl(value) {
  const url = URL.parse(value);
  if (!url || !/^https?:\/\/[^/]/i.test(value) || /[\s\\]/.test(value) ||
      url.username || url.password || !/\.m3u8$/i.test(url.pathname)) {
    throw new Error('STREAM_URL must be an HTTP(S) URL ending in .m3u8 with no embedded credentials.');
  }
}

function render(name, appName) {
  const template = fs.readFileSync(path.join(__dirname, 'tv', name), 'utf8');
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  const escaped = appName.replace(/[&<>"']/g, ch => entities[ch]);
  return Buffer.from(template.replaceAll('{{APP_NAME}}', () => escaped));
}

function build(config = {}) {
  const streamUrl = config.STREAM_URL || '';
  if (streamUrl) validateUrl(streamUrl);
  const appName = config.APP_NAME?.trim() || 'HLS Player';
  const files = {};
  for (const name of ['config.xml', 'index.html']) files[name] = render(name, appName);
  for (const name of ['player.js', 'icon.png', 'logo.svg', 'Apache-2.0.txt']) {
    files[name] = fs.readFileSync(path.join(__dirname, 'tv', name));
  }
  files['LICENSE.txt'] = fs.readFileSync(path.join(__dirname, 'LICENSE'));
  files['stream.js'] = Buffer.from('window.defaultStreamUrl = ' + JSON.stringify(streamUrl) + ';\n');
  const hls = path.dirname(require.resolve('hls.js'));
  files['hls.light.min.js'] = fs.readFileSync(path.join(hls, 'hls.light.min.js'));
  files['hls.LICENSE.txt'] = fs.readFileSync(path.join(hls, '..', 'LICENSE'));
  return zipSync(files);
}

if (require.main === module) {
  const local = process.argv.includes('--local');
  const config = local ? parseEnv(fs.readFileSync(path.join(__dirname, '.env.local'), 'utf8')) : {};
  const widget = build(config);
  const output = path.join(__dirname, 'dist', local ? 'local' : '', 'HLSPlayer.wgt');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, widget);
  console.log(output);
}

module.exports = { build };
