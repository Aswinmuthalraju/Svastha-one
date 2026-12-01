/* Self-contained interactive 3D Odontogram (WebGL1) for Svastha One.
   Zero third-party dependencies; works under strict CSP (script-src 'self'). */
(function () {
  'use strict';

  var COLORS = {
    healthy:    [0.96, 0.95, 0.91, 1.0],
    cavity:     [0.85, 0.47, 0.04, 1.0],
    filled:     [0.15, 0.39, 0.92, 1.0],
    crown:      [0.92, 0.70, 0.08, 1.0],
    rct_needed: [0.86, 0.15, 0.15, 1.0],
    rct_done:   [0.05, 0.58, 0.53, 1.0],
    fractured:  [0.92, 0.35, 0.05, 1.0],
    implant:    [0.45, 0.53, 0.62, 1.0],
    other:      [0.49, 0.23, 0.93, 1.0],
    missing:    [0.65, 0.72, 0.76, 0.24],
    extracted:  [0.65, 0.72, 0.76, 0.20]
  };

  /* ---- Minimal 4x4 matrix math ---- */
  function mat4Identity() {
    return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  }
  function mat4Mul(a, b) {
    var out = new Float32Array(16);
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) {
        out[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3];
      }
    }
    return out;
  }
  function mat4Perspective(fov, aspect, near, far) {
    var f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }
  function mat4Translate(m, x, y, z) {
    var t = mat4Identity(); t[12] = x; t[13] = y; t[14] = z;
    return mat4Mul(m, t);
  }
  function mat4RotateX(m, a) {
    var c = Math.cos(a), s = Math.sin(a), r = mat4Identity();
    r[5] = c; r[6] = s; r[9] = -s; r[10] = c;
    return mat4Mul(m, r);
  }
  function mat4RotateY(m, a) {
    var c = Math.cos(a), s = Math.sin(a), r = mat4Identity();
    r[0] = c; r[2] = -s; r[8] = s; r[10] = c;
    return mat4Mul(m, r);
  }
  function mat4Scale(m, x, y, z) {
    var s = mat4Identity(); s[0] = x; s[5] = y; s[10] = z;
    return mat4Mul(m, s);
  }

  /* ---- Procedural anatomical low-poly tooth mesh generator ---- */
  function buildToothMesh(kind) {
    // kind: 'incisor' | 'canine' | 'premolar' | 'molar'
    var rings = kind === 'molar' ? 12 : 10;
    var rx = kind === 'molar' ? 0.48 : kind === 'premolar' ? 0.36 : kind === 'canine' ? 0.33 : 0.32;
    var rz = kind === 'molar' ? 0.44 : kind === 'premolar' ? 0.35 : kind === 'canine' ? 0.32 : 0.24;
    var hCrown = kind === 'canine' ? 0.72 : kind === 'incisor' ? 0.68 : 0.56;
    var hRoot = kind === 'canine' ? 0.65 : 0.52;

    var layers = [
      { y: -hRoot, s: 0.16, pinchZ: 0.5 },
      { y: -hRoot * 0.45, s: 0.52, pinchZ: 0.75 },
      { y: 0.0, s: 0.85, pinchZ: 0.95 }, // cervical / gumline
      { y: hCrown * 0.45, s: 1.0, pinchZ: 1.0 },
      { y: hCrown * 0.88, s: kind === 'incisor' ? 0.86 : 0.92, pinchZ: kind === 'incisor' ? 0.42 : 0.88 },
      { y: hCrown, s: kind === 'incisor' ? 0.65 : 0.72, pinchZ: kind === 'incisor' ? 0.22 : 0.68 }
    ];

    var pos = [], norm = [], idx = [];
    for (var li = 0; li < layers.length; li++) {
      var L = layers[li];
      for (var ri = 0; ri < rings; ri++) {
        var ang = (ri / rings) * Math.PI * 2;
        var cx = Math.cos(ang), cz = Math.sin(ang);
        var cusp = 0;
        if (li === layers.length - 1) {
          if (kind === 'molar') cusp = 0.06 * Math.cos(ang * 4);
          else if (kind === 'premolar') cusp = 0.05 * Math.cos(ang * 2);
          else if (kind === 'canine') cusp = 0.08;
        }
        var vx = cx * rx * L.s;
        var vy = L.y + cusp;
        var vz = cz * rz * L.s * L.pinchZ;
        pos.push(vx, vy, vz);
        var nx = cx, ny = (li === 0 ? -0.6 : li === layers.length - 1 ? 0.55 : 0.1), nz = cz;
        var nl = Math.hypot(nx, ny, nz) || 1;
        norm.push(nx / nl, ny / nl, nz / nl);
      }
    }
    for (var li2 = 0; li2 < layers.length - 1; li2++) {
      for (var ri2 = 0; ri2 < rings; ri2++) {
        var a = li2 * rings + ri2;
        var b = li2 * rings + ((ri2 + 1) % rings);
        var c = (li2 + 1) * rings + ri2;
        var d = (li2 + 1) * rings + ((ri2 + 1) % rings);
        idx.push(a, b, d, a, d, c);
      }
    }
    // Top cap
    var topCenter = pos.length / 3;
    pos.push(0, hCrown + (kind === 'canine' ? 0.08 : -0.02), 0);
    norm.push(0, 1, 0);
    var topRing = (layers.length - 1) * rings;
    for (var ri3 = 0; ri3 < rings; ri3++) idx.push(topRing + ri3, topRing + ((ri3 + 1) % rings), topCenter);

    // Bottom cap
    var botCenter = pos.length / 3;
    pos.push(0, -hRoot - 0.04, 0);
    norm.push(0, -1, 0);
    for (var ri4 = 0; ri4 < rings; ri4++) idx.push((ri4 + 1) % rings, ri4, botCenter);

    return {
      positions: new Float32Array(pos),
      normals: new Float32Array(norm),
      indices: new Uint16Array(idx)
    };
  }

  function buildGumArchMesh(upper) {
    var segs = 28, tube = 8;
    var pos = [], norm = [], idx = [];
    for (var i = 0; i <= segs; i++) {
      var t = (i / segs) * Math.PI; // 0 .. PI
      var ax = Math.cos(t) * 3.35;
      var az = Math.sin(t) * 3.2 - 1.1;
      var ay = upper ? 0.85 : -0.85;
      var tx = -Math.sin(t), tz = Math.cos(t);
      var tl = Math.hypot(tx, tz) || 1;
      var nx0 = tz / tl, nz0 = -tx / tl;
      for (var j = 0; j < tube; j++) {
        var a = (j / tube) * Math.PI * 2;
        var ca = Math.cos(a) * 0.44, sa = Math.sin(a) * 0.34;
        pos.push(ax + nx0 * ca, ay + sa, az + nz0 * ca);
        norm.push(nx0 * Math.cos(a), Math.sin(a), nz0 * Math.cos(a));
      }
    }
    for (var i2 = 0; i2 < segs; i2++) {
      for (var j2 = 0; j2 < tube; j2++) {
        var a2 = i2 * tube + j2;
        var b2 = i2 * tube + ((j2 + 1) % tube);
        var c2 = (i2 + 1) * tube + j2;
        var d2 = (i2 + 1) * tube + ((j2 + 1) % tube);
        idx.push(a2, b2, d2, a2, d2, c2);
      }
    }
    return { positions: new Float32Array(pos), normals: new Float32Array(norm), indices: new Uint16Array(idx) };
  }

  function toothKind(code) {
    var n = Number(String(code).slice(-1));
    if (n === 1 || n === 2) return 'incisor';
    if (n === 3) return 'canine';
    if (n === 4 || n === 5) return 'premolar';
    return 'molar';
  }

  /* Compute 3D arch transform for any FDI tooth or extra tooth */
  function archPosition(code, dentition, anchorCode) {
    var ref = anchorCode || code;
    var q = Number(ref[0]);
    var idx = Number(ref[1]); // 1..8 (adult) or 1..5 (primary)
    var maxN = dentition === 'primary' ? 5 : 8;
    var isUpper = q === 1 || q === 2 || q === 5 || q === 6;
    var isRight = q === 1 || q === 4 || q === 5 || q === 8; // patient right -> negative X in viewer

    // Map tooth index 1..maxN to angle along U-arch
    var frac = (idx - 0.5) / maxN; // 0..1 from midline to posterior
    var theta = frac * 1.48; // radians from midline
    var xMag = Math.sin(theta) * 3.35;
    var z = Math.cos(theta) * 3.2 - 1.1;
    var x = isRight ? -xMag : xMag;
    var y = isUpper ? 0.52 : -0.52;
    var ry = isRight ? -theta : theta;

    if (anchorCode) {
      // Offset extra tooth slightly lingual/buccal & lateral so it sits visibly beside its anchor
      x += (isRight ? -0.22 : 0.22);
      z -= 0.42;
      y += isUpper ? 0.08 : -0.08;
    }
    return { x: x, y: y, z: z, ry: ry, isUpper: isUpper };
  }

  function compileShader(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function createProgram(gl, vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  function initOdontogram3D(root) {
    var dataEl = root.querySelector('script[data-odo-data]');
    if (!dataEl) return;
    var data;
    try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }

    var canvas = root.querySelector('canvas[data-odo-canvas]');
    var fallback = root.querySelector('[data-odo-fallback]');
    if (!canvas) return;

    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: false });
    if (!gl) {
      root.classList.add('no-webgl');
      if (fallback) fallback.hidden = false;
      return;
    }

    var VS = [
      'attribute vec3 aPos;',
      'attribute vec3 aNorm;',
      'uniform mat4 uProj;',
      'uniform mat4 uModel;',
      'varying vec3 vNorm;',
      'varying vec3 vPos;',
      'void main(){',
      '  vec4 wp = uModel * vec4(aPos, 1.0);',
      '  vPos = wp.xyz;',
      '  vNorm = mat3(uModel) * aNorm;',
      '  gl_Position = uProj * wp;',
      '}'
    ].join('\n');

    var FS = [
      'precision mediump float;',
      'varying vec3 vNorm;',
      'varying vec3 vPos;',
      'uniform vec4 uColor;',
      'uniform float uSelected;',
      'uniform float uPickMode;',
      'void main(){',
      '  if (uPickMode > 0.5) { gl_FragColor = uColor; return; }',
      '  vec3 n = normalize(vNorm);',
      '  vec3 l1 = normalize(vec3(0.4, 0.8, 0.9));',
      '  vec3 l2 = normalize(vec3(-0.6, -0.3, 0.5));',
      '  float diff = max(dot(n, l1), 0.0) * 0.72 + max(dot(n, l2), 0.0) * 0.25 + 0.30;',
      '  vec3 view = normalize(-vPos);',
      '  vec3 halfV = normalize(l1 + view);',
      '  float spec = pow(max(dot(n, halfV), 0.0), 28.0) * 0.28;',
      '  vec3 col = uColor.rgb * diff + vec3(spec);',
      '  if (uSelected > 0.5) col = mix(col, vec3(0.11, 0.27, 0.78), 0.35) + vec3(0.08);',
      '  gl_FragColor = vec4(col, uColor.a);',
      '}'
    ].join('\n');

    var prog = createProgram(gl, VS, FS);
    var loc = {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      aNorm: gl.getAttribLocation(prog, 'aNorm'),
      uProj: gl.getUniformLocation(prog, 'uProj'),
      uModel: gl.getUniformLocation(prog, 'uModel'),
      uColor: gl.getUniformLocation(prog, 'uColor'),
      uSelected: gl.getUniformLocation(prog, 'uSelected'),
      uPickMode: gl.getUniformLocation(prog, 'uPickMode')
    };

    function uploadMesh(m) {
      var vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, m.positions, gl.STATIC_DRAW);
      var nb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, nb);
      gl.bufferData(gl.ARRAY_BUFFER, m.normals, gl.STATIC_DRAW);
      var ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW);
      return { vb: vb, nb: nb, ib: ib, count: m.indices.length };
    }

    var meshes = {
      incisor: uploadMesh(buildToothMesh('incisor')),
      canine: uploadMesh(buildToothMesh('canine')),
      premolar: uploadMesh(buildToothMesh('premolar')),
      molar: uploadMesh(buildToothMesh('molar')),
      gumUpper: uploadMesh(buildGumArchMesh(true)),
      gumLower: uploadMesh(buildGumArchMesh(false))
    };

    // Build scene items
    var items = [];
    data.teeth.forEach(function (t, i) {
      var isHidden = data.forPatient && (t.condition === 'missing' || t.condition === 'extracted');
      if (isHidden) return;
      var p = archPosition(t.code, data.dentition, t.isExtra ? t.anchorTooth : null);
      var kind = toothKind(t.isExtra ? t.anchorTooth : t.code);
      items.push({
        id: i + 1,
        tooth: t,
        mesh: meshes[kind],
        pos: p,
        pickColor: [((i + 1) & 255) / 255, (((i + 1) >> 8) & 255) / 255, 0.5, 1.0]
      });
    });

    // Picking framebuffer
    var pickFb = gl.createFramebuffer();
    var pickTex = gl.createTexture();
    var pickRb = gl.createRenderbuffer();
    function resizePick(w, h) {
      gl.bindTexture(gl.TEXTURE_2D, pickTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindRenderbuffer(gl.RENDERBUFFER, pickRb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, pickFb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pickTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, pickRb);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    var rotX = 0.24, rotY = 0.0, zoom = 9.2;
    var selectedCode = root.getAttribute('data-selected') || null;
    var dirty = true;

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var rect = canvas.getBoundingClientRect();
      var w = Math.max(200, Math.round(rect.width * dpr));
      var h = Math.max(180, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
        resizePick(w, h);
        dirty = true;
      }
    }

    function drawMesh(m) {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(loc.aPos);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.nb);
      gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(loc.aNorm);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    }

    function sceneMatrix() {
      var m = mat4Identity();
      m = mat4Translate(m, 0, 0, -zoom);
      m = mat4RotateX(m, rotX);
      m = mat4RotateY(m, rotY);
      return m;
    }

    function render(pickMode) {
      resize();
      gl.bindFramebuffer(gl.FRAMEBUFFER, pickMode ? pickFb : null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.useProgram(prog);
      var proj = mat4Perspective(0.68, canvas.width / canvas.height, 0.5, 40);
      gl.uniformMatrix4fv(loc.uProj, false, proj);
      gl.uniform1f(loc.uPickMode, pickMode ? 1.0 : 0.0);

      var base = sceneMatrix();

      if (!pickMode) {
        // Draw gum arches
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniformMatrix4fv(loc.uModel, false, base);
        gl.uniform4fv(loc.uColor, [0.89, 0.58, 0.62, 0.72]);
        gl.uniform1f(loc.uSelected, 0.0);
        drawMesh(meshes.gumUpper);
        drawMesh(meshes.gumLower);
      } else {
        gl.disable(gl.BLEND);
      }

      // Draw opaque teeth first, then ghosted missing teeth
      var passes = pickMode ? [false, true] : [false, true];
      passes.forEach(function (ghostPass) {
        items.forEach(function (it) {
          var isGhost = !data.forPatient && (it.tooth.condition === 'missing' || it.tooth.condition === 'extracted');
          if (isGhost !== ghostPass) return;

          var m = mat4Translate(base, it.pos.x, it.pos.y, it.pos.z);
          m = mat4RotateY(m, it.pos.ry);
          if (it.pos.isUpper) m = mat4Scale(m, 1, -1, 1);

          gl.uniformMatrix4fv(loc.uModel, false, m);
          gl.uniform1f(loc.uSelected, it.tooth.code === selectedCode ? 1.0 : 0.0);
          var col = pickMode ? it.pickColor : (COLORS[it.tooth.condition] || COLORS.healthy);
          gl.uniform4fv(loc.uColor, col);
          if (!pickMode && isGhost) gl.depthMask(false);
          drawMesh(it.mesh);
          if (!pickMode && isGhost) gl.depthMask(true);
        });
      });

      if (pickMode) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function loop() {
      if (dirty) { dirty = false; render(false); }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    /* ---- Pointer orbit, pinch zoom, and tap-to-select ---- */
    var pointers = new Map();
    var dragging = false, moved = 0, lastX = 0, lastY = 0, lastPinch = 0;

    canvas.addEventListener('pointerdown', function (e) {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) { dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; }
      else if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        lastPinch = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinch > 0) {
          zoom = Math.max(5.5, Math.min(14.5, zoom - (dist - lastPinch) * 0.025));
          dirty = true;
        }
        lastPinch = dist;
        moved += 10;
        return;
      }
      if (!dragging) return;
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      moved += Math.hypot(dx, dy);
      rotY += dx * 0.009;
      rotX = Math.max(-1.25, Math.min(1.25, rotX + dy * 0.009));
      lastX = e.clientX; lastY = e.clientY;
      dirty = true;
    });

    function endPointer(e) {
      var wasSingle = pointers.size === 1 && dragging && moved < 6;
      pointers.delete(e.pointerId);
      if (pointers.size === 0) dragging = false;
      if (wasSingle && e.type === 'pointerup') pickAt(e.clientX, e.clientY);
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoom = Math.max(5.5, Math.min(14.5, zoom + e.deltaY * 0.006));
      dirty = true;
    }, { passive: false });

    function pickAt(clientX, clientY) {
      render(true);
      var rect = canvas.getBoundingClientRect();
      var px = Math.round((clientX - rect.left) * canvas.width / rect.width);
      var py = Math.round((rect.bottom - clientY) * canvas.height / rect.height);
      var buf = new Uint8Array(4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, pickFb);
      gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      var id = buf[0] + (buf[1] << 8);
      if (id > 0) {
        var hit = items.find(function (it) { return it.id === id; });
        if (hit) selectTooth(hit.tooth);
      }
    }

    var infoEl = root.querySelector('[data-odo-info]');
    function selectTooth(t) {
      selectedCode = t.code;
      dirty = true;

      // Sync 2D chart highlight
      root.querySelectorAll('.tooth.picked').forEach(function (el) { el.classList.remove('picked'); });
      var el2d = root.querySelector('.tooth[data-code="' + t.code + '"]');
      if (el2d) el2d.classList.add('picked');

      if (infoEl) {
        var html = '<strong>Tooth ' + escapeHtml(t.code) + (t.isExtra ? ' (Extra · ' + escapeHtml(t.positionLabel || '') + ')' : '') + '</strong> · ' +
          '<span class="chip">' + escapeHtml(t.label) + '</span>';
        if (t.severity) html += ' <span class="small muted">(' + escapeHtml(t.severity) + ')</span>';
        if (t.patientNote) html += '<p style="margin:6px 0 0">' + escapeHtml(t.patientNote) + '</p>';
        else if (data.forPatient) html += '<p class="small muted" style="margin:6px 0 0">' + (t.condition === 'healthy' ? 'No issues recorded on this tooth.' : 'Your dentist recorded this condition.') + '</p>';
        if (!data.forPatient && t.notes) html += '<p class="small muted" style="margin:6px 0 0">Clinical note: ' + escapeHtml(t.notes) + '</p>';
        if (!data.forPatient) {
          var editUrl = root.getAttribute('data-edit-base');
          if (editUrl) html += '<p style="margin:8px 0 0"><a class="btn sm primary" href="' + editUrl + '&tooth=' + encodeURIComponent(t.code) + '#tooth">Edit tooth ' + escapeHtml(t.code) + '</a></p>';
        }
        infoEl.innerHTML = html;
        infoEl.hidden = false;
      }

      // If dentist form exists on page, update tooth select/hidden field if present
      var formTooth = document.querySelector('#tooth input[name="tooth"]');
      if (formTooth && !data.forPatient) {
        // Navigate only if user clicks Edit link, or if there is a live selector
      }
    }

    function escapeHtml(s) {
      return String(s || '').replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    // Camera preset buttons
    root.querySelectorAll('[data-odo-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = btn.getAttribute('data-odo-view');
        if (v === 'front') { rotX = 0.12; rotY = 0; zoom = 9.2; }
        else if (v === 'upper') { rotX = 0.95; rotY = 0; zoom = 9.6; }
        else if (v === 'lower') { rotX = -0.95; rotY = 0; zoom = 9.6; }
        else if (v === 'left') { rotX = 0.15; rotY = -1.05; zoom = 9.4; }
        else if (v === 'right') { rotX = 0.15; rotY = 1.05; zoom = 9.4; }
        dirty = true;
      });
    });

    // 3D / 2D toggle
    var toggleBtn = root.querySelector('[data-odo-toggle]');
    var stage3d = root.querySelector('[data-odo-stage]');
    if (toggleBtn && stage3d && fallback) {
      toggleBtn.addEventListener('click', function () {
        var show2d = !fallback.hidden;
        fallback.hidden = show2d;
        stage3d.hidden = !show2d;
        toggleBtn.textContent = show2d ? 'Show 2D chart' : 'Show 3D model';
        if (show2d) dirty = true;
      });
    }

    window.addEventListener('resize', function () { dirty = true; });
  }

  document.querySelectorAll('[data-odontogram-3d]').forEach(initOdontogram3D);
})();
