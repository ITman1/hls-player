// Tizen 3.0 uses Chromium 47. Keep this script compatible with ES5.
(function () {
  'use strict';

  var text = window.playerText;
  var defaultUrl = validUrl(window.defaultStreamUrl) ? window.defaultStreamUrl : '';
  var storageKey = 'player.streamUrl';
  var url = readUrl();
  var settingsOpen = false;
  var address = document.getElementById('address');
  var hint = document.getElementById('hint');
  var save = document.getElementById('save');
  var reset = document.getElementById('reset');
  var cancel = document.getElementById('cancel');
  var api = window.webapis || {};
  var av = api.avplay;
  var video = document.getElementById('video');
  var useAV = !!av;
  var current = null;
  var retryTimer;
  var failures = 0;
  var lastError = '';
  var showInfo = false;
  var playing = false;

  function validUrl(value) {
    if (!value || !/^https?:\/\/[^/]/i.test(value) || /[\s\\]/.test(value)) return false;
    try {
      var parsed = new URL(value);
      return !!parsed.hostname && !parsed.username && !parsed.password &&
        /\.m3u8$/i.test(parsed.pathname);
    } catch (e) {
      return false;
    }
  }

  function readUrl() {
    try {
      var saved = localStorage.getItem(storageKey);
      if (validUrl(saved)) return saved;
    } catch (e) { /* Play the default even if storage is unavailable. */ }
    return defaultUrl;
  }

  function showHint(text, error) {
    hint.textContent = text;
    hint.className = error ? 'error' : '';
  }

  function openSettings() {
    settingsOpen = true;
    address.value = url;
    reset.style.display = defaultUrl ? 'inline-block' : 'none';
    document.getElementById('settings').style.backgroundColor = url ? '' : '#103c35';
    display('settings', true);
    address.focus();
  }

  function closeSettings() {
    settingsOpen = false;
    address.blur();
    display('settings', false);
  }

  address.onfocus = function () {
    showHint(text.enterUrl);
  };
  address.onblur = function () {
    if (!settingsOpen) return;
    showHint(text.actions);
    save.focus();
  };
  cancel.onclick = closeSettings;
  reset.onclick = function () {
    address.value = defaultUrl;
    showHint(text.resetHint);
    save.focus();
  };
  save.onclick = function () {
    var value = address.value.trim();
    if (!validUrl(value)) {
      showHint(text.invalidUrl, true);
      return;
    }
    try {
      if (value === defaultUrl) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, value);
    } catch (e) {
      showHint(text.saveFailed, true);
      return;
    }
    url = value;
    closeSettings();
    failures = 0;
    lastError = '';
    showInfo = false;
    start(useAV);
  };

  function settingsKey(e) {
    var key = e.keyCode;
    var active = document.activeElement;
    if (key === 65385 || key === 10009 || key === 27) {
      e.preventDefault();
      closeSettings();
      return;
    }
    // Let Samsung's IME handle text, selection, cursor movement and key repeats.
    if (active === address) {
      if (key === 65376 || key === 13) {
        e.preventDefault();
        address.blur();
      }
      return;
    }
    if (e.repeat || [13, 37, 38, 39, 40].indexOf(key) === -1) return;
    e.preventDefault();
    var buttons = defaultUrl ? [save, reset, cancel] : [save, cancel];
    var index = buttons.indexOf(active);
    if (key === 38) address.focus();
    else if (index < 0) save.focus();
    else if (key === 13) active.click();
    else if (key === 37 || key === 39) {
      var step = key === 37 ? -1 : 1;
      buttons[(index + step + buttons.length) % buttons.length].focus();
    }
  }

  function display(id, visible) {
    document.getElementById(id).style.display = visible ? 'block' : 'none';
  }

  function render(message) {
    playing = !message;
    display('loading', !playing);
    display('info', !playing || showInfo);
    document.getElementById('status').textContent = message || '';
    document.getElementById('mode').textContent =
      (useAV ? 'Samsung AVPlay' : 'hls.js') + (playing ? '  ·  ' + text.live : '') +
      (useAV ? '' : '  ·  ↓ ' + (video.muted ? text.unmute : text.mute));
    document.getElementById('detail').textContent = lastError;
  }

  function screenSaver(enabled) {
    var common = api.appcommon;
    if (!common) return;
    try {
      var states = common.AppCommonScreenSaverState;
      common.setScreenSaver(enabled ? states.SCREEN_SAVER_ON : states.SCREEN_SAVER_OFF);
    } catch (e) {
      console.warn(e);
    }
  }

  function stop() {
    clearTimeout(retryTimer);
    var old = current;
    current = null; // Ignore callbacks from a previous connection, including during close().
    if (!old) return;
    clearTimeout(old.timeout);
    if (playing) screenSaver(true);
    if (old.native) {
      try { av.stop(); } catch (e) { /* Not prepared yet. */ }
      try { av.close(); } catch (e) { /* Already closed. */ }
    } else {
      video.ontimeupdate = video.onended = video.onerror = null;
      if (old.hls) old.hls.destroy();
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
  }

  function alternative() {
    if (av && window.Hls && Hls.isSupported()) return !useAV;
    return !!av;
  }

  function start(nativePlayer) {
    stop();
    if (document.hidden) return;
    if (!url) {
      display('av', false);
      display('video', false);
      display('info', false);
      document.getElementById('status').textContent = text.noUrl;
      if (!settingsOpen) openSettings();
      return;
    }
    useAV = nativePlayer;
    var attempt = { native: useAV };
    current = attempt;
    display('av', useAV);
    display('video', !useAV);
    render(text.connecting);

    function fail(reason) {
      if (attempt !== current) return;
      lastError = text.lastError + ' (' + (useAV ? 'AVPlay' : 'hls.js') + '): ' +
        (reason && reason.name || reason || text.unknownError);
      stop();
      var delay = [2, 5, 12, 30][Math.min(failures++, 3)];
      render(text.retry.replace('{seconds}', delay));
      retryTimer = setTimeout(function () { start(alternative()); }, delay * 1000);
    }

    function timeout() {
      fail(playing ? text.stalled : text.startFailed);
    }

    function progress(time) {
      if (attempt !== current || !time || time === attempt.position) return;
      attempt.position = time;
      if (!playing) {
        attempt.started = Date.now();
        render();
        screenSaver(false);
      }
      if (Date.now() - attempt.started > 60000) failures = 0;
      clearTimeout(attempt.timeout);
      attempt.timeout = setTimeout(timeout, 25000);
    }

    function ended() { fail(text.ended); }
    attempt.timeout = setTimeout(timeout, 30000);
    try {
      if (useAV) {
        av.open(url);
        av.setDisplayRect(0, 0, 1920, 1080);
        av.setListener({
          oncurrentplaytime: progress,
          onstreamcompleted: ended,
          onerror: fail
        });
        av.prepareAsync(function () {
          if (attempt !== current) return;
          try { av.play(); } catch (e) { fail(e); }
        }, fail);
      } else {
        if (!window.Hls || !Hls.isSupported()) return fail(text.noMse);
        video.ontimeupdate = function () { progress(video.currentTime); };
        video.onended = ended;
        video.onerror = function () { fail(text.videoError + (video.error ? ' ' + video.error.code : '')); };
        var hls = attempt.hls = new Hls({
          enableWorker: false,
          lowLatencyMode: false,
          backBufferLength: 15,
          maxBufferLength: 24
        });
        hls.on(Hls.Events.ERROR, function (event, data) {
          if (data.fatal) fail(data.details);
        });
        hls.on(Hls.Events.MANIFEST_PARSED, function () {
          if (attempt !== current) return;
          var result = video.play();
          if (result && result.catch) result.catch(fail);
        });
        hls.loadSource(url);
        hls.attachMedia(video);
      }
    } catch (e) {
      fail(e);
    }
  }

  document.addEventListener('keydown', function (e) {
    if (settingsOpen) return settingsKey(e);
    if (e.repeat) return;
    if (!url && (e.keyCode === 38 || e.keyCode === 40)) return;
    switch (e.keyCode) {
      case 13:
        failures = 0;
        start(useAV);
        break;
      case 37:
        failures = 0;
        start(alternative());
        break;
      case 39:
        e.preventDefault();
        openSettings();
        break;
      case 38:
        showInfo = !showInfo;
        display('info', showInfo || !playing);
        break;
      case 40:
        if (!useAV && playing) {
          video.muted = !video.muted;
          render();
        }
        break;
      case 10009:
      case 27:
        e.preventDefault();
        stop();
        if (window.tizen) tizen.application.getCurrentApplication().exit();
        break;
    }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else start(useAV);
  });
  window.addEventListener('pagehide', stop);
  start(useAV);
}());
