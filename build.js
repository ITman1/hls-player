const fs = require('node:fs');
const path = require('node:path');
const { parseArgs, parseEnv } = require('node:util');
const { zipSync } = require('fflate');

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
  return Buffer.from(template.replace(/{{(\w+)}}/g, (_, key) => {
    if (typeof values[key] !== 'string') throw new Error(`Missing ${key} in ${name}`);
    return values[key].replace(/[&<>"']/g, ch => entities[ch]);
  }));
}

function build(config = {}, brandingDir) {
  const requested = config.APP_LANG?.trim().toLowerCase() || 'en';
  const lang = requested === 'cz' ? 'cs' : requested;
  if (!['en', 'cs', 'sk'].includes(lang)) throw new Error('Unsupported language. Use en, cs (or cz) or sk.');
  const messages = require(`./locales/${lang}.json`);
  const streamUrl = config.STREAM_URL || '';
  if (streamUrl) validateUrl(streamUrl);
  const appName = config.APP_NAME?.trim() || 'HLS Player';
  const hasAsset = name => brandingDir && fs.existsSync(path.join(brandingDir, name));
  const logos = ['logo.svg', 'logo.png'].filter(hasAsset);
  if (logos.length > 1) throw new Error('Choose either logo.svg or logo.png in branding.local.');
  const [logo] = logos;
  const tv = path.join(__dirname, 'tv');
  const files = {};
  files['config.xml'] = render('config.xml', { APP_NAME: appName });
  files['index.html'] = render('index.html', {
    ...messages.html,
    LANG: lang,
    APP_NAME: appName,
    LOGO_FILE: logo || 'logo.svg',
    LOGO_ALT: logo ? appName : '',
    CAPTION: logo ? '' : appName
  });
  for (const name of ['player.js', 'Apache-2.0.txt']) {
    files[name] = fs.readFileSync(path.join(tv, name));
  }
  for (const name of ['icon.png', logo || 'logo.svg']) {
    files[name] = fs.readFileSync(path.join(hasAsset(name) ? brandingDir : tv, name));
  }
  files['LICENSE.txt'] = fs.readFileSync(path.join(__dirname, 'LICENSE'));
  files['config.js'] = Buffer.from(
    'window.defaultStreamUrl = ' + JSON.stringify(streamUrl) + ';\n' +
    'window.playerText = ' + JSON.stringify(messages.player) + ';\n'
  );
  const hls = path.dirname(require.resolve('hls.js'));
  files['hls.light.min.js'] = fs.readFileSync(path.join(hls, 'hls.light.min.js'));
  files['hls.LICENSE.txt'] = fs.readFileSync(path.join(hls, '..', 'LICENSE'));
  return zipSync(files);
}

function buildLocal(root = __dirname, lang) {
  const env = path.join(root, '.env.local');
  const config = fs.existsSync(env) ? parseEnv(fs.readFileSync(env, 'utf8')) : {};
  if (lang !== undefined) config.APP_LANG = lang;
  return build(config, path.join(root, 'branding.local'));
}

if (require.main === module) {
  const { values: { local, lang } } = parseArgs({
    options: { local: { type: 'boolean' }, lang: { type: 'string' } }
  });
  const widget = local ? buildLocal(__dirname, lang) : build({ APP_LANG: lang });
  const output = path.join(__dirname, 'dist', local ? 'local' : '', 'HLSPlayer.wgt');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, widget);
  console.log(output);
}

module.exports = { build, buildLocal };
