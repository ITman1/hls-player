const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');
const { zipSync } = require('fflate');

function localUrl() {
  const { STREAM_URL } = parseEnv(fs.readFileSync(path.join(__dirname, '.env.local'), 'utf8'));
  const url = URL.parse(STREAM_URL);
  if (!url || !/^https?:\/\/[^/]/i.test(STREAM_URL) || /[\s\\]/.test(STREAM_URL) ||
      url.username || url.password || !/\.m3u8$/i.test(url.pathname)) {
    throw new Error('Zkontrolujte STREAM_URL v .env.local. Zadejte HTTP(S) adresu .m3u8 bez přihlašovacích údajů.');
  }
  return STREAM_URL;
}

function build(streamUrl = '') {
  const files = {};
  for (const name of ['config.xml', 'index.html', 'player.js', 'icon.png', 'logo.svg', 'Apache-2.0.txt']) {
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
  const output = path.join(__dirname, 'dist', local ? 'local' : '', 'RybarkaTV.wgt');
  const widget = build(local ? localUrl() : '');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, widget);
  console.log(output);
}

module.exports = { build };
