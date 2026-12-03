/* Progressive enhancement for Svastha One. Every page works without this except slot pickers
   and file uploads. No third-party scripts. */
(function () {
  'use strict';
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var I18N = {};
  try {
    var i18nEl = document.getElementById('sv-i18n');
    if (i18nEl && i18nEl.textContent) I18N = JSON.parse(i18nEl.textContent);
  } catch (e) { I18N = {}; }
  var tr = function (s) { return Object.prototype.hasOwnProperty.call(I18N, s) ? I18N[s] : s; };
  window.svTr = tr;

  // Selects that submit their form when changed (clinic switcher)
  $$('[data-autosubmit]').forEach(function (el) { el.addEventListener('change', function () { el.form.submit(); }); });

  // Confirm before destructive actions
  document.addEventListener('submit', function (e) {
    var msg = e.target.getAttribute && e.target.getAttribute('data-confirm');
    if (msg && !window.confirm(msg)) e.preventDefault();
  });

  // "Go back" links on error pages
  $$('[data-back]').forEach(function (a) { a.addEventListener('click', function (e) { if (history.length > 1) { e.preventDefault(); history.back(); } }); });

  // Load a chosen text file into a textarea
  $$('[data-fill]').forEach(function (input) {
    input.addEventListener('change', function () {
      var f = input.files && input.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { document.querySelector(input.getAttribute('data-fill')).value = String(r.result); };
      r.readAsText(f);
    });
  });

  // Date input fills the time list with the clinic's free slots
  $$('[data-slot-picker]').forEach(function (box) {
    var date = box.querySelector('input[type=date]');
    var time = box.querySelector('select');
    var dentist = box.getAttribute('data-dentist') || '';
    date.addEventListener('change', function () {
      time.disabled = true; time.innerHTML = '<option value="">' + tr('Loading times') + '</option>';
      fetch('/app/api/slots?date=' + encodeURIComponent(date.value) + '&dentist=' + encodeURIComponent(dentist), { credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d.slots.length) { time.innerHTML = '<option value="">' + tr('No free times that day') + '</option>'; return; }
          time.innerHTML = d.slots.map(function (s) { return '<option value="' + s.time + '">' + s.time + '</option>'; }).join('');
          time.disabled = false;
        })
        .catch(function () { time.innerHTML = '<option value="">' + tr('Could not load times') + '</option>'; });
    });
  });

  // Raw file upload (no multipart dependency)
  $$('form[data-upload]').forEach(function (form) {
    var status = form.querySelector('[data-upload-status]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var file = form.file.files[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) { status.textContent = tr('That file is over 10 MB.'); return; }
      status.textContent = tr('Uploading');
      fetch(form.getAttribute('data-upload'), {
        method: 'POST', credentials: 'same-origin',
        headers: {
          'Content-Type': file.type || 'application/octet-stream', 'X-Requested-With': 'upload',
          'X-Title': encodeURIComponent(form.elements.title ? form.elements.title.value : ''), 'X-Kind': form.elements.kind ? form.elements.kind.value : '',
          'X-Shared': form.elements.shared && !form.elements.shared.checked ? '0' : '1'
        },
        body: file
      }).then(function (r) { return r.ok ? r.json() : r.text().then(function (t) { throw new Error(t || tr('Upload failed.')); }); })
        .then(function () { location.reload(); })
        .catch(function (err) { status.textContent = err.message; });
    });
  });

  // Queue boards refresh themselves, but never while someone is filling something in
  var board = document.querySelector('[data-refresh]');
  if (board) {
    var secs = Number(board.getAttribute('data-refresh')) || 30;
    setInterval(function () { if (!document.hidden && !document.querySelector('form :focus, details[open], dialog[open], .dragging')) location.reload(); }, secs * 1000);
    // Optional sound when the watched count goes up since the last refresh
    var key = 'sv-count-' + board.getAttribute('data-alert-key');
    var count = Number(board.getAttribute('data-alert-count'));
    var before = sessionStorage.getItem(key);
    sessionStorage.setItem(key, String(count));
    if (board.getAttribute('data-sound') === '1' && before !== null && count > Number(before)) beep();
  }
  function beep() {
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      var osc = ctx.createOscillator(); var gain = ctx.createGain();
      osc.frequency.value = 880; gain.gain.value = 0.12; osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.25);
    } catch (e) { /* the browser blocks sound until the page has been used */ }
  }

  // Queue columns become tabs on small screens
  $$('[data-qtabs]').forEach(function (bar) {
    var scope = bar.parentNode;
    var show = function (col) {
      $$('[role=tab]', bar).forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-col') === col)); });
      $$('.qcol', scope).forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-col') === col); });
      sessionStorage.setItem('sv-qtab', col);
    };
    bar.addEventListener('click', function (e) { var b = e.target.closest('[role=tab]'); if (b) show(b.getAttribute('data-col')); });
    var last = sessionStorage.getItem('sv-qtab'); if (last) show(last);
  });

  // Queue board: drag a card to the next step, then confirm. Mouse drags at once; touch needs a short
  // press first, so swiping still scrolls the page.
  var dialog = document.querySelector('[data-qdialog]');
  if (dialog && dialog.showModal) {
    var STEP = {
      arrived: { ask: tr(' has arrived and is waiting?'), note: '', ok: tr('Mark arrived') },
      in_consult: { ask: tr(': start the consultation?'), note: tr('The next waiting patient may get a "you are next" WhatsApp message.'), ok: tr('Start consult') },
      done: { ask: tr(': finish this visit?'), note: tr('This completes the visit and any treatment sitting. It cannot be undone here.'), ok: tr('Finish visit') },
      no_show: { ask: tr(' did not come?'), note: tr('This is added to the patient\'s timeline. Only the admin can remove it.'), ok: tr('Record no-show') }
    };
    var toast = document.querySelector('[data-qtoast]'); var toastTimer;
    var say = function (text) { toast.textContent = text; toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { toast.hidden = true; }, 3500); };
    var form = dialog.querySelector('form');
    var drag = null; // { card, x, y, id, timer, ghost, over }

    var targetAt = function (x, y) {
      var el = document.elementFromPoint(x, y);
      if (!el) return null;
      // On phones the columns are tabs, so a tab is a drop target too.
      return el.closest('[data-drop], [data-qtabs] [data-col]');
    };
    var stateOf = function (t) { return t && (t.getAttribute('data-drop') || t.getAttribute('data-col')); };
    var clearOver = function () { if (drag && drag.over) { drag.over.classList.remove('over', 'refuse'); drag.over = null; } };

    var lift = function () {
      var r = drag.card.getBoundingClientRect();
      var ghost = drag.card.cloneNode(true);
      ghost.classList.add('qghost'); ghost.setAttribute('aria-hidden', 'true'); ghost.style.width = r.width + 'px';
      document.body.appendChild(ghost);
      drag.ghost = ghost; drag.dx = drag.x - r.left; drag.dy = drag.y - r.top;
      drag.card.classList.add('dragging'); document.body.classList.add('qdragging');
      var moves = drag.card.getAttribute('data-moves').split(' ');
      $$('[data-drop], [data-qtabs] [data-col]').forEach(function (t) { if (moves.indexOf(stateOf(t)) > -1) t.classList.add('allowed'); });
      follow(drag.x, drag.y);
    };
    var follow = function (x, y) {
      drag.ghost.style.left = (x - drag.dx) + 'px'; drag.ghost.style.top = (y - drag.dy) + 'px';
      var t = targetAt(x, y);
      if (t !== drag.over) { clearOver(); drag.over = t; if (t && stateOf(t) !== drag.card.getAttribute('data-from')) t.classList.add(t.classList.contains('allowed') ? 'over' : 'refuse'); }
      // Scroll the page when dragging near the top or bottom edge.
      if (y < 60) window.scrollBy(0, -12); else if (y > window.innerHeight - 60) window.scrollBy(0, 12);
    };
    var finish = function () {
      if (!drag) return;
      clearTimeout(drag.timer); clearOver();
      if (drag.ghost) drag.ghost.remove();
      drag.card.classList.remove('dragging'); document.body.classList.remove('qdragging');
      $$('.allowed').forEach(function (t) { t.classList.remove('allowed'); });
      drag = null;
    };
    var ask = function (card, to) {
      var step = STEP[to];
      form.action = '/app/appointments/' + encodeURIComponent(card.getAttribute('data-id')) + '/advance';
      form.elements.status.value = to; form.elements.reason.value = '';
      dialog.querySelector('[data-qd-text]').textContent = card.getAttribute('data-name') + step.ask;
      dialog.querySelector('[data-qd-note]').textContent = step.note;
      dialog.querySelector('[data-qd-reason]').hidden = to !== 'no_show';
      var ok = dialog.querySelector('[data-qd-ok]'); ok.textContent = step.ok; ok.disabled = false;
      dialog.showModal(); ok.focus();
    };

    document.addEventListener('pointerdown', function (e) {
      var card = e.target.closest('.queue .qcard.draggable');
      if (!card || e.button !== 0 || e.target.closest('button, a, summary, select, input, form, details')) return;
      finish();
      drag = { card: card, x: e.clientX, y: e.clientY, pointer: e.pointerId, touch: e.pointerType === 'touch' };
      if (drag.touch) drag.timer = setTimeout(function () { if (drag) { lift(); if (navigator.vibrate) navigator.vibrate(15); } }, 300);
      else e.preventDefault(); // no text selection while dragging with a mouse
    });
    document.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pointer) return;
      if (drag.ghost) return follow(e.clientX, e.clientY);
      var moved = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
      if (drag.touch) { if (moved > 8) finish(); } // that was a scroll
      else if (moved > 6) { lift(); follow(e.clientX, e.clientY); }
    });
    // Once a touch drag has started, stop the page from scrolling under the finger.
    document.addEventListener('touchmove', function (e) { if (drag && drag.ghost) e.preventDefault(); }, { passive: false });
    document.addEventListener('contextmenu', function (e) { if (drag) e.preventDefault(); });
    document.addEventListener('pointerup', function (e) {
      if (!drag || e.pointerId !== drag.pointer) return;
      if (!drag.ghost) return finish();
      var card = drag.card; var t = targetAt(e.clientX, e.clientY); var to = stateOf(t);
      var moves = card.getAttribute('data-moves').split(' ');
      var from = card.getAttribute('data-from');
      var label = t && (t.getAttribute('data-label') || (t.textContent || '').replace(/[0-9]+/g, '').trim());
      finish();
      if (!to || to === from) return;
      if (moves.indexOf(to) > -1) return ask(card, to);
      var next = $$('[data-drop="' + moves[0] + '"]')[0];
      say('A patient cannot move straight to ' + label + '. The next step is ' + (next ? next.getAttribute('data-label') : '') + '.');
    });
    document.addEventListener('pointercancel', finish);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') finish(); });
    dialog.querySelector('[data-qd-cancel]').addEventListener('click', function () { dialog.close(); });
    form.addEventListener('submit', function () { dialog.querySelector('[data-qd-ok]').disabled = true; }); // no double submit
  }

  // Checkbox that reveals a block (dentist details for an owner)
  $$('[data-toggle]').forEach(function (box) {
    var target = document.querySelector(box.getAttribute('data-toggle'));
    var sync = function () { target.hidden = !box.checked; };
    box.addEventListener('change', sync); sync();
  });

  // Small image chosen in a form: sent as a data URL in a hidden field
  $$('[data-dataurl]').forEach(function (input) {
    input.addEventListener('change', function () {
      var out = document.querySelector(input.getAttribute('data-dataurl'));
      var f = input.files && input.files[0]; out.value = ''; input.setCustomValidity('');
      if (!f) return;
      if (f.size > Number(input.getAttribute('data-max'))) { input.setCustomValidity(tr('That image is too large.')); input.reportValidity(); return; }
      var r = new FileReader(); r.onload = function () { out.value = String(r.result); }; r.readAsDataURL(f);
    });
  });

  // Setup wizard: one step at a time, with the browser's own validation on each step
  $$('form[data-wizard]').forEach(function (form) {
    var steps = $$('[data-step]', form); var marks = $$('.wizard-nav li', form); var at = 0;
    var bar = document.createElement('div'); bar.className = 'row between wizard-bar';
    var prev = document.createElement('button'); prev.type = 'button'; prev.className = 'btn quiet'; prev.textContent = tr('Back');
    var next = document.createElement('button'); next.type = 'button'; next.className = 'btn primary'; next.textContent = tr('Next');
    bar.appendChild(prev); bar.appendChild(next); form.appendChild(bar);
    var show = function (i, focus) {
      at = i;
      steps.forEach(function (s, n) { s.hidden = n !== i; });
      marks.forEach(function (m, n) { if (n === i) m.setAttribute('aria-current', 'step'); else m.removeAttribute('aria-current'); m.classList.toggle('done', n < i); });
      prev.hidden = i === 0; next.hidden = i === steps.length - 1;
      if (focus) { var h = steps[i].querySelector('h2'); h.tabIndex = -1; h.focus(); window.scrollTo(0, 0); }
    };
    var valid = function (step) {
      var bad = $$('input, select, textarea', step).filter(function (el) { return !el.checkValidity(); })[0];
      if (bad) bad.reportValidity();
      return !bad;
    };
    next.addEventListener('click', function () { if (valid(steps[at])) show(at + 1, true); });
    prev.addEventListener('click', function () { show(at - 1, true); });
    form.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && at < steps.length - 1) { e.preventDefault(); next.click(); } });
    form.noValidate = true;
    form.addEventListener('submit', function (e) { for (var i = 0; i < steps.length; i++) { show(i); if (!valid(steps[i])) { e.preventDefault(); return; } } show(steps.length - 1); });
    show(0);
  });

  // Signature pad
  $$('form[data-signature]').forEach(function (form) {
    var canvas = form.querySelector('canvas'); var field = form.querySelector('input[name=signature]');
    var error = form.querySelector('[data-sig-error]'); var ctx = canvas.getContext('2d');
    var drawing = false; var length = 0; var last = null;
    var reset = function () { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); length = 0; field.value = ''; };
    var point = function (e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height }; };
    reset();
    canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); canvas.setPointerCapture(e.pointerId); drawing = true; last = point(e); });
    canvas.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      var p = point(e);
      ctx.strokeStyle = '#0E1E27'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      length += Math.hypot(p.x - last.x, p.y - last.y); last = p; error.hidden = true;
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function () { drawing = false; }); });
    form.querySelector('[data-clear]').addEventListener('click', reset);
    form.addEventListener('submit', function (e) {
      if (length < 60) { e.preventDefault(); error.hidden = false; return; }
      field.value = canvas.toDataURL('image/png');
    });
  });

  // Patient app: service worker and cache clearing on sign-out
  if (location.pathname.indexOf('/p') === 0 && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/p' }).catch(function () {});
  }
  $$('form[data-clear-cache], form.lang-toggle').forEach(function (f) {
    f.addEventListener('submit', function () {
      if (window.caches) caches.keys().then(function (ks) { ks.forEach(function (k) { if (f.hasAttribute('data-clear-cache') || k.indexOf('sv-pages-') === 0) caches.delete(k); }); });
    });
  });

  // Word-by-word blur reveal helper
  function renderWordReveal(el, text) {
    el.textContent = '';
    var words = String(text || '').trim().split(/\s+/).filter(Boolean);
    words.forEach(function (word, i) {
      if (i > 0) el.appendChild(document.createTextNode(' '));
      var span = document.createElement('span');
      span.className = 'greet-word';
      span.style.setProperty('--index', String(i));
      span.textContent = word;
      el.appendChild(span);
    });
    return words.length;
  }

  // Apply blur reveal on the / greeting hero
  $$('.greet h1, .greet-hero h1').forEach(function (h1) { renderWordReveal(h1, h1.textContent); });

  // Reusable glassmorphic greeting overlay
  function showGreetingOverlay(opts) {
    opts = opts || {};
    var userName = opts.userName || 'there';
    var clinicName = opts.clinicName || 'Svastha One';
    var storageKey = opts.storageKey || 'hasVisited';
    var visited = null;
    try { visited = localStorage.getItem(storageKey); } catch (e) { visited = null; }

    var existing = document.querySelector('.greet-overlay');
    if (existing) existing.remove();

    var overlay = document.createElement('div');
    overlay.className = 'greet-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    var card = document.createElement('div');
    card.className = 'greet-overlay-card';

    var clinicEl = document.createElement('div');
    clinicEl.className = 'greet-overlay-clinic';
    var clinicDot = document.createElement('span');
    clinicDot.className = 'greet-clinic-dot';
    clinicDot.setAttribute('aria-hidden', 'true');
    clinicEl.appendChild(clinicDot);
    clinicEl.appendChild(document.createTextNode(clinicName));
    card.appendChild(clinicEl);

    var titleEl = document.createElement('h2');
    titleEl.className = 'greet-overlay-title';
    var isFirst = !visited;
    var message = opts.customMessage || (isFirst ? (tr('Welcome to ') + clinicName + ', ' + userName) : (tr('Welcome back, ') + userName));
    var wordCount = renderWordReveal(titleEl, message);
    overlay.setAttribute('aria-label', message);
    card.appendChild(titleEl);

    var dismissed = false;
    var timer = null;
    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      if (timer) clearTimeout(timer);
      try { localStorage.setItem(storageKey, 'true'); } catch (e) {}
      overlay.classList.add('is-leaving');
      setTimeout(function () { overlay.remove(); }, 620);
    }

    if (isFirst) {
      var subEl = document.createElement('p');
      subEl.className = 'greet-overlay-sub';
      subEl.style.setProperty('--sub-delay', (wordCount * 100 + 80) + 'ms');
      subEl.textContent = opts.subText || tr('Let\u2019s set up your workspace');
      card.appendChild(subEl);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn primary big greet-overlay-cta';
      btn.style.setProperty('--cta-delay', (wordCount * 100 + 180) + 'ms');
      btn.textContent = tr('Continue');
      btn.addEventListener('click', dismiss);
      card.appendChild(btn);
      setTimeout(function () { if (!dismissed) btn.focus(); }, 100);
    } else {
      var bar = document.createElement('div');
      bar.className = 'greet-overlay-bar';
      bar.innerHTML = '<i></i>';
      card.appendChild(bar);
      timer = setTimeout(dismiss, 2200);
      overlay.addEventListener('click', dismiss);
    }

    document.addEventListener('keydown', function onEsc(e) {
      if (e.key === 'Escape') { document.removeEventListener('keydown', onEsc); dismiss(); }
    });

    overlay.appendChild(card);
    document.body.appendChild(overlay);
  }
  window.showGreetingOverlay = showGreetingOverlay;

  // Stage 1 glassmorphic blur curtain on the / front greeting page
  var entryGreet = document.querySelector('.greet-shell[data-entry-greet]');
  if (entryGreet) {
    var entrySessionKey = 'sv_entry_greet_shown';
    var entryShown = null;
    try { entryShown = sessionStorage.getItem(entrySessionKey); } catch (e) { entryShown = null; }
    if (!entryShown) {
      try { sessionStorage.setItem(entrySessionKey, '1'); } catch (e) {}
      var isFreshInstall = entryGreet.getAttribute('data-greet-fresh') === '1';
      var customSub = entryGreet.getAttribute('data-greet-sub');
      showGreetingOverlay({
        clinicName: entryGreet.getAttribute('data-greet-clinic'),
        customMessage: entryGreet.getAttribute('data-greet-title'),
        subText: customSub || (isFreshInstall ? tr('Let\u2019s configure your clinic workspace') : tr('Clinic workspace ready')),
        storageKey: 'hasVisited_entry'
      });
    }
  }

  // Auto-show once per browser session when entering the staff dashboard
  var appShell = document.querySelector('.d-app[data-greet-user], .app[data-greet-user]');
  if (appShell) {
    var sessionKey = 'sv_greet_shown_' + (appShell.getAttribute('data-greet-id') || 'staff');
    var alreadyShown = null;
    try { alreadyShown = sessionStorage.getItem(sessionKey); } catch (e) { alreadyShown = null; }
    if (!alreadyShown) {
      try { sessionStorage.setItem(sessionKey, '1'); } catch (e) {}
      showGreetingOverlay({
        userName: appShell.getAttribute('data-greet-user'),
        clinicName: appShell.getAttribute('data-greet-clinic'),
        storageKey: 'hasVisited_' + (appShell.getAttribute('data-greet-id') || 'staff')
      });
    }
  }

  // Live Patient Queue Rail: search, status filter pills, and mobile/tablet drawer
  var railSearch = document.querySelector('[data-rail-search]');
  var railFilters = $$('[data-rail-filter]');
  var railCards = $$('[data-rail-card]');
  var activeFilter = 'all';
  function filterRail() {
    var q = railSearch ? railSearch.value.trim().toLowerCase() : '';
    railCards.forEach(function (card) {
      var st = card.getAttribute('data-status') || '';
      var hay = card.getAttribute('data-q') || '';
      var okFilter = activeFilter === 'all' || st === activeFilter;
      var okQuery = !q || hay.indexOf(q) > -1;
      card.hidden = !(okFilter && okQuery);
    });
  }
  if (railSearch) railSearch.addEventListener('input', filterRail);
  railFilters.forEach(function (btn) {
    btn.addEventListener('click', function () {
      activeFilter = btn.getAttribute('data-rail-filter') || 'all';
      railFilters.forEach(function (b) { b.classList.toggle('active', b === btn); });
      filterRail();
    });
  });
  var railToggle = document.querySelector('[data-rail-toggle]');
  var railClose = document.querySelector('[data-rail-close]');
  if (railToggle) railToggle.addEventListener('click', function () { document.body.classList.toggle('rail-open'); });
  if (railClose) railClose.addEventListener('click', function () { document.body.classList.remove('rail-open'); });

  // Interactive Dot-Grid Calendar Popover
  $$('[data-calendar]').forEach(function (cal) {
    var pop = cal.querySelector('[data-cal-popover]');
    if (!pop) return;
    var closeBtn = cal.querySelector('[data-cal-close]');
    cal.addEventListener('click', function (e) {
      var dot = e.target.closest('[data-cal-day]');
      if (!dot) return;
      $$('[data-cal-day]', cal).forEach(function (d) { d.classList.remove('selected'); });
      dot.classList.add('selected');
      pop.querySelector('[data-cal-p-title]').textContent = dot.getAttribute('data-cal-label');
      pop.querySelector('[data-cal-p-total]').textContent = dot.getAttribute('data-cal-total') + ' visits';
      pop.querySelector('[data-cal-p-done]').textContent = dot.getAttribute('data-cal-done');
      pop.querySelector('[data-cal-p-booked]').textContent = dot.getAttribute('data-cal-booked');
      pop.querySelector('[data-cal-p-noshow]').textContent = dot.getAttribute('data-cal-noshow');
      pop.hidden = false;
    });
    if (closeBtn) closeBtn.addEventListener('click', function () { pop.hidden = true; });
  });

  // Interactive SVG Spline Chart Hover Tooltip + Line Draw-In Animation
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  $$('[data-spline-chart]').forEach(function (chart) {
    if (!reducedMotion) {
      $$('.b-svg path', chart).forEach(function (path) {
        if (!path.getTotalLength) return;
        var len = path.getTotalLength();
        path.style.strokeDasharray = String(len);
        path.style.strokeDashoffset = String(len);
        path.getBoundingClientRect();
        path.style.transition = 'stroke-dashoffset 750ms cubic-bezier(0.16, 1, 0.3, 1)';
        path.style.strokeDashoffset = '0';
      });
    }
    var tip = chart.querySelector('[data-chart-tip]');
    if (!tip) return;
    $$('[data-pt-label]', chart).forEach(function (pt) {
      pt.addEventListener('mouseenter', function () {
        var done = pt.getAttribute('data-pt-done');
        var total = pt.getAttribute('data-pt-total');
        var lbl = pt.getAttribute('data-pt-label');
        tip.innerHTML = '<strong>' + done + ' / ' + total + '</strong><span>' + lbl + ' completed</span>';
      });
    });
  });

  // KPI Number Count-Up Animation
  if (!reducedMotion) {
    $$('.b-kpi-val').forEach(function (el) {
      var raw = el.textContent.trim();
      var m = /^([^\d\-]*)([\d,]+)(.*)$/.exec(raw);
      if (!m) return;
      var prefix = m[1], target = Number(m[2].replace(/,/g, '')), suffix = m[3];
      if (!target || target <= 0) return;
      var fmt = new Intl.NumberFormat('en-IN');
      var start = performance.now();
      var dur = 480;
      function step(now) {
        var p = Math.min(1, (now - start) / dur);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = prefix + fmt.format(Math.round(target * eased)) + suffix;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  // Patient portal: segmented filter pills + quick search + bell popover outside-click
  $$('.pa-filter-row').forEach(function (bar) {
    var scope = bar.closest('main') || document;
    var btns = $$('.pa-filter-pill', bar);
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var f = btn.getAttribute('data-pt-filter');
        btns.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        $$('[data-pt-item]', scope).forEach(function (item) {
          var kind = item.getAttribute('data-pt-item');
          item.hidden = !(f === 'all' || kind === f);
        });
      });
    });
  });

  var ptSearch = $$('[data-pt-search]')[0];
  if (ptSearch) {
    var ptGo = function () {
      var q = ptSearch.value.trim().toLowerCase();
      var who = ptSearch.getAttribute('data-who') || '';
      var whoQ = who ? ('?who=' + encodeURIComponent(who)) : '';
      if (!q) return false;
      if (/tooth|teeth|chart|dental|பல்/.test(q)) location.href = '/p/teeth' + whoQ;
      else if (/visit|book|appoint|cancel|வருகை/.test(q)) location.href = '/p/appointments' + whoQ;
      else if (/rx|prescrip|lab|report|bill|record|consent|மருந்து|பதிவு/.test(q)) location.href = '/p/records' + whoQ;
      else if (/priv|data|whatsapp|lang|sign|தனியுரிமை/.test(q)) location.href = '/p/privacy' + whoQ;
      else location.href = '/p/records' + whoQ;
      return true;
    };
    ptSearch.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && ptGo()) e.preventDefault();
    });
    var ptSearchBtn = ptSearch.parentElement && $$('.pa-search-go', ptSearch.parentElement)[0];
    if (ptSearchBtn) {
      ptSearchBtn.addEventListener('click', function (e) {
        if (ptGo()) e.preventDefault();
      });
    }
  }

  document.addEventListener('click', function (e) {
    $$('details.pa-pop[open], details.d-pop[open]').forEach(function (pop) {
      if (!pop.contains(e.target)) pop.removeAttribute('open');
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    document.body.classList.remove('rail-open');
    $$('details.d-pop[open], details.pa-pop[open]').forEach(function (pop) { pop.removeAttribute('open'); });
  });
})();
