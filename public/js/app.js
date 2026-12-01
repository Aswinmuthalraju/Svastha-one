/* Progressive enhancement for Svastha One. Every page works without this except slot pickers
   and file uploads. No third-party scripts. */
(function () {
  'use strict';
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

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
      time.disabled = true; time.innerHTML = '<option value="">Loading times</option>';
      fetch('/app/api/slots?date=' + encodeURIComponent(date.value) + '&dentist=' + encodeURIComponent(dentist), { credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d.slots.length) { time.innerHTML = '<option value="">No free times that day</option>'; return; }
          time.innerHTML = d.slots.map(function (s) { return '<option value="' + s.time + '">' + s.time + '</option>'; }).join('');
          time.disabled = false;
        })
        .catch(function () { time.innerHTML = '<option value="">Could not load times</option>'; });
    });
  });

  // Raw file upload (no multipart dependency)
  $$('form[data-upload]').forEach(function (form) {
    var status = form.querySelector('[data-upload-status]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var file = form.file.files[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) { status.textContent = 'That file is over 10 MB.'; return; }
      status.textContent = 'Uploading';
      fetch(form.getAttribute('data-upload'), {
        method: 'POST', credentials: 'same-origin',
        headers: {
          'Content-Type': file.type || 'application/octet-stream', 'X-Requested-With': 'upload',
          'X-Title': encodeURIComponent(form.elements.title ? form.elements.title.value : ''), 'X-Kind': form.elements.kind ? form.elements.kind.value : '',
          'X-Shared': form.elements.shared && !form.elements.shared.checked ? '0' : '1'
        },
        body: file
      }).then(function (r) { return r.ok ? r.json() : r.text().then(function (t) { throw new Error(t || 'Upload failed.'); }); })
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
      arrived: { ask: ' has arrived and is waiting?', note: '', ok: 'Mark arrived' },
      in_consult: { ask: ': start the consultation?', note: 'The next waiting patient may get a "you are next" WhatsApp message.', ok: 'Start consult' },
      done: { ask: ': finish this visit?', note: 'This completes the visit and any treatment sitting. It cannot be undone here.', ok: 'Finish visit' },
      no_show: { ask: ' did not come?', note: 'This is added to the patient\'s timeline. Only the admin can remove it.', ok: 'Record no-show' }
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
      if (f.size > Number(input.getAttribute('data-max'))) { input.setCustomValidity('That image is too large.'); input.reportValidity(); return; }
      var r = new FileReader(); r.onload = function () { out.value = String(r.result); }; r.readAsDataURL(f);
    });
  });

  // Setup wizard: one step at a time, with the browser's own validation on each step
  $$('form[data-wizard]').forEach(function (form) {
    var steps = $$('[data-step]', form); var marks = $$('.wizard-nav li', form); var at = 0;
    var bar = document.createElement('div'); bar.className = 'row between wizard-bar';
    var prev = document.createElement('button'); prev.type = 'button'; prev.className = 'btn quiet'; prev.textContent = 'Back';
    var next = document.createElement('button'); next.type = 'button'; next.className = 'btn primary'; next.textContent = 'Next';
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
  $$('form[data-clear-cache]').forEach(function (f) {
    f.addEventListener('submit', function () { if (window.caches) caches.keys().then(function (ks) { ks.forEach(function (k) { caches.delete(k); }); }); });
  });
})();
