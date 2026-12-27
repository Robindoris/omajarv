/* J.A.R.V.I.S. front-end — vanilla JS, no build step, no external dependencies. */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var clamp = function (n, lo, hi) { return Math.min(hi, Math.max(lo, n)); };

  var TOKEN_KEY = 'jarvis.token';
  var token = '';

  // Read the token once. Persist it so a reload without ?k= still works.
  try {
    var qToken = new URLSearchParams(window.location.search).get('k');
    if (qToken) {
      token = qToken;
      try { sessionStorage.setItem(TOKEN_KEY, qToken); } catch (e) { /* private mode */ }
    } else {
      token = sessionStorage.getItem(TOKEN_KEY) || '';
    }
  } catch (e) { token = ''; }

  function apiUrl(path) {
    if (!token) return path;
    return path + (path.indexOf('?') === -1 ? '?' : '&') + 'k=' + encodeURIComponent(token);
  }

  function apiFetch(path, options) {
    options = options || {};
    var headers = new Headers(options.headers || {});
    if (token) headers.set('X-Jarvis-Token', token);
    return fetch(path, Object.assign({}, options, {headers:headers, cache:'no-store', referrerPolicy:'no-referrer'}));
  }

  // CSS loads the host theme before first paint; this palette also drives canvas.
  function themeRgb(value, fallback) {
    var match = String(value || '').trim().match(/^#([a-f\d]{6}|[a-f\d]{3})$/i);
    if (!match) return fallback;
    var code = match[1];
    if (code.length === 3) code = code.split('').map(function (c) { return c + c; }).join('');
    return [0, 2, 4].map(function (i) { return parseInt(code.slice(i, i + 2), 16); });
  }
  function readVisualTheme() {
    var style = window.getComputedStyle(document.documentElement);
    var fallback = { bg: [4, 7, 10], text: [215, 247, 252], core: [111, 242, 255], mid: [43, 166, 196], dim: [14, 58, 71], bright: [215, 247, 252], amber: [255, 179, 71], red: [255, 93, 93] };
    var result = {};
    Object.keys(fallback).forEach(function (key) { result[key] = themeRgb(style.getPropertyValue('--' + key), fallback[key]); });
    return result;
  }
  var visualTheme = readVisualTheme();
  var themeRevision = '';
  var themeLoading = false;
  function mixColors(a, b, amount) {
    return a.map(function (v, i) { return Math.round(v * (1 - amount) + b[i] * amount); });
  }
  async function loadTheme() {
    if (themeLoading || document.visibilityState === 'hidden') return;
    themeLoading = true;
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 5000);
    try {
      var response = await apiFetch('/api/theme', { cache: 'no-store', signal: ctrl.signal });
      if (!response.ok) return;
      var theme = await response.json();
      if (!theme.css || theme.revision === themeRevision) return;
      var root = document.documentElement;
      Object.keys(theme.css).forEach(function (key) {
        if (/^--[a-z-]+$/.test(key)) root.style.setProperty(key, theme.css[key]);
      });
      root.style.colorScheme = theme.mode === 'light' ? 'light' : 'dark';
      root.dataset.theme = theme.name || 'Omarchy';
      var schemeMeta = document.querySelector('meta[name="color-scheme"]');
      if (schemeMeta) schemeMeta.content = root.style.colorScheme;
      var chromeMeta = document.querySelector('meta[name="theme-color"]');
      if (chromeMeta) chromeMeta.content = theme.palette.bg;
      visualTheme = readVisualTheme();
      themeRevision = theme.revision;
    } catch (e) { /* Keep the last valid theme when the bridge is unreachable. */ }
    finally { clearTimeout(timer); themeLoading = false; }
  }
  window.setInterval(loadTheme, 5000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') loadTheme(); });

  if (token) {
    var manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = apiUrl('/manifest.webmanifest');
    document.head.appendChild(manifest);
  }
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  }

  var reducedQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var prefersReduced = !!(reducedQuery && reducedQuery.matches);

  var el = {
    body: document.body,
    ptt: $('#ptt'),
    pttLabel: $('#pttLabel'),
    pttTimer: $('#pttTimer'),
    stopBtn: $('#stopBtn'),
    resetBtn: $('#resetBtn'),
    typeToggle: $('#typeToggle'),
    composer: $('#composer'),
    textInput: $('#textInput'),
    sendBtn: $('#sendBtn'),
    composerClose: $('#composerClose'),
    transcript: $('#transcript'),
    transcriptHint: $('#transcriptHint'),
    voiceTicker: $('#voiceTicker'),
    tickerRole: $('#tickerRole'),
    tickerText: $('#tickerText'),
    statusPill: $('#statusPill'),
    statusText: $('#statusText'),
    agentName: $('#agentName'),
    readoutMode: $('#readoutMode'),
    readoutMic: $('#readoutMic'),
    readoutSession: $('#readoutSession'),
    bootOverlay: $('#bootOverlay'),
    bootText: $('#bootText'),
    pttHint: $('#pttHint')
  };

  var S = {
    BOOT: 'boot',
    IDLE: 'idle',
    LISTENING: 'listening',
    TRANSCRIBING: 'transcribing',
    THINKING: 'thinking',
    SPEAKING: 'speaking',
    ERROR: 'error'
  };

  var state = S.BOOT;
  var online = null;            // null = unknown, true/false after status
  var agentName = 'CODEX';
  var limits = { maxRecordingSec: 120, maxTextChars: 4000 };
  var generation = 0;           // bumped to invalidate async work
  var statusTimer = 0;
  var errorTimer = 0;
  var bootDone = false;
  var taskStatus = 'idle';
  var pillOverride = '';
  var pillOverrideTimer = 0;

  /* ------------------------------------------------------------------ */
  /* State, HUD and readouts                                             */
  /* ------------------------------------------------------------------ */

  var MODE_LABEL = {
    boot: 'STARTUP',
    idle: 'STANDBY',
    listening: 'CAPTURE',
    transcribing: 'DECODE',
    thinking: 'REASON',
    speaking: 'OUTPUT',
    error: 'FAULT'
  };

  var HINT_LABEL = {
    boot: 'INITIALIZING',
    idle: 'STANDBY',
    listening: 'MIC LIVE',
    transcribing: 'DECODING',
    thinking: 'AGENT WORKING',
    speaking: 'AUDIO OUT',
    error: 'FAULT'
  };

  function pillLabel() {
    if (pillOverride) return pillOverride;
    if (online === false) return 'OFFLINE';
    if (online === null && (state === S.BOOT || state === S.IDLE)) return 'LINKING';
    if (state === S.IDLE || state === S.THINKING || state === S.SPEAKING) {
      var taskLabels = {running:'RUNNING', waiting_for_approval:'WAITING FOR APPROVAL', completed:'COMPLETED', cancelled:'CANCELLED', failed:'FAILED'};
      if (taskLabels[taskStatus]) return taskLabels[taskStatus];
    }
    switch (state) {
      case S.BOOT: return 'BOOT';
      case S.LISTENING: return 'LISTENING';
      case S.TRANSCRIBING: return 'TRANSCRIBING';
      case S.THINKING: return 'THINKING';
      case S.SPEAKING: return 'SPEAKING';
      case S.ERROR: return 'ERROR';
      default: return 'ONLINE';
    }
  }

  function renderPill() {
    if (!el.statusPill) return;
    var visual = (online === false) ? 'offline' : state;
    el.statusPill.dataset.state = visual;
    el.statusText.textContent = pillLabel();
  }

  function pttLabelForState() {
    if (state === S.LISTENING) return latched ? 'TAP TO SEND' : 'RELEASE TO SEND';
    if (state === S.TRANSCRIBING) return 'TRANSCRIBING';
    if (state === S.THINKING) return 'THINKING';
    if (state === S.SPEAKING) return 'INTERRUPT';
    if (state === S.BOOT) return 'INITIALIZING';
    return 'HOLD TO TALK';
  }

  function renderPTT() {
    var recording = state === S.LISTENING;
    if (el.ptt) {
      el.ptt.classList.toggle('is-recording', recording);
      el.ptt.setAttribute('aria-pressed', recording ? 'true' : 'false');
      el.ptt.setAttribute('aria-label', recording
        ? 'Recording. Release or tap to send.'
        : 'Push to talk. Press and hold to record.');
    }
    if (el.pttLabel) el.pttLabel.textContent = pttLabelForState();
    if (el.pttTimer) el.pttTimer.style.visibility = recording ? 'visible' : 'hidden';
  }

  var voiceInputReady = true;
  var remoteBusy = false;
  var historySignature = "";
  var profile = {assistantName:'JARVIS', userName:''};
  var editingRevision;
  // Separate from chat/SSE/speech. Only encrypted bytes go to the approval API.
  var sudoRequest = null;
  var sudoPolling = false;
  var sudoSubmitting = false;
  function sudoUnavailable(message) {
    if (!sudoRequest) return;
    $('#sudoPassword').value = '';
    $('#sudoPassword').disabled = true;
    $('#sudoSubmit').disabled = true;
    $('#sudoError').textContent = message;
  }
  function clearSudoDialog() {
    $('#sudoPassword').value = '';
    $('#sudoDialog').close();
    sudoRequest = null;
  }
  async function pollSudo() {
    if (sudoPolling || sudoSubmitting || document.visibilityState === 'hidden') return;
    sudoPolling = true;
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 6000);
    try {
      var res = await apiFetch('/api/sudo/pending', {cache:'no-store', signal:ctrl.signal});
      if (!res.ok) throw new Error('Unable to check authorization');
      var data = await res.json();
      var pending = (data.requests || []).filter(function (request) { return request.expiresAt > Date.now(); });
      if (sudoRequest) {
        var stillWaiting = pending.some(function (request) { return request.id === sudoRequest.id; });
        if (!stillWaiting) {
          sudoUnavailable(Date.now() >= sudoRequest.expiresAt
            ? 'This authorization request expired. Cancel and ask JARVIS to retry.'
            : 'The command is no longer waiting for authorization. Cancel and ask JARVIS to retry.');
        } else {
          $('#sudoPassword').disabled = false;
          $('#sudoSubmit').disabled = false;
          $('#sudoError').textContent = '';
        }
      }
      if (!sudoRequest && pending.length && !document.querySelector('dialog[open]')) {
        sudoRequest = pending[0];
        $('#sudoCommand').textContent = sudoRequest.command;
        $('#sudoDirectory').textContent = 'Working directory: ' + sudoRequest.cwd;
        $('#sudoPasswordLabel').textContent = sudoRequest.prompt || 'Computer password';
        $('#sudoError').textContent = '';
        $('#sudoPassword').value = '';
        $('#sudoPassword').disabled = false;
        $('#sudoSubmit').disabled = false;
        $('#sudoDialog').showModal();
        $('#sudoPassword').focus();
      }
    } catch (_) { sudoUnavailable('Connection interrupted. Reconnecting; this request has not been cancelled.'); }
    finally { clearTimeout(timer); sudoPolling = false; }
  }
  async function cancelSudo() {
    var request = sudoRequest;
    clearSudoDialog();
    if (request) {
      try { await apiFetch('/api/sudo/reply', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:request.id,cancel:true})}); }
      catch (_) { /* The request also expires server-side. */ }
    }
  }
  $('#sudoCancel').addEventListener('click', cancelSudo);
  $('#sudoDialog').addEventListener('cancel', function (event) { event.preventDefault(); cancelSudo(); });
  $('#sudoForm').addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!sudoRequest || sudoSubmitting || $('#sudoSubmit').disabled) return;
    var request = sudoRequest;
    var bytes = new TextEncoder().encode($('#sudoPassword').value);
    $('#sudoPassword').value = '';
    sudoSubmitting = true;
    $('#sudoSubmit').disabled = true;
    $('#sudoCancel').disabled = true;
    $('#sudoError').textContent = '';
    try {
      if (!window.isSecureContext || !window.crypto || !crypto.subtle) throw new Error('Open JARVIS over HTTPS to authorize sudo.');
      if (!bytes.length || bytes.length > 256 || bytes.some(function (byte) { return byte === 0 || byte === 10 || byte === 13; })) throw new Error('Enter a password of at most 256 UTF-8 bytes, without line breaks.');
      var pem = request.publicKey.replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
      var keyBytes = Uint8Array.from(atob(pem), function (char) { return char.charCodeAt(0); });
      var key = await crypto.subtle.importKey('spki', keyBytes, {name:'RSA-OAEP',hash:'SHA-256'}, false, ['encrypt']);
      var encrypted = new Uint8Array(await crypto.subtle.encrypt({name:'RSA-OAEP'}, key, bytes));
      bytes.fill(0);
      var ciphertext = btoa(String.fromCharCode.apply(null, encrypted));
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 10000);
      var res;
      try {
        res = await apiFetch('/api/sudo/reply', {method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
          body:JSON.stringify({id:request.id,ciphertext:ciphertext})});
      } finally { clearTimeout(timer); }
      if (!res.ok) throw new Error('Authorization expired or was rejected. Wait for a new request.');
      clearSudoDialog();
    } catch (error) { $('#sudoError').textContent = error.name === 'AbortError' ? 'Connection timed out. Check the pending request before retrying.' : error.message; }
    finally {
      bytes.fill(0);
      sudoSubmitting = false;
      $('#sudoSubmit').disabled = false;
      $('#sudoCancel').disabled = false;
    }
  });
  window.setInterval(pollSudo, 1500);
  window.addEventListener('pagehide', function () { $('#sudoPassword').value = ''; });
  document.addEventListener('visibilitychange', function () {
    $('#sudoPassword').value = '';
    if (document.visibilityState !== 'hidden') pollSudo();
  });
  function applyProfile(value) {
    if (!value) return;
    profile = value;
    document.querySelector('.wordmark').textContent = profile.assistantName === 'JARVIS' ? 'Omajarv' : profile.assistantName;
    document.title = profile.assistantName === 'JARVIS' ? 'Omajarv' : profile.assistantName + ' · Omajarv';
    $('#textInput').placeholder = 'Message ' + profile.assistantName + '…';
  }
  var agentDialog = $('#agentDialog');
  var agentOptions = $('#agentOptions');
  var agentSave = $('#agentSave');
  var agentNote = $('#agentNote');
  var savingAgent = false;
  $('#agentCancel').onclick = function () { agentDialog.close(); };
  agentDialog.oncancel = function (event) { if (savingAgent) event.preventDefault(); };
  $('#agentTrigger').onclick = async function () {
    agentOptions.replaceChildren();
    agentSave.disabled = true;
    agentNote.textContent = 'Checking installed agents…';
    agentDialog.showModal();
    try {
      var res = await apiFetch('/api/status', {signal: AbortSignal.timeout(8000)});
      if (!res.ok) throw new Error();
      var data = await res.json();
      var agent = data.agent;
      var current = agent.pinned ? '' : agent.defaultId;
      agentNote.textContent = data.chatBusy ? 'Wait for the reply to finish, then reopen this menu.' :
        agent.pinned ? 'Saving also removes the Omajarv override.' : '';
      agent.choices.forEach(function (item) {
        var row = document.createElement('label');
        var radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'mainAgent';
        radio.value = item.id;
        radio.checked = item.id === current;
        radio.disabled = data.chatBusy;
        radio.onchange = function () { agentSave.disabled = radio.value === current; };
        row.append(radio, item.label);
        if (item.id === agent.id) {
          var badge = document.createElement('small');
          badge.textContent = 'Active';
          row.append(badge);
        }
        agentOptions.append(row);
      });
      if (!agent.choices.length) agentNote.textContent = 'No supported agents found.';
    } catch { agentNote.textContent = 'Could not load agents. Reopen to retry.'; }
  };
  agentSave.onclick = async function () {
    var id = agentOptions.querySelector(':checked').value;
    savingAgent = agentSave.disabled = $('#agentCancel').disabled = true;
    agentOptions.inert = true;
    agentNote.textContent = 'Saving…';
    try {
      var res = await apiFetch('/api/agent/default', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:id})
      });
      var result = await res.json();
      if (!res.ok) { agentNote.textContent = result.error || 'Could not save.'; return; }
      setAgent(result.agent.label);
      agentDialog.close();
      flashStatus('DEFAULT SAVED', 1800);
      loadStatus();
    } catch { agentNote.textContent = 'Connection lost. Reopen to check the default.'; }
    finally {
      savingAgent = agentSave.disabled = $('#agentCancel').disabled = false;
      agentOptions.inert = false;
    }
  };

  $('#personalityBtn').addEventListener('click', async function () {
    $('#personalityError').textContent = '';
    try {
      var res = await apiFetch('/api/personality', {cache:'no-store'});
      if (!res.ok) throw new Error(parseErrorText(await res.text(), res.status));
      var data = await res.json();
      applyProfile(data);
      editingRevision = data.revision;
      $('#assistantNameInput').value = data.assistantName;
      $('#personalityInput').value = data.personality;
      $('#userNameInput').value = data.userName;
      $('#personalityDialog').showModal();
    } catch (error) { addSystem(error.message); }
  });
  $('#personalityCancel').addEventListener('click', function () { $('#personalityDialog').close(); });
  $('#personalityCopy').addEventListener('click', async function () {
    var text = $('#personalityInput').value || '';
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        var ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
      }
      $('#personalityError').textContent = 'Copied to clipboard.';
    } catch (e) { $('#personalityError').textContent = 'Copy failed.'; }
  });
  $('#personalityForm').addEventListener('submit', async function (event) {
    event.preventDefault();
    $('#personalitySave').disabled = true;
    $('#personalityError').textContent = '';
    try {
      var res = await apiFetch('/api/personality', {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({assistantName:$('#assistantNameInput').value, personality:$('#personalityInput').value,
          userName:$('#userNameInput').value, revision:editingRevision})});
      if (!res.ok) throw new Error(parseErrorText(await res.text(), res.status));
      applyProfile(await res.json());
      $('#personalityDialog').close();
      historySignature = '';
      loadHistory();
    } catch (error) { $('#personalityError').textContent = error.message; }
    finally { $('#personalitySave').disabled = false; }
  });
  var pendingAttachments = [];
  var attachmentUploading = false;
  function showAttachments() {
    var list = $('#attachmentList');
    list.textContent = '';
    pendingAttachments.forEach(function (file) {
      var row = document.createElement('div'); row.className = 'attachment-row';
      var label = document.createElement('span'); label.textContent = file.name + ' (' + Math.ceil(file.size / 1024) + ' KB)';
      var remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove';
      remove.disabled = attachmentUploading || state !== S.IDLE;
      remove.addEventListener('click', async function () {
        remove.disabled = true;
        try {
          var res = await apiFetch('/api/attachments/remove', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id:file.id})});
          if (!res.ok) throw new Error(parseErrorText(await res.text(),res.status));
          pendingAttachments = pendingAttachments.filter(function (f) { return f.id !== file.id; });
        } catch (e) { flashStatus(e.message || 'REMOVE FAILED', 3000); }
        showAttachments();
      });
      row.appendChild(label); row.appendChild(remove); list.appendChild(row);
    });
  }
  async function uploadFiles(files) {
    if (attachmentUploading || state !== S.IDLE || remoteBusy || online === false) return;
    files = Array.from(files);
    if (files.length + pendingAttachments.length > 4) { flashStatus('ATTACH AT MOST FOUR FILES',3000); return; }
    if (files.some(function (file) { return !file.size || file.size > 10*1024*1024; })) { flashStatus('FILES MUST BE 1 BYTE TO 10 MB',3000); return; }
    attachmentUploading = true; renderControls(); showAttachments();
    try {
      for (var file of files) {
        var res = await apiFetch('/api/attachments?name=' + encodeURIComponent(file.name || 'clipboard.png'), {method:'POST', headers:{'Content-Type':'application/octet-stream'}, body:file});
        if (!res.ok) throw new Error(parseErrorText(await res.text(),res.status));
        pendingAttachments.push(await res.json()); showAttachments();
      }
    } catch (e) { flashStatus(e.message || 'UPLOAD FAILED',4000); }
    finally { attachmentUploading = false; showAttachments(); renderControls(); }
  }
  $('#attachBtn').addEventListener('click', function () { $('#fileInput').click(); });
  $('#fileInput').addEventListener('change', function () { uploadFiles(this.files); this.value = ''; });
  $('#pasteImageBtn').addEventListener('click', async function () {
    try {
      var items = await navigator.clipboard.read();
      var files = [];
      for (var item of items) {
        var type = item.types.find(function (t) { return ['image/png','image/jpeg','image/webp'].includes(t); });
        if (type) files.push(new File([await item.getType(type)], 'clipboard.' + type.split('/')[1], {type:type}));
      }
      if (!files.length) throw new Error('Copy a PNG, JPEG or WebP image first.');
      await uploadFiles(files);
    } catch (e) { flashStatus('Clipboard unavailable. Paste into the message or use Attach files.',4000); }
  });
  el.textInput.addEventListener('paste', function (event) {
    var files = Array.from((event.clipboardData && event.clipboardData.files) || []).filter(function (f) { return f.type.startsWith('image/'); });
    if (files.length) { event.preventDefault(); uploadFiles(files); }
  });
  var historyLoading = false;

  function renderControls() {
    var busy = state === S.LISTENING || state === S.TRANSCRIBING ||
      state === S.THINKING || state === S.SPEAKING || state === S.ERROR;
    if (el.stopBtn) {
      el.stopBtn.disabled = state === S.BOOT || (!busy && !isPlaying && !remoteBusy);
      el.stopBtn.classList.toggle('is-active', state === S.SPEAKING || state === S.THINKING);
    }
    if (el.ptt) el.ptt.disabled = attachmentUploading || state === S.BOOT || remoteBusy || !voiceInputReady;
    if ($('#attachBtn')) $('#attachBtn').disabled = attachmentUploading || state !== S.IDLE || remoteBusy || online === false || pendingAttachments.length >= 4;
    if ($('#pasteImageBtn')) $('#pasteImageBtn').disabled = $('#attachBtn').disabled;
    if (el.typeToggle) el.typeToggle.disabled = state === S.BOOT;
    if (el.sendBtn) el.sendBtn.disabled = attachmentUploading || state !== S.IDLE || remoteBusy || online === false;
    if (el.resetBtn) el.resetBtn.disabled = attachmentUploading || state === S.BOOT || remoteBusy;
  }

  function setState(next) {
    if (next !== state && pillOverride) {
      pillOverride = '';
      clearTimeout(pillOverrideTimer);
    }
    state = next;
    if (el.body) el.body.dataset.state = next;
    if (el.readoutMode) el.readoutMode.textContent = MODE_LABEL[next] || next;
    if (el.transcriptHint) el.transcriptHint.textContent = HINT_LABEL[next] || '';
    renderPill();
    renderPTT();
    renderControls();
  }

  function flashStatus(text, ms) {
    pillOverride = text;
    renderPill();
    clearTimeout(pillOverrideTimer);
    pillOverrideTimer = setTimeout(function () {
      pillOverride = '';
      renderPill();
    }, ms || 1300);
  }

  function setAgent(name) {
    if (!name) return;
    agentName = String(name).toUpperCase().slice(0, 18);
    if (el.agentName) {
      el.agentName.textContent = agentName;
      $('#agentTrigger').setAttribute('aria-label', 'Change agent, currently ' + agentName);
    }
  }

  function setSession(value) {
    if (!el.readoutSession) return;
    el.readoutSession.textContent = value || '--';
  }

  /* ------------------------------------------------------------------ */
  /* Transcript                                                          */
  /* ------------------------------------------------------------------ */

  var MAX_TRANSCRIPT_LINES = 40;

  function nearBottom() {
    var t = el.transcript;
    if (!t) return true;
    return (t.scrollHeight - t.scrollTop - t.clientHeight) < 36;
  }

  function scrollTranscript(always) {
    var t = el.transcript;
    if (!t) return;
    if (always || nearBottom()) {
      t.scrollTop = t.scrollHeight;
    }
  }

  function trimTranscript() {
    var t = el.transcript;
    if (!t) return;
    while (t.children.length > MAX_TRANSCRIPT_LINES) t.removeChild(t.firstElementChild);
  }

  // Voice view has no transcript window: mirror the latest line into a one-line ticker.
  function mirrorTicker(line) {
    if (!el.voiceTicker || !el.tickerRole || !el.tickerText || !line) return;
    var roleEl = line.querySelector('.line-role');
    var textEl = line.querySelector('.line-text');
    if (!roleEl || !textEl) return;
    el.tickerRole.textContent = roleEl.textContent;
    el.tickerText.textContent = textEl.textContent;
    // Keep the newest text visible; the box clips to a few wrapped lines.
    el.tickerText.scrollTop = el.tickerText.scrollHeight;
    el.voiceTicker.classList.toggle('is-user', line.classList.contains('user'));
    el.voiceTicker.classList.toggle('is-assistant', line.classList.contains('assistant'));
    el.voiceTicker.classList.toggle('is-system', line.classList.contains('system'));
    el.voiceTicker.classList.toggle('is-error', line.classList.contains('error'));
    el.voiceTicker.classList.toggle('is-streaming', line.classList.contains('streaming'));
  }

  // kind: 'user' | 'assistant' | 'system' | 'error'
  function addLine(kind, text, options) {
    options = options || {};
    var follow = nearBottom();
    var line = document.createElement('div');
    line.className = 'line ' + kind + (options.streaming ? ' streaming' : '');

    var role = document.createElement('span');
    role.className = 'line-role';
    role.textContent = kind === 'user' ? (profile.userName || 'YOU') : kind === 'assistant' ? profile.assistantName : kind === 'error' ? 'ERR' : 'SYS';

    var bodyEl = document.createElement('span');
    bodyEl.className = 'line-body';

    var textEl = document.createElement('span');
    textEl.className = 'line-text';
    textEl.textContent = text || '';

    var caret = document.createElement('span');
    caret.className = 'caret';
    caret.setAttribute('aria-hidden', 'true');

    bodyEl.appendChild(textEl);
    if (kind === 'assistant') bodyEl.appendChild(caret);
    line.appendChild(role);
    line.appendChild(bodyEl);
    el.transcript.appendChild(line);

    trimTranscript();
    if (follow) scrollTranscript(true);
    mirrorTicker(line);

    return {
      root: line,
      text: textEl,
      caret: caret,
      setText: function (value) {
        var stick = nearBottom();
        textEl.textContent = value;
        if (stick) scrollTranscript(true);
        mirrorTicker(line);
      },
      finish: function () {
        line.classList.remove('streaming');
        mirrorTicker(line);
      }
    };
  }

  function addSystem(text, kind) {
    return addLine(kind === 'error' ? 'error' : 'system', text);
  }

  /* ------------------------------------------------------------------ */
  /* Boot sequence                                                       */
  /* ------------------------------------------------------------------ */

  var bootLines = [
    'VOICE LINK ......... ONLINE',
    'AUDIO SUBSYSTEM .... READY',
    'AGENT LINK ......... CODEX'
  ];

  function bootAgentLine(ok, name) {
    bootLines[2] = 'AGENT LINK ......... ' + (ok ? String(name || 'CODEX').toUpperCase() : 'OFFLINE');
    if (!bootDone && el.bootText) renderBootText();
  }

  var bootTyped = ['', '', ''];
  var bootTypeTimer = 0;

  function renderBootText() {
    if (!el.bootText) return;
    var joined = bootTyped.join('\n');
    if (joined && bootTyped[2].length >= bootLines[2].length) joined += '\n';
    el.bootText.textContent = joined;
  }

  function typeBoot() {
    var line = 0;
    var col = 0;
    bootTyped = ['', '', ''];
    if (prefersReduced) {
      bootTyped = bootLines.slice();
      renderBootText();
      return;
    }
    bootTypeTimer = window.setInterval(function () {
      if (bootDone) { clearInterval(bootTypeTimer); return; }
      if (line >= bootLines.length) { clearInterval(bootTypeTimer); return; }
      var target = bootLines[line];
      bootTyped[line] = target.slice(0, col + 1);
      col += 1;
      renderBootText();
      if (col >= target.length) {
        line += 1;
        col = 0;
      }
    }, 12);
  }

  function finishBoot() {
    if (bootDone) return;
    bootDone = true;
    clearInterval(bootTypeTimer);
    clearTimeout(bootTimer);
    if (el.bootOverlay) {
      el.bootOverlay.classList.add('is-done');
      window.setTimeout(function () {
        if (el.bootOverlay) el.bootOverlay.hidden = true;
      }, 500);
    }
    if (state === S.BOOT) setState(S.IDLE);
  }

  var bootTimer = window.setTimeout(finishBoot, 1200);

  /* ------------------------------------------------------------------ */
  /* Server status                                                       */
  /* ------------------------------------------------------------------ */

  function parseErrorText(text, statusCode) {
    if (!text) return 'HTTP ' + statusCode;
    try {
      var parsed = JSON.parse(text);
      return parsed.error || parsed.message || ('HTTP ' + statusCode);
    } catch (e) {
      return String(text).replace(/\s+/g, ' ').trim().slice(0, 160) || ('HTTP ' + statusCode);
    }
  }

  async function loadHistory() {
    if (historyLoading || (state !== S.IDLE && state !== S.BOOT)) return;
    historyLoading = true;
    var runId = generation;
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 6000);
    try {
      var res = await apiFetch('/api/history', { cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) return;
      var data = await res.json();
      if (runId !== generation || (state !== S.IDLE && state !== S.BOOT)) return;
      remoteBusy = data.busy === true;
      applyProfile(data.profile);
      renderControls();
      if (remoteBusy) return;
      var signature = JSON.stringify([data.agent, data.messages, data.profile]);
      if (signature === historySignature) return;
      historySignature = signature;
      el.transcript.innerHTML = '';
      (data.messages || []).slice(-MAX_TRANSCRIPT_LINES).forEach(function (message) {
        addLine(message.role, message.text);
      });
      if (!(data.messages || []).length) addSystem('HOLD THE MIC TO SPEAK');
      scrollTranscript(true);
    } catch (e) { /* status polling reports connection failures */ }
    finally { clearTimeout(timer); historyLoading = false; }
  }

  async function loadStatus() {
    clearTimeout(statusTimer);
    var ctrl = new AbortController();
    var timeoutId = setTimeout(function () { ctrl.abort(); }, 6000);

    try {
      var res = await apiFetch('/api/status', { cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var data = await res.json();
      if (!data || typeof data !== 'object') throw new Error('BAD STATUS');

      taskStatus = data.taskStatus || 'idle';
      online = true;
      var label = (data.agent && (data.agent.label || data.agent.id)) || 'CODEX';
      setAgent(label);

      bootAgentLine(true, agentName);
      if (data.limits && typeof data.limits === 'object') {
        if (Number(data.limits.maxRecordingSec) > 0) limits.maxRecordingSec = Number(data.limits.maxRecordingSec);
        if (Number(data.limits.maxTextChars) > 0) limits.maxTextChars = Number(data.limits.maxTextChars);
        if (el.textInput) el.textInput.maxLength = limits.maxTextChars;
      }
      if (data.session) {
        setSession(typeof data.session.turns === 'number'
          ? String(data.session.turns).padStart(2, '0') + ' TURNS'
          : (data.session.id ? String(data.session.id).slice(-4).toUpperCase() : '--'));
      }

      loadHistory();
      voiceInputReady = !!(data.stt && data.stt.ready);
      renderControls();
      var readiness = [];
      readiness.push(data.agent && data.agent.access ? data.agent.access : 'Agent defaults');
      readiness.push('STT ' + (data.stt && data.stt.ready ? 'READY' : 'OFF'));
      readiness.push('TTS ' + (data.tts && data.tts.ready ? 'READY' : 'OFF'));
      if (el.statusPill) {
        el.statusPill.title = agentName + ' · ' + readiness.join(' · ');
      }
      if (el.pttHint) el.pttHint.textContent = voiceInputReady ? 'Tap to record · hold to talk' : 'VOICE SETUP NEEDED · USE TEXT';

      renderPill();
      statusTimer = setTimeout(loadStatus, 3000);
    } catch (err) {
      online = false;
      bootAgentLine(false);
      if (el.statusPill) el.statusPill.title = 'Server unreachable — retrying';
      renderPill();
      if (el.pttHint) el.pttHint.textContent = 'SERVER OFFLINE';
      statusTimer = setTimeout(loadStatus, 5000);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Audio graph                                                         */
  /* ------------------------------------------------------------------ */

  var AC = null;                  // shared AudioContext
  var audioEl = null;             // single <audio> reused for TTS sentences
  var mediaSource = null;         // MediaElementAudioSourceNode
  var ttsAnalyser = null;         // analyser for spoken output
  var micSource = null;           // MediaStreamAudioSourceNode while recording
  var micAnalyser = null;
  var micSink = null;
  var micData = null;
  var ttsData = null;
  var levelValue = 0;
  var lastAmpUi = 0;
  var lastMicUi = 0;
  var audible = false;            // true while TTS audio is playing
  var audioPrimed = false;

  function ensureAudio() {
    if (!AC) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      try { AC = new Ctx(); } catch (e) { AC = null; return null; }
    }
    if (AC.state === 'suspended') {
      try { AC.resume().catch(function () {}); } catch (e) { /* ignore */ }
    }

    if (!audioEl) {
      audioEl = new Audio();
      audioEl.preload = 'auto';
      audioEl.setAttribute('playsinline', '');
      audioEl.setAttribute('webkit-playsinline', '');
      audioEl.addEventListener('ended', onAudioEnded);
      audioEl.addEventListener('error', onAudioError);
    }

    // One MediaElementSource per element, created once. Connected through an
    // analyser so the voice avatar can follow playback energy.
    if (AC && audioEl && !mediaSource) {
      try {
        var Source = AC.createMediaElementSource(audioEl);
        var analyser = AC.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.78;
        Source.connect(analyser);
        analyser.connect(AC.destination);
        mediaSource = Source;
        ttsAnalyser = analyser;
        ttsData = new Uint8Array(analyser.fftSize);
      } catch (e) {
        mediaSource = null;
        ttsAnalyser = null;
      }
    }

    // Prime the graph with a silent buffer so mobile browsers unlock output.
    try {
      var buffer = AC.createBuffer(1, 1, AC.sampleRate || 22050);
      var src = AC.createBufferSource();
      src.buffer = buffer;
      src.connect(AC.destination);
      src.start(0);
    } catch (e) { /* ignore */ }

    primeAudioElement();
    return AC;
  }

  // One silent playback inside the first user gesture unlocks later async
  // TTS playback on mobile Safari/Chrome without needing another tap.
  function primeAudioElement() {
    if (audioPrimed || !audioEl || !AC) return;
    audioPrimed = true;
    var url = '';
    try {
      var silent = encodeWav(new Float32Array(800), 8000);
      url = URL.createObjectURL(silent);
      audioEl.src = url;
      var attempt = audioEl.play();
      if (attempt && typeof attempt.then === 'function') {
        attempt.then(function () {
          if (!isPlaying && speechQueue.length === 0) {
            try {
              audioEl.pause();
              audioEl.removeAttribute('src');
              audioEl.load();
            } catch (e) { /* ignore */ }
          }
          try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
        }).catch(function () {
          audioPrimed = false;
          try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
        });
      }
    } catch (e) {
      audioPrimed = false;
      if (url) { try { URL.revokeObjectURL(url); } catch (e2) { /* ignore */ } }
    }
  }

  function attachMic(stream) {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      micSource = ctx.createMediaStreamSource(stream);
      micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 1024;
      micAnalyser.smoothingTimeConstant = 0.72;
      micData = new Uint8Array(micAnalyser.fftSize);
      micSink = ctx.createGain();
      micSink.gain.value = 0; // analyser needs a path to the destination; keep it silent
      micSource.connect(micAnalyser);
      micAnalyser.connect(micSink);
      micSink.connect(ctx.destination);
    } catch (e) {
      micAnalyser = null;
    }
  }

  function detachMic() {
    try { if (micSource) micSource.disconnect(); } catch (e) { /* ignore */ }
    try { if (micAnalyser) micAnalyser.disconnect(); } catch (e) { /* ignore */ }
    try { if (micSink) micSink.disconnect(); } catch (e) { /* ignore */ }
    micSource = null;
    micAnalyser = null;
    micSink = null;
    micData = null;
  }

  function rmsOf(analyser, data) {
    if (!analyser || !data) return 0;
    try {
      analyser.getByteTimeDomainData(data);
      var sum = 0;
      for (var i = 0; i < data.length; i += 2) {
        var v = (data[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / (data.length / 2));
    } catch (e) { return 0; }
  }

  // Called by the voice avatar each frame; also mirrors mic amplitude into the UI.
  function readLevel(now) {
    var target = 0;
    var raw = 0;
    if (state === S.LISTENING && micAnalyser) {
      raw = rmsOf(micAnalyser, micData);
      target = clamp(raw * 5.5, 0, 1);
    } else if (audible && ttsAnalyser) {
      raw = rmsOf(ttsAnalyser, ttsData);
      target = clamp(raw * 4.5, 0, 1);
    } else if (audible) {
      // Fake envelope when AnalyserNode could not be attached to the media element.
      target = 0.18 + 0.16 * Math.abs(Math.sin(now * 0.009)) + 0.09 * Math.abs(Math.sin(now * 0.021));
    }

    var attack = target > levelValue ? 0.42 : 0.1;
    levelValue += (target - levelValue) * attack;

    if (now - lastAmpUi > 40) {
      lastAmpUi = now;
      if (el.ptt) el.ptt.style.setProperty('--amp', levelValue.toFixed(3));
    }
    if (now - lastMicUi > 120) {
      lastMicUi = now;
      if (el.readoutMic) {
        if (state === S.LISTENING && micAnalyser) {
          var db = Math.round(20 * Math.log10(Math.max(0.0004, raw)));
          el.readoutMic.textContent = (db > -10 ? '-10' : String(Math.max(-72, db))) + ' dB';
        } else if (audible) {
          el.readoutMic.textContent = 'OUT';
        } else {
          el.readoutMic.textContent = '-- dB';
        }
      }
    }
    return levelValue;
  }

  /* ------------------------------------------------------------------ */
  /* Recording                                                           */
  /* ------------------------------------------------------------------ */

  var MIN_RECORD_MS = 350;
  var QUICK_TAP_MS = 240;
  var MIME_CANDIDATES = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus'
  ];

  var recording = false;
  var starting = false;
  var stopRequested = false;
  var pendingLatch = false;
  var latched = false;
  var rec = null;
  var timerInterval = 0;

  function pickMime() {
    if (!window.MediaRecorder) return null;
    for (var i = 0; i < MIME_CANDIDATES.length; i++) {
      try {
        if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(MIME_CANDIDATES[i])) {
          return MIME_CANDIDATES[i];
        }
      } catch (e) { /* keep looking */ }
    }
    return ''; // let the browser choose its default container
  }

  function micErrorMessage(err) {
    var name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return 'MIC PERMISSION DENIED';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'NO MICROPHONE FOUND';
    if (name === 'NotReadableError' || name === 'TrackStartError') return 'MIC BUSY';
    if (name === 'OverconstrainedError') return 'MIC UNSUPPORTED';
    return 'MIC ERROR' + (err && err.message ? ': ' + err.message : '');
  }

  function stopTracks(stream) {
    if (!stream) return;
    try {
      stream.getTracks().forEach(function (track) { track.stop(); });
    } catch (e) { /* ignore */ }
  }

  function startTimer() {
    clearInterval(timerInterval);
    var started = performance.now();
    timerInterval = setInterval(function () {
      if (!recording) return;
      var total = Math.max(0, Math.floor((performance.now() - started) / 1000));
      var mm = String(Math.floor(total / 60)).padStart(2, '0');
      var ss = String(total % 60).padStart(2, '0');
      if (el.pttTimer) el.pttTimer.textContent = mm + ':' + ss;
      if (limits.maxRecordingSec && total >= limits.maxRecordingSec) stopRecording();
    }, 200);
  }

  function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = 0;
  }

  async function beginPTT(source) {
    ensureAudio();

    if (state === S.LISTENING) {
      if (latched) stopRecording();
      return;
    }
    if (starting || recording || state === S.BOOT) return;

    cancelRun({ keepState: true });
    starting = true;
    stopRequested = false;
    pendingLatch = false;
    latched = false;
    clearTimeout(errorTimer);

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      starting = false;
      setState(S.IDLE);
      armError('MICROPHONE API UNAVAILABLE');
      return;
    }

    setState(S.LISTENING);
    if (el.pttTimer) el.pttTimer.textContent = '00:00';

    var stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      if (stopRequested && !pendingLatch) {
        stopTracks(stream);
        starting = false;
        setState(S.IDLE);
        return;
      }
      if (state !== S.LISTENING) {
        stopTracks(stream);
        starting = false;
        return;
      }

      attachMic(stream);
      if (pendingLatch) latched = true;

      var r = {
        stream: stream,
        startTs: performance.now(),
        chunks: [],
        recorder: null,
        stopWav: null,
        mime: '',
        stopRequested: false,
        gen: generation
      };

      var mime = pickMime();
      if (window.MediaRecorder && mime !== null) {
        try {
          var options = mime ? { mimeType: mime } : undefined;
          var recorder = new MediaRecorder(stream, options);
          recorder.ondataavailable = function (ev) {
            if (ev.data && ev.data.size > 0) r.chunks.push(ev.data);
          };
          recorder.onstop = function () {
            var blob = new Blob(r.chunks, { type: recorder.mimeType || r.mime || 'audio/webm' });
            detachMic();
            stopTracks(stream);
            starting = false;
            // A newer run (new recording, stop, reset) invalidates this clip.
            if (r.stopRequested || r.gen !== generation || !blob.size) {
              if (!recording && state !== S.LISTENING && state !== S.TRANSCRIBING) setState(S.IDLE);
              if (!blob.size && !r.stopRequested && r.gen === generation) armError('EMPTY RECORDING');
              return;
            }
            transcribeAudio(blob, recorder.mimeType || r.mime || 'audio/webm');
          };
          recorder.onerror = function () {
            detachMic();
            stopTracks(stream);
            starting = false;
            recording = false;
            setState(S.IDLE);
            armError('RECORDER FAILED');
          };
          r.recorder = recorder;
          r.mime = recorder.mimeType || mime || 'audio/webm';
          recorder.start(250);
        } catch (e) {
          r.recorder = null;
        }
      }

      if (!r.recorder) {
        try {
          r.stopWav = startWavCapture(stream, r);
        } catch (e) {
          detachMic();
          stopTracks(stream);
          starting = false;
          setState(S.IDLE);
          armError('AUDIO CAPTURE UNSUPPORTED');
          return;
        }
      }

      rec = r;
      recording = true;
      starting = false;
      startTimer();
      renderPTT();
      renderControls();
    } catch (err) {
      stopTracks(stream);
      detachMic();
      starting = false;
      recording = false;
      rec = null;
      setState(S.IDLE);
      armError(micErrorMessage(err));
    }
  }

  function launchPTT(source) {
    beginPTT(source).catch(function (err) {
      starting = false;
      recording = false;
      stopTimer();
      detachMic();
      setState(S.IDLE);
      armError('MIC: ' + (err && err.message ? err.message : 'FAILED'));
    });
  }

  function stopRecording() {
    if (!recording || !rec) return;

    recording = false;
    latched = false;
    pressHeld = false;
    stopTimer();
    detachMic();

    var r = rec;
    rec = null;
    var duration = performance.now() - r.startTs;
    var tooShort = duration < MIN_RECORD_MS;

    if (tooShort) {
      r.stopRequested = true;
      try { if (r.recorder && r.recorder.state !== 'inactive') r.recorder.stop(); } catch (e) { /* ignore */ }
      try { if (r.stopWav) r.stopWav(true); } catch (e) { /* ignore */ }
      stopTracks(r.stream);
      starting = false;
      setState(S.IDLE);
      addSystem('TOO SHORT — HOLD LONGER');
      flashStatus('TOO SHORT', 1300);
      renderPTT();
      return;
    }

    setState(S.TRANSCRIBING);

    if (r.recorder) {
      try {
        if (r.recorder.state !== 'inactive') r.recorder.stop();
      } catch (e) {
        stopTracks(r.stream);
        starting = false;
        setState(S.IDLE);
        armError('RECORDER STOP FAILED');
      }
    } else if (r.stopWav) {
      var blob = null;
      try {
        blob = r.stopWav(false);
      } catch (e) {
        blob = null;
      }
      stopTracks(r.stream);
      starting = false;
      if (blob && blob.size) transcribeAudio(blob, 'audio/wav');
      else { setState(S.IDLE); armError('EMPTY RECORDING'); }
    }
  }

  function abortRecording() {
    stopTimer();
    recording = false;
    starting = false;
    latched = false;
    pressHeld = false;
    detachMic();
    if (!rec) return;
    var r = rec;
    rec = null;
    r.stopRequested = true;
    try { if (r.recorder && r.recorder.state !== 'inactive') r.recorder.stop(); } catch (e) { /* ignore */ }
    try { if (r.stopWav) r.stopWav(true); } catch (e) { /* ignore */ }
    stopTracks(r.stream);
  }

  /* ------------------------------------------------------------------ */
  /* WAV fallback (AudioContext + ScriptProcessor, 16 kHz mono)          */
  /* ------------------------------------------------------------------ */

  function startWavCapture(stream, holder) {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) throw new Error('NO AUDIO CONTEXT');
    var ctx;
    try {
      ctx = new Ctx({ sampleRate: 16000 });
    } catch (e) {
      ctx = new Ctx();
    }
    if (typeof ctx.createScriptProcessor !== 'function') {
      try { ctx.close(); } catch (e) { /* ignore */ }
      throw new Error('NO SCRIPT PROCESSOR');
    }

    var source = ctx.createMediaStreamSource(stream);
    var processor = ctx.createScriptProcessor(4096, 1, 1);
    var mute = ctx.createGain();
    mute.gain.value = 0;
    var chunks = [];
    var stopped = false;

    processor.onaudioprocess = function (event) {
      if (stopped) return;
      try {
        var input = event.inputBuffer.getChannelData(0);
        chunks.push(new Float32Array(input));
      } catch (e) { /* ignore */ }
    };

    source.connect(processor);
    processor.connect(mute);
    mute.connect(ctx.destination);
    try { ctx.resume(); } catch (e) { /* ignore */ }

    holder.wavCtx = ctx;

    return function stopWav(discard) {
      if (stopped) return null;
      stopped = true;
      processor.onaudioprocess = null;
      try { source.disconnect(); } catch (e) { /* ignore */ }
      try { processor.disconnect(); } catch (e) { /* ignore */ }
      try { mute.disconnect(); } catch (e) { /* ignore */ }
      var sampleRate = ctx.sampleRate || 16000;
      try { ctx.close(); } catch (e) { /* ignore */ }
      if (discard) return null;

      var length = 0;
      for (var i = 0; i < chunks.length; i++) length += chunks[i].length;
      if (!length) return null;
      var merged = new Float32Array(length);
      var offset = 0;
      for (var j = 0; j < chunks.length; j++) {
        merged.set(chunks[j], offset);
        offset += chunks[j].length;
      }
      var pcm16k = sampleRate === 16000 ? merged : resampleLinear(merged, sampleRate, 16000);
      return encodeWav(pcm16k, 16000);
    };
  }

  function resampleLinear(input, fromRate, toRate) {
    var ratio = fromRate / toRate;
    var outLength = Math.max(1, Math.floor(input.length / ratio));
    var out = new Float32Array(outLength);
    for (var i = 0; i < outLength; i++) {
      var pos = i * ratio;
      var idx = Math.floor(pos);
      var frac = pos - idx;
      var a = input[idx] || 0;
      var b = input[idx + 1] || a;
      out[i] = a + (b - a) * frac;
    }
    return out;
  }

  function encodeWav(samples, sampleRate) {
    var buffer = new ArrayBuffer(44 + samples.length * 2);
    var view = new DataView(buffer);
    function writeString(offset, str) {
      for (var i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    }
    writeString(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    var offset = 44;
    for (var i = 0; i < samples.length; i++) {
      var s = clamp(samples[i], -1, 1);
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
    return new Blob([view], { type: 'audio/wav' });
  }

  /* ------------------------------------------------------------------ */
  /* Speech to text                                                      */
  /* ------------------------------------------------------------------ */

  async function transcribeAudio(blob, mime) {
    var runId = generation;
    setState(S.TRANSCRIBING);

    try {
      var res = await apiFetch('/api/stt', {
        method: 'POST',
        headers: { 'Content-Type': mime || blob.type || 'application/octet-stream' },
        body: blob
      });
      var text = await res.text();
      var data = null;
      try { data = JSON.parse(text); } catch (e) { data = null; }

      if (runId !== generation) return;
      if (!res.ok || !data || data.ok === false) {
        throw new Error(parseErrorText(text, res.status));
      }

      var transcript = (data.text || '').trim();
      if (!transcript) {
        setState(S.IDLE);
        addSystem('NO SPEECH DETECTED');
        return;
      }
      if (el.transcriptHint) el.transcriptHint.textContent = 'HEARD';
      startChat(transcript);
    } catch (err) {
      if (runId !== generation) return;
      setState(S.IDLE);
      armError('STT: ' + (err && err.message ? err.message : 'FAILED'));
    }
  }

  /* ------------------------------------------------------------------ */
  /* Chat streaming (SSE parsed manually because EventSource cannot POST) */
  /* ------------------------------------------------------------------ */

  var chatAbort = null;
  var marchTimer = null;
  var speechQueue = [];
  var currentAudioUrl = null;
  var isPlaying = false;
  var ttsOutstanding = 0;
  var ttsChain = Promise.resolve();
  var streamDone = true;
  var audioBlockedNoted = false;
  var ttsErrorNoted = false;

  // Parse an SSE response body. Returns false from onEvent to stop reading.
  async function consumeSSE(body, onEvent) {
    var reader = body.getReader();
    var decoder = new TextDecoder('utf-8');
    var buffer = '';
    var stopped = false;

    function dispatch(block) {
      if (!block) return true;
      var eventName = 'message';
      var dataLines = [];
      var lines = block.split(/\r\n|\n|\r/);
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (!line || line.charAt(0) === ':') continue;
        var colon = line.indexOf(':');
        var field = colon === -1 ? line : line.slice(0, colon);
        var value = colon === -1 ? '' : line.slice(colon + 1);
        if (value.charAt(0) === ' ') value = value.slice(1);
        if (field === 'event') eventName = value.trim();
        else if (field === 'data') dataLines.push(value);
      }
      if (!dataLines.length) return true;
      var payload = dataLines.join('\n');
      var data = payload;
      try { data = JSON.parse(payload); } catch (e) { data = { text: payload }; }
      return onEvent(eventName, data) !== false;
    }

    function drain(final) {
      // Match all SSE separators without normalizing the buffer, so a CRLF
      // split across two network chunks is still handled correctly.
      var match;
      while ((match = /\r\n\r\n|\n\n|\r\r/.exec(buffer)) !== null) {
        var block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        if (!dispatch(block)) return false;
      }
      if (final) {
        if (buffer.trim()) {
          var last = buffer;
          buffer = '';
          if (!dispatch(last)) return false;
        }
      }
      return true;
    }

    while (!stopped) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      stopped = !drain(false);
    }
    if (!stopped) {
      buffer += decoder.decode();
      drain(true);
    }
    try { reader.releaseLock(); } catch (e) { /* ignore */ }
  }

  function startChat(text) {
    var cleanText = String(text || '').trim();
    if (attachmentUploading || (!cleanText && !pendingAttachments.length)) return;
    var attached = pendingAttachments.slice();
    if (remoteBusy) { flashStatus('AGENT BUSY ON ANOTHER DEVICE', 1800); return; }

    if (recording || starting) abortRecording();
    cancelRun({ keepState: true });
    var runId = generation;
    ttsErrorNoted = false;

    addLine('user', cleanText + (attached.length ? '\n[Attached: ' + attached.map(function (f) { return f.name; }).join(', ') + ']' : ''));
    var assistant = addLine('assistant', '', { streaming: true });
    streamDone = false;
    setState(S.THINKING);

    var marchingPhrases = ['Marching through the codebase…','Consulting the oracle…','Sharpening the bits…','Brewing a clever reply…','Untangling the wires…','Asking the silicon nicely…'];
    var marchIndex = 0;
    assistant.setText(marchingPhrases[0]);
    marchTimer = setInterval(function () {
      if (runId !== generation) { clearInterval(marchTimer); return; }
      if (raw) { clearInterval(marchTimer); marchTimer = null; return; }
      marchIndex = (marchIndex + 1) % marchingPhrases.length;
      assistant.setText(marchingPhrases[marchIndex]);
    }, 1800);

    var ctrl = new AbortController();
    chatAbort = ctrl;
    var raw = '';
    var pending = '';
    var sseError = '';
    var sawDone = false;

    function emitSentence(sentence) {
      requestSpeech(sentence, runId);
    }

    async function run() {
      try {
        var res = await apiFetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanText, profileRevision:profile.revision, attachments:attached.map(function (f) { return f.id; }) }),
          signal: ctrl.signal
        });
        if (runId !== generation) return;
        if (!res.ok) {
          var errText = await res.text().catch(function () { return ''; });
          throw new Error(parseErrorText(errText, res.status));
        }
        if (!res.body || typeof res.body.getReader !== 'function') {
          throw new Error('STREAMING UNSUPPORTED');
        }

        await consumeSSE(res.body, function (eventName, data) {
          if (runId !== generation) return false;
          if (!data || typeof data !== 'object') data = {};

          if (eventName === 'meta') {
            pendingAttachments = pendingAttachments.filter(function (f) { return !attached.some(function (a) { return a.id === f.id; }); });
            showAttachments();
            if (data.agent) setAgent(data.agent);
            if (data.session) setSession(String(data.session).slice(-4).toUpperCase());
            return true;
          }
          if (eventName === 'token') {
            var delta = typeof data.text === 'string' ? data.text : '';
            if (!delta) return true;
            if (marchTimer) { clearInterval(marchTimer); marchTimer = null; }
            raw += delta;
            assistant.setText(raw);
            pending = feedSentences(pending, delta, emitSentence);
            return true;
          }
          if (eventName === 'done') {
            applyProfile(data.profile);
            sawDone = true;
            if (typeof data.text === 'string' && data.text.length) {
              raw = data.text;
              assistant.setText(raw);
            }
            if (data.session) setSession(String(data.session).slice(-4).toUpperCase());
            if (pending.trim()) {
              emitSentence(pending);
              pending = '';
            }
            if (marchTimer) { clearInterval(marchTimer); marchTimer = null; }
            assistant.finish();
            streamDone = true;
            updateSpeechState();
            return true;
          }
          if (eventName === 'error') {
            sseError = data.error || 'AGENT ERROR';
            return false;
          }
          return true;
        });

        if (runId !== generation) return;
        if (marchTimer) { clearInterval(marchTimer); marchTimer = null; }
        if (sseError) throw new Error(sseError);
        if (pending.trim()) {
          emitSentence(pending);
          pending = '';
        }
        streamDone = true;
        assistant.finish();
        if (!sawDone) assistant.setText(raw);
        updateSpeechState();
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (runId !== generation) return;
        if (marchTimer) { clearInterval(marchTimer); marchTimer = null; }
        streamDone = true;
        assistant.finish();
        var message = err && err.message ? err.message : 'FAILED';
        addSystem('CHAT: ' + message, 'error');
        if (ttsOutstanding > 0 || speechQueue.length > 0 || isPlaying) updateSpeechState();
        else armError();
      } finally {
        if (runId === generation) chatAbort = null;
      }
    }

    run().catch(function (err) {
      if (window.console && console.error) console.error('[jarvis] chat request failed');
    });
  }

  /* ------------------------------------------------------------------ */
  /* Sentence chunking + TTS queue                                       */
  /* ------------------------------------------------------------------ */

  var SENTENCE_DELIMS = '.!?;:\n';

  // Cut at punctuation/newline once the pending sentence is >= 20 chars.
  // Short fragments are merged forward so TTS never speaks one-word clips.
  // A hard 260-char cap prevents run-on replies without punctuation.
  function feedSentences(pending, addition, emit) {
    pending += addition;
    for (;;) {
      var cut = -1;
      for (var i = 0; i < pending.length; i++) {
        if (SENTENCE_DELIMS.indexOf(pending.charAt(i)) !== -1 && (i + 1) >= 20) {
          cut = i;
          break;
        }
      }
      if (cut >= 0) {
        var sentence = pending.slice(0, cut + 1);
        pending = pending.slice(cut + 1);
        if (sentence.trim()) emit(sentence);
        continue;
      }
      if (pending.length > 260) {
        var space = pending.lastIndexOf(' ', 210);
        if (space < 40) space = 210;
        var piece = pending.slice(0, space);
        pending = pending.slice(space);
        if (piece.trim()) emit(piece);
        continue;
      }
      break;
    }
    return pending;
  }

  function cleanForTTS(text) {
    var out = String(text || '');
    out = out.replace(/```[\s\S]*?```/g, ' ');
    out = out.replace(/`([^`]*)`/g, '$1');
    out = out.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
    out = out.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    out = out.replace(/https?:\/\/\S+/g, ' ');
    out = out.replace(/^\s{0,3}#{1,6}\s+/gm, '');
    out = out.replace(/[*_~#>|]+/g, ' ');
    out = out.replace(/^\s*[-+]\s+/gm, '');
    out = out.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '');
    out = out.replace(/\s+/g, ' ');
    return out.trim();
  }

  function requestSpeech(text, runId) {
    if (runId !== generation) return;
    var clean = cleanForTTS(text);
    if (!clean || clean.length < 2) return;

    ttsOutstanding += 1;
    setState(S.SPEAKING);

    ttsChain = ttsChain.then(function () {
      return synthSpeech(clean, runId);
    }).catch(function (err) {
      if (runId === generation) {
        if (!ttsErrorNoted) {
          ttsErrorNoted = true;
          addSystem('TTS: ' + (err && err.message ? err.message : 'FAILED'), 'error');
        }
        ttsOutstanding = Math.max(0, ttsOutstanding - 1);
        updateSpeechState();
      }
    });
  }

  async function synthSpeech(text, runId) {
    try {
      if (runId !== generation) return;
      var res = await apiFetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text })
      });
      if (runId !== generation) {
        try { if (res.body) res.body.cancel(); } catch (e) { /* ignore */ }
        return;
      }
      if (!res.ok) {
        var errText = await res.text().catch(function () { return ''; });
        throw new Error(parseErrorText(errText, res.status));
      }
      var blob = await res.blob();
      if (runId !== generation) return;
      if (!blob.size) throw new Error('EMPTY AUDIO');
      enqueueAudio(blob);
    } catch (err) {
      if (runId === generation) {
        if (!ttsErrorNoted) {
          ttsErrorNoted = true;
          addSystem('TTS: ' + (err && err.message ? err.message : 'FAILED'), 'error');
        }
      }
    } finally {
      if (runId === generation) {
        ttsOutstanding = Math.max(0, ttsOutstanding - 1);
        updateSpeechState();
      }
    }
  }

  function enqueueAudio(blob) {
    var url = URL.createObjectURL(blob);
    speechQueue.push(url);
    setState(S.SPEAKING);
    playNext();
  }

  async function playNext() {
    if (isPlaying) return;
    if (!speechQueue.length) {
      updateSpeechState();
      return;
    }
    if (!audioEl) ensureAudio();
    if (!audioEl) {
      var dead = speechQueue.shift();
      try { URL.revokeObjectURL(dead); } catch (e) { /* ignore */ }
      updateSpeechState();
      return;
    }

    var url = speechQueue.shift();
    currentAudioUrl = url;
    isPlaying = true;
    audible = true;

    try {
      if (AC && AC.state === 'suspended') {
        try { await AC.resume(); } catch (e) { /* ignore */ }
      }
      audioEl.src = url;
      await audioEl.play();
      setState(S.SPEAKING);
    } catch (err) {
      isPlaying = false;
      audible = false;
      cleanupAudioUrl();
      if (!audioBlockedNoted) {
        audioBlockedNoted = true;
        addSystem('AUDIO BLOCKED — TAP THE SCREEN', 'error');
      }
      speechQueue.length = 0;
      updateSpeechState();
    }
  }

  function cleanupAudioUrl() {
    if (currentAudioUrl) {
      try { URL.revokeObjectURL(currentAudioUrl); } catch (e) { /* ignore */ }
      currentAudioUrl = null;
    }
  }

  function onAudioEnded() {
    isPlaying = false;
    audible = false;
    cleanupAudioUrl();
    playNext();
  }

  function onAudioError() {
    if (!currentAudioUrl) return;
    isPlaying = false;
    audible = false;
    cleanupAudioUrl();
    playNext();
  }

  function stopAudio() {
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      } catch (e) { /* ignore */ }
    }
    isPlaying = false;
    audible = false;
    cleanupAudioUrl();
    for (var i = 0; i < speechQueue.length; i++) {
      try { URL.revokeObjectURL(speechQueue[i]); } catch (e) { /* ignore */ }
    }
    speechQueue.length = 0;
  }

  function updateSpeechState() {
    if (state === S.LISTENING || state === S.BOOT || state === S.ERROR) return;
    var busy = ttsOutstanding > 0 || speechQueue.length > 0 || isPlaying;
    if (busy) {
      if (state !== S.SPEAKING) setState(S.SPEAKING);
      return;
    }
    if (!streamDone) {
      if (state !== S.THINKING && state !== S.TRANSCRIBING) setState(S.THINKING);
      return;
    }
    if (state === S.SPEAKING || state === S.THINKING || state === S.TRANSCRIBING) setState(S.IDLE);
  }

  function cancelRun(options) {
    options = options || {};
    generation += 1;

    if (chatAbort) {
      try { chatAbort.abort(); } catch (e) { /* ignore */ }
      chatAbort = null;
    }
    if (marchTimer) { clearInterval(marchTimer); marchTimer = null; }
    streamDone = true;
    ttsOutstanding = 0;
    stopAudio();
    clearTimeout(errorTimer);

    if (!options.keepState) setState(S.IDLE);
  }

  function armError(message) {
    if (message) addSystem(message, 'error');
    setState(S.ERROR);
    clearTimeout(errorTimer);
    var myGeneration = generation;
    errorTimer = setTimeout(function () {
      if (state === S.ERROR && generation === myGeneration) setState(S.IDLE);
    }, 1900);
  }

  /* ------------------------------------------------------------------ */
  /* Push-to-talk interaction                                            */
  /* ------------------------------------------------------------------ */

  var pressHeld = false;
  var pressStart = 0;
  var pressType = 'mouse';

  function isTouchLike(type) {
    return type === 'touch' || type === 'pen';
  }

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    if (state === S.BOOT) return;
    event.preventDefault();
    ensureAudio();

    if (state === S.LISTENING) {
      if (latched) stopRecording();
      else if (starting) stopRequested = true;
      return;
    }

    pressHeld = true;
    pressStart = performance.now();
    pressType = event.pointerType || 'mouse';
    try { el.ptt.setPointerCapture(event.pointerId); } catch (e) { /* ignore */ }
    launchPTT('pointer');
  }

  function onPointerUp() {
    if (!pressHeld) return;
    var held = performance.now() - pressStart;
    pressHeld = false;

    if (starting) {
      if (held < QUICK_TAP_MS && isTouchLike(pressType)) {
        pendingLatch = true;
        stopRequested = false;
      } else {
        stopRequested = true;
      }
      return;
    }
    if (!recording) return;

    // Quick touch tap latches recording; the next tap sends it.
    if (held < QUICK_TAP_MS && isTouchLike(pressType)) {
      latched = true;
      renderPTT();
      return;
    }
    stopRecording();
  }

  function onPointerCancel() {
    pressHeld = false;
    if (starting) { stopRequested = true; return; }
    if (recording) stopRecording();
  }

  function onPointerMove(event) {
    if (!pressHeld || starting || !recording || latched) return;
    var rect = el.ptt.getBoundingClientRect();
    var margin = 24;
    if (event.clientX < rect.left - margin || event.clientX > rect.right + margin ||
        event.clientY < rect.top - margin || event.clientY > rect.bottom + margin) {
      pressHeld = false;
      stopRecording();
    }
  }

  if (el.ptt) {
    el.ptt.addEventListener('pointerdown', onPointerDown);
    el.ptt.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  function isEditable(target) {
    if (!target) return false;
    var tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  window.addEventListener('keydown', function (event) {
    if (event.code !== 'Space' || event.repeat) return;
    if (isEditable(event.target) || state === S.BOOT) return;
    // Let native Space activation work on other buttons (reset, stop, type).
    if (event.target && event.target.tagName === 'BUTTON' && event.target !== el.ptt) return;
    event.preventDefault();
    if (state === S.LISTENING) {
      if (latched) stopRecording();
      return;
    }
    if (pressHeld) return;
    ensureAudio();
    pressHeld = true;
    pressStart = performance.now();
    pressType = 'keyboard';
    launchPTT('space');
  });

  window.addEventListener('keyup', function (event) {
    if (event.code !== 'Space') return;
    if (!pressHeld && !starting && !recording) return;
    if (isEditable(event.target)) return;
    event.preventDefault();
    pressHeld = false;
    if (starting) { stopRequested = true; return; }
    if (recording) stopRecording();
  });

  window.addEventListener('blur', function () {
    // Do not leave the microphone hot if the window loses focus mid-recording.
    if (recording) stopRecording();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'hidden') return;
    if (recording) {
      abortRecording();
      cancelRun();
      setState(S.IDLE);
    } else if (starting) {
      stopRequested = true;
    }
  });

  /* ------------------------------------------------------------------ */
  /* Buttons and text fallback                                           */
  /* ------------------------------------------------------------------ */

  function unlockAudioOnce() {
    ensureAudio();
  }
  document.addEventListener('pointerdown', unlockAudioOnce, { once: true, capture: true, passive: true });
  document.addEventListener('keydown', unlockAudioOnce, { once: true, capture: true });

  if (el.stopBtn) {
    el.stopBtn.addEventListener('click', function () {
      ensureAudio();
      abortRecording();
      cancelRun();
      setState(S.IDLE);
      apiFetch('/api/chat/stop', { method: 'POST' }).then(loadHistory).catch(function () {});
      flashStatus('STOPPED', 900);
    });
  }

  async function resetSession() {
    abortRecording();
    cancelRun();
    ensureAudio();
    var runId = generation;
    if (el.resetBtn) el.resetBtn.disabled = true;

    try {
      var res = await apiFetch('/api/session/reset', { method: 'POST' });
      if (!res.ok) {
        var body = await res.text().catch(function () { return ''; });
        throw new Error(parseErrorText(body, res.status));
      }
      if (runId !== generation) return;
      el.transcript.innerHTML = '';
      pendingAttachments = []; showAttachments();
      addSystem('SESSION CLEARED');
      addLine('assistant', "I'm ready for you");
      setSession('--');
      setState(S.IDLE);
      requestSpeech("I'm ready for you", runId);
      flashStatus('SESSION CLEARED', 1400);
    } catch (err) {
      if (runId === generation) {
        setState(S.IDLE);
        armError('RESET FAILED: ' + (err && err.message ? err.message : 'UNKNOWN'));
      }
    } finally {
      renderControls();
    }
  }

  if (el.resetBtn) el.resetBtn.addEventListener('click', function () {
    if (el.transcript.querySelector('.user, .assistant') && !window.confirm('Start a new conversation? This clears the shared conversation on desktop and phone.')) return;
    resetSession();
  });

  // Text stays available in both views; this helper only manages keyboard focus.
  function openComposer(open) {
    if (!el.composer) return;
    el.composer.hidden = false;
    if (el.typeToggle) el.typeToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      ensureAudio();
      window.setTimeout(function () {
        if (el.textInput) el.textInput.focus();
      }, 30);
    } else if (el.textInput) {
      el.textInput.blur();
    }
  }

  if (el.typeToggle) {
    el.typeToggle.addEventListener('click', function () {
      openComposer(el.composer ? el.composer.hidden : true);
    });
  }

  if (el.composerClose) {
    el.composerClose.addEventListener('click', function () { openComposer(false); });
  }

  if (el.composer) {
    el.composer.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!el.textInput) return;
      var text = el.textInput.value.trim();
      if (attachmentUploading || (!text && !pendingAttachments.length)) { el.textInput.focus(); return; }
      if (online === false || remoteBusy || state !== S.IDLE) return;
      openComposer(false);
      ensureAudio();
      startChat(text);
      el.textInput.value = '';
    });
  }

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && el.composer && !el.composer.hidden) {
      openComposer(false);
    }
  });

  var latestBtn = $('#latestBtn');
  if (el.transcript && latestBtn) {
    el.transcript.addEventListener('scroll', function () { latestBtn.hidden = nearBottom(); });
    latestBtn.addEventListener('click', function () { scrollTranscript(true); latestBtn.hidden = true; });
  }
  function chooseView(view) {
    el.body.dataset.view = view;
    $('#chatView').setAttribute('aria-pressed', String(view === 'chat'));
    $('#voiceView').setAttribute('aria-pressed', String(view === 'voice'));
  }
  $('#chatView').addEventListener('click', function () { chooseView('chat'); });
  $('#voiceView').addEventListener('click', function () { chooseView('voice'); });

  function setOnline(value) {
    var changed = online !== value;
    online = value;
    if (changed) {
      renderPill();
      renderControls();
      if (value === false && el.pttHint) el.pttHint.textContent = 'SERVER OFFLINE';
      if (value && el.pttHint) el.pttHint.textContent = 'Tap to record · hold to talk';
    }
  }

  window.addEventListener('online', function () {
    setOnline(null);
    renderPill();
    loadStatus();
  });
  window.addEventListener('offline', function () {
    setOnline(false);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && online === false) loadStatus();
  });

  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    if (reason && reason.name === 'AbortError') return;
    if (window.console && console.error) console.error('[jarvis] unexpected error');
    addSystem('An unexpected error occurred. Retry the operation.', 'error');
  });

  /* ------------------------------------------------------------------ */
  /* Voice avatar                                                        */
  /* ------------------------------------------------------------------ */

  // Match the Blender material colors, allowing for slight render dithering.
  // Recolor the whole strip once per theme, preserving transparent pixels.
  function themedFace(sprite, theme) {
    var strip = document.createElement('canvas');
    strip.width = sprite.naturalWidth;
    strip.height = sprite.naturalHeight;
    var context = strip.getContext('2d');
    context.drawImage(sprite, 0, 0);
    var image = context.getImageData(0, 0, strip.width, strip.height);
    var pixels = image.data;
    var palette = [
      [[3, 14, 35], theme.bg],
      [[8, 29, 60], mixColors(theme.bg, theme.core, 0.09)],
      [[30, 64, 97], theme.dim],
      [[68, 115, 156], mixColors(theme.bg, theme.text, 0.42)],
      [[103, 166, 209], mixColors(theme.core, theme.text, 0.48)],
      [[185, 235, 255], mixColors(theme.bright, theme.core, 0.16)],
      [[37, 221, 234], theme.core],
      [[194, 255, 249], theme.bright],
      [[255, 154, 98], theme.amber],
      [[255, 89, 116], theme.red]
    ];
    for (var i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      for (var j = 0; j < palette.length; j++) {
        var source = palette[j][0];
        if (Math.abs(source[0] - pixels[i]) <= 3 &&
            Math.abs(source[1] - pixels[i + 1]) <= 3 &&
            Math.abs(source[2] - pixels[i + 2]) <= 3) {
          pixels.set(palette[j][1], i);
          break;
        }
      }
    }
    context.putImageData(image, 0, 0);
    return strip;
  }

  function startVoiceFace(canvas) {
    var ctx = canvas.getContext('2d');
    var sprite = new Image();
    sprite.src = 'voice-face.png?v=1';
    canvas.width = canvas.height = 32;
    canvas.style.imageRendering = 'pixelated';
    var previous = -1;
    var strip, appliedTheme;
    var mode = -1, entered = 0, nextBlink = 0, blinkStart = -1000;
    var doubleBlink = false, sampleAt = 0, volume = 0;

    // Holds in milliseconds. Each drawing uses whole pixels on the Blender grid.
    var rest = {};
    var gestures = {
      glance: [[110, {x: 1}], [620, {x: 2}], [130, {x: 1}]],
      up: [[720, {y: -1}]],
      smile: [[140, {eyes: 'squint'}], [650, {eyes: 'happy'}]],
      nod: [[140, {y: 1}], [170, {lift: -1, eyes: 'closed'}], [140, {y: 1}]],
      wink: [[120, {x: 1}], [380, {eyes: 'wink', cheeks: true}], [170, {cheeks: true}]],
      curious: [[200, {x: 1}], [640, {eyes: 'curious', mouth: 'o'}], [200, {x: 1}]],
      lookout: [[420, {x: 2, y: -1}], [140, rest], [480, {x: -2, y: -1}]],
      surprise: [[120, {eyes: 'closed'}], [240, {eyes: 'wide', mouth: 'o', lift: 1}],
        [330, {eyes: 'wide', mouth: 'o'}], [270, {eyes: 'happy'}]],
      sparkle: [[130, {eyes: 'closed'}], [220, {eyes: 'stars', spark: 1}],
        [240, {eyes: 'stars', spark: 2}], [250, {eyes: 'stars'}], [180, {eyes: 'happy'}]],
      hearts: [[130, {eyes: 'happy'}], [280, {eyes: 'hearts', cheeks: true}],
        [220, {eyes: 'hearts', lift: 1, cheeks: true}], [380, {eyes: 'hearts', cheeks: true}],
        [210, {eyes: 'happy'}]],
      shy: [[220, {y: 1}], [610, {x: 1, y: 1, cheeks: true}], [360, {eyes: 'closed', cheeks: true}]],
      yawn: [[290, {eyes: 'squint'}], [220, {eyes: 'closed', mouth: 'o'}],
        [550, {eyes: 'closed', mouth: 'open', lift: 1}], [260, {eyes: 'squint', mouth: 'o'}]],
      giggle: [[170, {eyes: 'happy', mouth: 'open', lift: 1}], [150, {eyes: 'happy'}],
        [190, {eyes: 'happy', mouth: 'open', lift: 1}], [350, {eyes: 'happy', cheeks: true}]],
      focus: [[200, {eyes: 'squint'}], [510, {eyes: 'inward', mouth: 'o'}], [160, {eyes: 'closed'}]],
      signal: [[190, {ping: 1}], [220, {ping: 2, y: -1}], [270, {ping: 3, y: -1}], [200, {y: -1}]],
      sweep: [[230, {x: -2}], [130, {x: -1}], [130, rest], [130, {x: 1}], [300, {x: 2}]],
      ponder: [[240, {x: 1}], [760, {x: 2, y: -1}], [220, {y: -1}]],
      attentive: [[180, {eyes: 'squint'}], [580, {eyes: 'wide'}]],
      listen: [[160, {x: 1}], [220, {x: 1, ping: 1}], [230, {x: 1, ping: 2}], [260, {ping: 3}]],
      emphasis: [[170, {eyes: 'wide', lift: 1}], [300, {eyes: 'wide'}]],
      chuckle: [[220, {eyes: 'happy', lift: 1}], [300, {eyes: 'happy'}]]
    };
    var choices = {
      0: ['glance', 'up', 'smile', 'nod', 'wink', 'curious', 'lookout', 'surprise',
        'sparkle', 'hearts', 'shy', 'yawn', 'giggle', 'focus', 'signal', 'sweep'],
      2: ['listen', 'attentive', 'nod', 'glance', 'up'],
      3: ['sweep', 'ponder', 'lookout', 'signal', 'glance', 'up'],
      4: ['emphasis', 'glance', 'chuckle', 'nod', 'up']
    };
    var bags = {}, last = {}, sequence, nextStep, step, direction;
    function nextSequence(pose) {
      // Draw without replacement, including across brief changes of state.
      var bag = bags[pose];
      if (!bag || !bag.length) bag = bags[pose] = choices[pose].slice();
      var index = Math.floor(Math.random() * bag.length);
      if (bag[index] === last[pose]) index = (index + 1) % bag.length;
      last[pose] = bag.splice(index, 1)[0];
      direction = Math.random() < 0.5 ? -1 : 1;
      return gestures[last[pose]];
    }

    var shapes = {
      happy: ['01110','10001','10001'],
      hearts: ['01010','11111','11111','01110','00100'],
      stars: ['00100','01110','11111','01110','00100'],
      wide: ['01110','11011','10001','11011','01110'],
      squint: ['01110','11111'],
      closed: ['11111'],
      o: ['0110','1001','0110'],
      open: ['111111','111111','011110','001100'],
      spark: ['010','111','010']
    };
    function paint(color) { ctx.fillStyle = 'rgb(' + color.join(',') + ')'; }
    function stamp(name, x, y) {
      shapes[name].forEach(function (row, line) {
        for (var col = 0; col < row.length; col++) {
          if (row[col] === '1') ctx.fillRect(x + col, y + line, 1, 1);
        }
      });
    }

    function frame(now) {
      requestAnimationFrame(frame);
      var level = readLevel(now);
      if (!ctx || !sprite.naturalWidth || el.body.dataset.view !== 'voice') return;

      // Sprite indices follow the Blender timeline, starting at zero.
      var pose = online === false ? 7 : state === S.ERROR ? 6 :
        state === S.LISTENING ? 2 : state === S.SPEAKING || audible ? 4 :
        state === S.THINKING || state === S.TRANSCRIBING || remoteBusy ? 3 : 0;
      if (mode !== pose) {
        mode = pose;
        entered = now;
        sequence = null;
        nextStep = now + 1100 + Math.random() * 1800;
        nextBlink = now + 1700 + Math.random() * 3400;
        blinkStart = now - 1000;
        sampleAt = 0;
      }
      var draw = rest, blink = false, dot = -1, meter = 0;
      if (!prefersReduced && choices[pose]) {
        if (now >= nextStep) {
          if (!sequence) {
            sequence = nextSequence(pose);
            step = 0;
          } else if (++step === sequence.length) {
            sequence = null;
          }
          nextStep = now + (sequence ? sequence[step][0] : 1650 + Math.random() * 3300);
        }
        if (sequence) draw = sequence[step][1];
        if (!sequence && now >= nextBlink) {
          blinkStart = now;
          doubleBlink = Math.random() < 0.18;
          nextBlink = now + 2300 + Math.random() * 4200;
        }
        var elapsed = now - blinkStart;
        blink = !sequence && (elapsed < 125 || (doubleBlink && elapsed > 235 && elapsed < 345));
        if (now >= sampleAt) {
          volume = Math.min(3, Math.round(level * 5));
          sampleAt = now + 85;
        }
        if (pose === 3) dot = Math.floor((now - entered) / 270) % 3;
        if (pose === 2 || pose === 4) meter = volume;
      }

      if (appliedTheme !== visualTheme) {
        strip = themedFace(sprite, visualTheme);
        appliedTheme = visualTheme;
        previous = null;
      }
      if (previous && previous.pose === pose && previous.draw === draw && previous.blink === blink &&
          previous.dot === dot && previous.meter === meter && previous.reduced === prefersReduced) return;
      previous = {pose: pose, draw: draw, blink: blink, dot: dot, meter: meter, reduced: prefersReduced};
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, 32, 32);
      if (draw.lift) ctx.translate(0, -draw.lift);
      ctx.drawImage(strip, pose * 32, 0, 32, 32, 0, 0, 32, 32);
      if (prefersReduced || pose >= 6) return;

      var ink = pose === 3 ? visualTheme.amber : visualTheme.core;
      var eyes = blink ? 'closed' : draw.eyes;
      if (eyes || draw.x || draw.y) {
        paint(mixColors(visualTheme.bg, visualTheme.core, 0.09));
        ctx.fillRect(9, 13, 14, 6);
        for (var side = -1; side <= 1; side += 2) {
          var x = side < 0 ? 10 : 19;
          var shape = eyes;
          if (eyes === 'wink') shape = side === direction ? 'closed' : null;
          if (eyes === 'curious') shape = side === direction ? 'wide' : 'squint';
          if (eyes === 'inward') shape = null;
          paint(ink);
          if (shape) {
            stamp(shape, x - 1, shape === 'closed' ? 17 : 16 - Math.floor(shapes[shape].length / 2));
          } else {
            var dx = eyes === 'inward' ? -side * 2 : (draw.x || 0) * direction;
            var top = pose === 3 ? 13 : 14;
            ctx.drawImage(strip, pose * 32 + x + (pose === 3 ? 1 : 0), top,
              3, 5, x + dx, 14 + (draw.y || 0), 3, 5);
          }
        }
      }
      if (draw.cheeks) {
        paint(mixColors(ink, visualTheme.bright, 0.4));
        ctx.fillRect(8, 19, 3, 1);
        ctx.fillRect(21, 19, 3, 1);
      }
      if (draw.mouth) {
        paint(visualTheme.bg);
        ctx.fillRect(12, 20, 8, 3);
        paint(ink);
        stamp(draw.mouth, draw.mouth === 'o' ? 14 : 13, 20);
      }
      if (draw.spark) {
        paint(visualTheme.bright);
        stamp('spark', 5 - draw.spark, 6 - draw.spark);
        stamp('spark', 24 + draw.spark, 6 - draw.spark);
      }
      if (draw.ping) {
        paint(draw.ping === 3 ? visualTheme.mid : ink);
        var spread = draw.ping * 2;
        for (var sign = -1; sign <= 1; sign += 2) {
          var start = sign < 0 ? 12 - spread : 19 + spread;
          ctx.fillRect(start, 2, 1, 3);
          ctx.fillRect(start - sign, 1, 1, 1);
          ctx.fillRect(start - sign, 5, 1, 1);
        }
      }
      if (pose === 3) {
        paint(visualTheme.bg);
        ctx.fillRect(12, 21, 9, 1);
        for (var i = 0; i < 3; i++) {
          paint(i === dot ? ink : mixColors(visualTheme.bg, ink, 0.52));
          ctx.fillRect(13 + i * 3, i === dot ? 20 : 21, 2, i === dot ? 2 : 1);
        }
      } else if (pose === 2) {
        paint(visualTheme.dim);
        ctx.fillRect(1, 14, 2, 6);
        ctx.fillRect(29, 14, 2, 6);
        paint(ink);
        ctx.fillRect(1, 17 - meter, 2, 3 + meter);
        ctx.fillRect(29, 17 - meter, 2, 3 + meter);
      } else if (pose === 4) {
        paint(visualTheme.bg);
        ctx.fillRect(12, 19, 8, 4);
        paint(ink);
        ctx.fillRect(14, meter > 1 ? 19 : 21 - meter, 4, meter + 1);
        if (meter) ctx.fillRect(13, 20, 6, Math.min(2, meter));
      }
    }
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ */
  /* Starfield / dust                                                    */
  /* ------------------------------------------------------------------ */

  function createDust(canvas) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return { setReduced: function () {} };
    var dpr = 1;
    var W = 0;
    var H = 0;
    var stars = [];
    var raf = 0;
    var last = 0;
    var reduced = prefersReduced;

    function seed() {
      var count = Math.round(clamp((W * H) / 24000, 30, 120));
      stars = [];
      for (var i = 0; i < count; i++) {
        var big = Math.random() < 0.12;
        stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: big ? 0.9 + Math.random() * 0.9 : 0.35 + Math.random() * 0.55,
          vx: (Math.random() - 0.5) * 0.006,
          vy: 0.002 + Math.random() * 0.009,
          phase: Math.random() * Math.PI * 2,
          twinkle: 0.2 + Math.random() * 0.6,
          white: Math.random() < 0.35
        });
      }
    }

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
      if (reduced) draw(0, 0);
    }

    function draw(ts, dt) {
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        if (!reduced) {
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.y > H + 2) { s.y = -2; s.x = Math.random() * W; }
          if (s.x < -2) s.x = W + 2;
          if (s.x > W + 2) s.x = -2;
        }
        var alpha = reduced ? 0.22 : (0.1 + s.twinkle * (0.3 + 0.3 * Math.sin(ts * 0.0014 + s.phase)));
        var dustColor = s.white ? visualTheme.text : visualTheme.core;
        ctx.fillStyle = 'rgba(' + dustColor.join(',') + ',' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function frame(ts) {
      if (!last) last = ts;
      var dt = Math.min(50, ts - last);
      last = ts;
      draw(ts, dt);
      raf = requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    if (!reduced) raf = requestAnimationFrame(frame);

    return {
      setReduced: function (value) {
        reduced = !!value;
        if (reduced) {
          cancelAnimationFrame(raf);
          raf = 0;
          draw(0, 0);
        } else if (!raf) {
          last = 0;
          raf = requestAnimationFrame(frame);
        }
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Boot / init                                                         */
  /* ------------------------------------------------------------------ */

  var reactorCanvas = $('#reactor');
  var dustCanvas = $('#dust');
  if (reactorCanvas) startVoiceFace(reactorCanvas);
  var dust = dustCanvas ? createDust(dustCanvas) : null;

  function applyReducedMotion(value) {
    prefersReduced = !!value;
    if (dust) dust.setReduced(prefersReduced);
  }

  if (reducedQuery) {
    var onMotionChange = function (event) { applyReducedMotion(event.matches); };
    if (typeof reducedQuery.addEventListener === 'function') {
      reducedQuery.addEventListener('change', onMotionChange);
    } else if (typeof reducedQuery.addListener === 'function') {
      reducedQuery.addListener(onMotionChange);
    }
  }

  // Double-tap zoom would fight the push-to-talk gesture on phones.
  document.addEventListener('dblclick', function (event) {
    if (event.target === el.ptt) event.preventDefault();
  }, { passive: false });

  setAgent(agentName);
  el.body.dataset.state = S.BOOT;
  setState(S.BOOT);
  addSystem('HOLD THE MIC TO SPEAK');
  renderPill();
  renderPTT();
  renderControls();
  typeBoot();
  loadStatus();
  loadTheme();
  window.setInterval(function () { if (document.visibilityState !== 'hidden') loadHistory(); }, 2500);

})();
