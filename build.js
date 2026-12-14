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

function render(name, appName, logo) {
  const template = fs.readFileSync(path.join(__dirname, 'tv', name), 'utf8');
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  const escaped = appName.replace(/[&<>"']/g, ch => entities[ch]);
  const values = {
    APP_NAME: escaped,
    LOGO_FILE: logo || 'logo.svg',
    LOGO_ALT: logo ? escaped : '',
    CAPTION: logo ? '' : escaped
  };
  return Buffer.from(template.replace(/{{(\w+)}}/g, (_, key) => values[key]));
}

function build(config = {}, brandingDir) {
  const streamUrl = config.STREAM_URL || '';
  if (streamUrl) validateUrl(streamUrl);
  const appName = config.APP_NAME?.trim() || 'HLS Player';
  const hasAsset = name => brandingDir && fs.existsSync(path.join(brandingDir, name));
  const logos = ['logo.svg', 'logo.png'].filter(hasAsset);
  if (logos.length > 1) throw new Error('Choose either logo.svg or logo.png in branding.local.');
  const [logo] = logos;
  const tv = path.join(__dirname, 'tv');
  const files = {};
  for (const name of ['config.xml', 'index.html']) files[name] = render(name, appName, logo);
  for (const name of ['player.js', 'Apache-2.0.txt']) {
    files[name] = fs.readFileSync(path.join(tv, name));
  }
  for (const name of ['icon.png', logo || 'logo.svg']) {
    files[name] = fs.readFileSync(path.join(hasAsset(name) ? brandingDir : tv, name));
  }
  files['LICENSE.txt'] = fs.readFileSync(path.join(__dirname, 'LICENSE'));
  files['stream.js'] = Buffer.from('window.defaultStreamUrl = ' + JSON.stringify(streamUrl) + ';\n');
  const hls = path.dirname(require.resolve('hls.js'));
  files['hls.light.min.js'] = fs.readFileSync(path.join(hls, 'hls.light.min.js'));
  files['hls.LICENSE.txt'] = fs.readFileSync(path.join(hls, '..', 'LICENSE'));
  return zipSync(files);
}

function buildLocal(root = __dirname) {
  const env = path.join(root, '.env.local');
  const config = fs.existsSync(env) ? parseEnv(fs.readFileSync(env, 'utf8')) : {};
  return build(config, path.join(root, 'branding.local'));
}

if (require.main === module) {
  const local = process.argv.includes('--local');
  const widget = local ? buildLocal() : build();
  const output = path.join(__dirname, 'dist', local ? 'local' : '', 'HLSPlayer.wgt');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, widget);
  console.log(output);
}

module.exports = { build, buildLocal };
