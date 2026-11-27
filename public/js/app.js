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
        headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-Title': encodeURIComponent(form.title.value), 'X-Kind': form.kind.value, 'X-Shared': form.shared.checked ? '1' : '0' },
        body: file
      }).then(function (r) { return r.ok ? r.json() : r.text().then(function () { throw new Error('Upload failed. Use a PDF, JPG, PNG or WebP under 10 MB.'); }); })
        .then(function () { location.reload(); })
        .catch(function (err) { status.textContent = err.message; });
    });
  });

  // Queue board refreshes itself
  var board = document.querySelector('[data-refresh]');
  if (board) {
    var secs = Number(board.getAttribute('data-refresh')) || 30;
    setInterval(function () { if (!document.hidden && !document.querySelector('form :focus')) location.reload(); }, secs * 1000);
  }

  // Patient app: service worker and cache clearing on sign-out
  if (location.pathname.indexOf('/p') === 0 && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/p' }).catch(function () {});
  }
  $$('form[data-clear-cache]').forEach(function (f) {
    f.addEventListener('submit', function () { if (window.caches) caches.keys().then(function (ks) { ks.forEach(function (k) { caches.delete(k); }); }); });
  });
})();
