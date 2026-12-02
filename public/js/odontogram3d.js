/* Self-contained interactive 3D Odontogram (WebGL1) for Svastha One.
   Zero third-party dependencies; works under strict CSP (script-src 'self').
   Tooth and gum meshes come from /models/teeth.bin, built by scripts/build-teeth.py. */
(function () {
  'use strict';

  var MODEL_URL = '/models/teeth.bin?v=1';
  var ENAMEL = [0.95, 0.93, 0.86];
  var ROOT = [0.86, 0.74, 0.55];
  var GUM = [0.90, 0.50, 0.53, 0.42];

  var COLORS = {
    healthy:    [0.95, 0.93, 0.86, 1.0],
    cavity:     [0.85, 0.47, 0.04, 1.0],
    filled:     [0.15, 0.39, 0.92, 1.0],
    crown:      [0.92, 0.70, 0.08, 1.0],
    rct_needed: [0.86, 0.15, 0.15, 1.0],
    rct_done:   [0.05, 0.58, 0.53, 1.0],
    fractured:  [0.92, 0.35, 0.05, 1.0],
    implant:    [0.45, 0.53, 0.62, 1.0],
    other:      [0.49, 0.23, 0.93, 1.0],
    missing:    [0.50, 0.60, 0.68, 0.44],
    extracted:  [0.50, 0.60, 0.68, 0.38]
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

  /* ---- Model file: "SVT1", header length, JSON header, binary vertex and index data ---- */
  var modelPromise = null;
  function loadModel() {
    if (!modelPromise) {
      modelPromise = fetch(MODEL_URL, { credentials: 'same-origin' }).then(function (res) {
        if (!res.ok) throw new Error('Tooth model request failed: ' + res.status);
        return res.arrayBuffer();
      }).then(function (buf) {
        if (new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== 'SVT1') throw new Error('Unknown tooth model format');
        var len = new DataView(buf).getUint32(4, true);
        var header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
        header.data = buf.slice(8 + len);
        return header;
      });
    }
    return modelPromise;
  }

  /* Implant fixture: a threaded screw standing in for the root, in the same vertex layout. */
  function buildImplant(scale) {
    var rows = 90, seg = 28, length = 11.5;
    var verts = (rows + 1) * seg + 1;
    var buf = new ArrayBuffer(verts * 12), view = new DataView(buf), idx = [];
    function put(i, x, y, z, nx, ny, nz) {
      var o = i * 12, l = Math.hypot(nx, ny, nz) || 1;
      view.setInt16(o, Math.round(x * scale), true);
      view.setInt16(o + 2, Math.round(y * scale), true);
      view.setInt16(o + 4, Math.round(z * scale), true);
      view.setUint8(o + 6, 0);
      view.setUint8(o + 7, 255);
      view.setInt8(o + 8, Math.round(nx / l * 127));
      view.setInt8(o + 9, Math.round(ny / l * 127));
      view.setInt8(o + 10, Math.round(nz / l * 127));
    }
    for (var r = 0; r <= rows; r++) {
      var t = r / rows, y = 1.2 - t * (length + 1.2);
      var thread = t > 0.16 ? Math.sin(t * Math.PI * 2 * 11) : 0;
      var radius = (2.1 - 0.9 * t * t) * (t > 0.96 ? 1 - (t - 0.96) * 12 : 1) + 0.28 * thread;
      var slope = t > 0.16 ? Math.cos(t * Math.PI * 2 * 11) * 0.8 : 0;
      for (var i = 0; i < seg; i++) {
        var a = i / seg * Math.PI * 2;
        put(r * seg + i, Math.cos(a) * radius, y, Math.sin(a) * radius, Math.cos(a), slope, Math.sin(a));
        if (r < rows) {
          var p = r * seg + i, q = r * seg + (i + 1) % seg;
          idx.push(p, q, q + seg, p, q + seg, p + seg);
        }
      }
    }
    var tip = verts - 1;
    put(tip, 0, -length, 0, 0, -1, 0);
    for (var k = 0; k < seg; k++) idx.push(rows * seg + k, rows * seg + (k + 1) % seg, tip);
    return { vertices: buf, indices: new Uint16Array(idx) };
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
      'attribute vec2 aInfo;', // x: crown enamel (1) or root (0), y: surface shade
      'uniform mat4 uProj;',
      'uniform mat4 uModel;',
      'uniform float uUnit;',
      'varying vec3 vNorm;',
      'varying vec3 vPos;',
      'varying vec2 vInfo;',
      'void main(){',
      '  vec4 wp = uModel * vec4(aPos * uUnit, 1.0);',
      '  vPos = wp.xyz;',
      '  vInfo = aInfo;',
      '  vNorm = mat3(uModel) * aNorm;',
      '  gl_Position = uProj * wp;',
      '}'
    ].join('\n');

    var FS = [
      'precision mediump float;',
      'varying vec3 vNorm;',
      'varying vec3 vPos;',
      'varying vec2 vInfo;',
      'uniform vec4 uColor;',     // crown colour and overall opacity
      'uniform vec3 uRootColor;',
      'uniform float uSelected;',
      'uniform float uHovered;',
      'uniform float uGloss;',
      'uniform float uCrownOnly;',
      'uniform float uPickMode;',
      'void main(){',
      '  if (uCrownOnly > 0.5 && vInfo.x < 0.5) discard;',
      '  if (uPickMode > 0.5) { gl_FragColor = uColor; return; }',
      '  vec3 n = normalize(vNorm);',
      '  vec3 view = normalize(-vPos);',
      '  vec3 l1 = normalize(vec3(0.45, 0.65, 0.65));',
      '  vec3 l2 = normalize(vec3(-0.75, -0.15, 0.45));',
      '  float diff = 0.36 + 0.07 * n.y + max(dot(n, l1), 0.0) * 0.42 + max(dot(n, l2), 0.0) * 0.14 + max(dot(n, view), 0.0) * 0.20;',
      '  float spec = pow(max(dot(n, normalize(l1 + view)), 0.0), 48.0) * 0.34 * uGloss * mix(0.3, 1.0, vInfo.x);',
      '  float rim = pow(1.0 - abs(dot(n, view)), 3.0);',
      '  vec3 base = mix(uRootColor, uColor.rgb, vInfo.x);',
      '  vec3 col = base * diff * mix(vec3(0.55, 0.45, 0.35), vec3(1.0), vInfo.y) + vec3(spec) + vec3(rim * 0.08);',
      '  if (uHovered > 0.5 && uSelected < 0.5) col = mix(col, vec3(1.0), 0.14 + rim * 0.14);',
      '  if (uSelected > 0.05) col = mix(col, vec3(0.11, 0.32, 0.88), clamp((0.36 + rim * 0.4) * uSelected, 0.0, 0.85)) + vec3(0.05 * uSelected);',
      '  gl_FragColor = vec4(col, min(1.0, uColor.a * (1.0 + rim * 1.2)));',
      '}'
    ].join('\n');

    var prog = createProgram(gl, VS, FS);
    var loc = {};
    ['aPos', 'aNorm', 'aInfo'].forEach(function (n) { loc[n] = gl.getAttribLocation(prog, n); });
    ['uProj', 'uModel', 'uUnit', 'uColor', 'uRootColor', 'uSelected', 'uHovered', 'uGloss', 'uCrownOnly', 'uPickMode']
      .forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });

    function uploadMesh(vertices, indices) {
      var vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      var ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      return { vb: vb, ib: ib, count: indices.length };
    }

    var items = [], gums = [], implant = null, unit = 1;
    var centres = { all: [0, 0, 0], upper: [0, 0, 0], lower: [0, 0, 0] };
    var radius = { all: 40, upper: 35, lower: 35 };

    function buildScene(model) {
      unit = 1 / model.scale;
      var cache = {};
      function mesh(name) {
        if (!cache[name]) {
          var m = model.meshes[name];
          cache[name] = uploadMesh(new Uint8Array(model.data, m.offset, m.verts * 12), new Uint16Array(model.data, m.indexOffset, m.indices));
        }
        return cache[name];
      }
      var screw = buildImplant(model.scale);
      implant = uploadMesh(screw.vertices, screw.indices);

      var layout = model.layouts[data.dentition] || model.layouts.adult;
      gums = ['upper', 'lower'].map(function (arch) { return { arch: arch, mesh: mesh(layout[arch].gum) }; });

      data.teeth.forEach(function (t, i) {
        var isGone = t.condition === 'missing' || t.condition === 'extracted';
        if (data.forPatient && isGone) return;
        var ref = String(t.isExtra ? t.anchorTooth : t.code);
        var q = Number(ref[0]);
        var isUpper = q === 1 || q === 2 || q === 5 || q === 6;
        var isRight = q === 1 || q === 4 || q === 5 || q === 8; // patient right -> negative X in viewer
        var arch = isUpper ? 'upper' : 'lower';
        var place = layout[arch].teeth[Number(ref[1]) - 1];
        if (!place) return;
        var side = isRight ? -1 : 1;
        var x = side * place.x, y = place.y, z = place.z, size = 1;
        if (t.isExtra) {
          // set the extra tooth just behind its neighbour so both stay visible
          x -= side * Math.sin(place.yaw) * 6.5;
          z -= Math.cos(place.yaw) * 6.5;
          y += isUpper ? -0.8 : 0.8;
          size = 0.75;
        }
        var m = mat4Translate(mat4Identity(), x, y, z);
        m = mat4RotateY(m, side * place.yaw);
        m = mat4RotateX(m, isUpper ? -place.lean : place.lean);
        // meshes are modelled with mesial towards +X and the crown towards +Y
        m = mat4Scale(m, -side * size, (isUpper ? -1 : 1) * size, size);
        items.push({
          id: i + 1,
          tooth: t,
          arch: arch,
          mesh: mesh(place.mesh),
          matrix: m,
          centre: [x, y, z],
          pickColor: [((i + 1) & 255) / 255, (((i + 1) >> 8) & 255) / 255, 0.5, 1.0]
        });
      });

      // frame each view on the crown positions, leaving room for the roots
      ['all', 'upper', 'lower'].forEach(function (key) {
        var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        ['upper', 'lower'].forEach(function (arch) {
          if (key !== 'all' && key !== arch) return;
          layout[arch].teeth.forEach(function (p) {
            [[p.x, p.y, p.z], [-p.x, p.y, p.z]].forEach(function (c) {
              for (var a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c[a]); hi[a] = Math.max(hi[a], c[a]); }
            });
          });
        });
        centres[key] = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
        var span = Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 2;
        radius[key] = span + (key === 'all' ? 11 : 7);
      });
    }

    // Picking framebuffer
    var pickFb = gl.createFramebuffer();
    var pickTex = gl.createTexture();
    var pickRb = gl.createRenderbuffer();
    var pickW = 0, pickH = 0;
    function resizePick(w, h) {
      pickW = w; pickH = h;
      gl.bindTexture(gl.TEXTURE_2D, pickTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, pickRb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, pickFb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pickTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, pickRb);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var rotX = 0.06, rotY = 0.0, zoom = 1, archView = 'all', showGums = true;
    var targetRotX = rotX, targetRotY = rotY, targetZoom = zoom;
    var velX = 0, velY = 0;
    var curCenter = [0, 0, 0], targetCenter = [0, 0, 0];
    var curRadius = 40, targetRadius = 40;
    var gumAlpha = GUM[3], targetGumAlpha = GUM[3];
    var selectedCode = root.getAttribute('data-selected') || null;
    var hoveredId = 0;
    var dirty = true, pickDirty = true, contextLost = false;
    var toggleBtn = root.querySelector('[data-odo-toggle]');
    var stage3d = root.querySelector('[data-odo-stage]');

    function markDirty() { dirty = true; pickDirty = true; }

    function syncViewButtons(activeView) {
      root.querySelectorAll('[data-odo-view]').forEach(function (b) {
        var on = activeView && b.getAttribute('data-odo-view') === activeView;
        b.classList.toggle('is-active', Boolean(on));
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var rect = canvas.getBoundingClientRect();
      var w = Math.max(200, Math.round(rect.width * dpr));
      var h = Math.max(180, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
        markDirty();
      }
      if (pickW !== w || pickH !== h) {
        resizePick(w, h);
        pickDirty = true;
      }
    }

    function drawMesh(m) {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
      gl.vertexAttribPointer(loc.aPos, 3, gl.SHORT, false, 12, 0);
      gl.vertexAttribPointer(loc.aInfo, 2, gl.UNSIGNED_BYTE, true, 12, 6);
      gl.vertexAttribPointer(loc.aNorm, 3, gl.BYTE, true, 12, 8);
      gl.enableVertexAttribArray(loc.aPos);
      gl.enableVertexAttribArray(loc.aInfo);
      gl.enableVertexAttribArray(loc.aNorm);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    }

    function mix(a, b, k) {
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }

    /* Crown findings tint the crown, root canal findings tint the roots. */
    function toothColours(condition) {
      var c = COLORS[condition] || COLORS.healthy;
      if (condition === 'healthy') return { crown: ENAMEL, root: ROOT, alpha: 1 };
      if (condition === 'rct_needed' || condition === 'rct_done') return { crown: mix(ENAMEL, c, 0.35), root: mix(ROOT, c, 0.9), alpha: 1 };
      if (condition === 'missing' || condition === 'extracted') return { crown: c, root: c.slice(0, 3), alpha: c[3] };
      return { crown: mix(ENAMEL, c, 0.82), root: ROOT, alpha: 1 };
    }

    function render(pickMode, now) {
      if (contextLost) return;
      resize();
      gl.bindFramebuffer(gl.FRAMEBUFFER, pickMode ? pickFb : null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      var fov = 0.5, aspect = canvas.width / canvas.height;
      var half = Math.tan(fov / 2) * Math.min(1, aspect / 1.15);
      var distance = curRadius / half * zoom;

      gl.useProgram(prog);
      gl.uniformMatrix4fv(loc.uProj, false, mat4Perspective(fov, aspect, Math.max(5, distance - 90), distance + 90));
      gl.uniform1f(loc.uUnit, unit);
      gl.uniform1f(loc.uPickMode, pickMode ? 1.0 : 0.0);

      var base = mat4Translate(mat4Identity(), 0, 0, -distance);
      base = mat4RotateX(base, rotX);
      base = mat4RotateY(base, rotY);
      base = mat4Translate(base, -curCenter[0], -curCenter[1], -curCenter[2]);

      var visible = items.filter(function (it) { return archView === 'all' || it.arch === archView; });
      var isGhost = function (it) {
        return !data.forPatient && (it.tooth.condition === 'missing' || it.tooth.condition === 'extracted');
      };
      var pulse = reducedMotion ? 1.0 : (0.9 + 0.25 * (0.5 + 0.5 * Math.sin((now || 0) * 0.0045)));

      function drawTooth(it) {
        var selected = it.tooth.code === selectedCode;
        var hovered = it.id === hoveredId;
        var col = toothColours(it.tooth.condition);
        var isImplant = it.tooth.condition === 'implant';
        gl.uniformMatrix4fv(loc.uModel, false, mat4Mul(base, it.matrix));
        gl.uniform1f(loc.uSelected, selected ? pulse : 0.0);
        gl.uniform1f(loc.uHovered, hovered ? 1.0 : 0.0);
        gl.uniform1f(loc.uGloss, isGhost(it) ? 0.0 : 1.0);
        gl.uniform1f(loc.uCrownOnly, isImplant ? 1.0 : 0.0);
        gl.uniform4fv(loc.uColor, pickMode ? it.pickColor : [col.crown[0], col.crown[1], col.crown[2], selected ? Math.max(col.alpha, 0.6) : col.alpha]);
        gl.uniform3fv(loc.uRootColor, col.root);
        drawMesh(it.mesh);
        if (isImplant) {
          var metal = COLORS.implant;
          gl.uniform1f(loc.uCrownOnly, 0.0);
          gl.uniform1f(loc.uGloss, 2.5);
          gl.uniform3fv(loc.uRootColor, [metal[0], metal[1], metal[2]]);
          drawMesh(implant);
        }
      }

      visible.forEach(function (it) { if (pickMode || !isGhost(it)) drawTooth(it); });

      if (!pickMode) {
        // translucent surfaces last, so roots stay visible through the gums
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        visible.forEach(function (it) { if (isGhost(it)) drawTooth(it); });
        if (gumAlpha > 0.005) {
          gl.enable(gl.CULL_FACE);
          gl.uniformMatrix4fv(loc.uModel, false, base);
          gl.uniform1f(loc.uSelected, 0.0);
          gl.uniform1f(loc.uHovered, 0.0);
          gl.uniform1f(loc.uGloss, 0.5);
          gl.uniform1f(loc.uCrownOnly, 0.0);
          gl.uniform4fv(loc.uColor, [GUM[0], GUM[1], GUM[2], gumAlpha]);
          gl.uniform3fv(loc.uRootColor, [GUM[0], GUM[1], GUM[2]]);
          gums.forEach(function (g) { if (archView === 'all' || g.arch === archView) drawMesh(g.mesh); });
          gl.disable(gl.CULL_FACE);
        }
        gl.depthMask(true);
      }

      if (pickMode) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        pickDirty = false;
      }
    }

    function stepValue(cur, target, factor) {
      var diff = target - cur;
      if (reducedMotion || Math.abs(diff) < 0.0008) return target;
      return cur + diff * factor;
    }

    var lastFrame = 0;
    function loop(now) {
      var dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016;
      lastFrame = now;
      var k = 1 - Math.exp(-12 * dt);

      if (!dragging && !reducedMotion && (Math.abs(velX) > 0.0001 || Math.abs(velY) > 0.0001)) {
        targetRotY += velY;
        targetRotX = clampRotX(targetRotX + velX);
        var damp = Math.exp(-7.5 * dt);
        velX *= damp;
        velY *= damp;
      }

      var prevRotX = rotX, prevRotY = rotY, prevZoom = zoom, prevRadius = curRadius, prevGum = gumAlpha;
      rotX = stepValue(rotX, targetRotX, k);
      rotY = stepValue(rotY, targetRotY, k);
      zoom = stepValue(zoom, targetZoom, k);
      curRadius = stepValue(curRadius, targetRadius, k);
      gumAlpha = stepValue(gumAlpha, targetGumAlpha, k);
      for (var a = 0; a < 3; a++) {
        if (Math.abs(targetCenter[a] - curCenter[a]) > 0.001) {
          curCenter[a] = stepValue(curCenter[a], targetCenter[a], k);
          dirty = true;
          pickDirty = true;
        }
      }

      if (rotX !== prevRotX || rotY !== prevRotY || zoom !== prevZoom || curRadius !== prevRadius) {
        dirty = true;
        pickDirty = true;
      }
      if (gumAlpha !== prevGum) dirty = true;
      if (selectedCode && !reducedMotion) dirty = true;

      if (dirty && (!stage3d || !stage3d.hidden)) {
        dirty = false;
        render(false, now);
      }
      requestAnimationFrame(loop);
    }

    var hint = root.querySelector('[data-odo-hint]');
    var hintText = hint ? hint.textContent : '';
    if (hint) hint.textContent = 'Loading 3D model…';
    var ready = false;
    loadModel().then(function (model) {
      buildScene(model);
      curCenter = centres.all.slice();
      targetCenter = centres.all.slice();
      curRadius = radius.all;
      targetRadius = radius.all;
      ready = true;
      markDirty();
      if (fallback && stage3d) {
        fallback.hidden = true;
        stage3d.hidden = false;
        if (toggleBtn) {
          toggleBtn.textContent = 'Show 2D chart';
          toggleBtn.setAttribute('aria-pressed', 'false');
        }
      }
      if (selectedCode) {
        var initial = items.find(function (it) { return it.tooth.code === selectedCode; });
        if (initial) selectTooth(initial.tooth, true);
      }
      if (hint) hint.textContent = hintText;
      requestAnimationFrame(loop);
    }).catch(function (err) {
      console.error(err);
      root.classList.add('no-webgl');
      if (fallback) fallback.hidden = false;
    });

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      contextLost = true;
      root.classList.add('no-webgl');
      if (fallback) fallback.hidden = false;
    });
    canvas.addEventListener('webglcontextrestored', function () {
      contextLost = false;
      root.classList.remove('no-webgl');
      if (fallback && stage3d && !stage3d.hidden) fallback.hidden = true;
      markDirty();
    });

    /* ---- Pointer orbit, pinch zoom, hover, and tap-to-select ---- */
    var pointers = new Map();
    var dragging = false, moved = 0, lastX = 0, lastY = 0, lastPinch = 0;

    function clampRotX(x) { return Math.max(-1.5708, Math.min(1.5708, x)); }
    function clampZoom(z) { return Math.max(0.45, Math.min(1.6, z)); }

    canvas.addEventListener('pointerdown', function (e) {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      velX = 0; velY = 0;
      if (pointers.size === 1) { dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; }
      else if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        lastPinch = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (pointers.has(e.pointerId)) {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 2) {
          var pts = Array.from(pointers.values());
          var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (lastPinch > 0) {
            targetZoom = clampZoom(targetZoom - (dist - lastPinch) * 0.003);
            zoom = targetZoom;
            markDirty();
          }
          lastPinch = dist;
          moved += 10;
          return;
        }
        if (!dragging) return;
        var dx = e.clientX - lastX, dy = e.clientY - lastY;
        moved += Math.hypot(dx, dy);
        var dYaw = dx * 0.009, dPitch = dy * 0.009;
        targetRotY += dYaw;
        targetRotX = clampRotX(targetRotX + dPitch);
        rotY = targetRotY;
        rotX = targetRotX;
        velY = Math.max(-0.08, Math.min(0.08, dYaw));
        velX = Math.max(-0.08, Math.min(0.08, dPitch));
        lastX = e.clientX; lastY = e.clientY;
        syncViewButtons(null);
        markDirty();
        return;
      }
      if (ready && e.pointerType !== 'touch') {
        var hid = pickIdAt(e.clientX, e.clientY);
        if (hid !== hoveredId) {
          hoveredId = hid;
          canvas.style.cursor = hid ? 'pointer' : 'grab';
          dirty = true;
        }
      }
    });

    canvas.addEventListener('pointerleave', function () {
      if (hoveredId !== 0) {
        hoveredId = 0;
        canvas.style.cursor = 'grab';
        dirty = true;
      }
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
      targetZoom = clampZoom(targetZoom + e.deltaY * 0.0008);
      dirty = true;
    }, { passive: false });

    canvas.addEventListener('dblclick', function (e) {
      var id = pickIdAt(e.clientX, e.clientY);
      if (id > 0) {
        var hit = items.find(function (it) { return it.id === id; });
        if (hit) {
          selectTooth(hit.tooth);
          targetZoom = 0.72;
          targetCenter = hit.centre.slice();
          dirty = true;
          return;
        }
      }
      setView('front');
    });

    canvas.addEventListener('keydown', function (e) {
      var handled = true;
      if (e.key === 'ArrowLeft') { targetRotY -= 0.14; syncViewButtons(null); }
      else if (e.key === 'ArrowRight') { targetRotY += 0.14; syncViewButtons(null); }
      else if (e.key === 'ArrowUp') { targetRotX = clampRotX(targetRotX - 0.12); syncViewButtons(null); }
      else if (e.key === 'ArrowDown') { targetRotX = clampRotX(targetRotX + 0.12); syncViewButtons(null); }
      else if (e.key === '+' || e.key === '=') { targetZoom = clampZoom(targetZoom - 0.12); }
      else if (e.key === '-') { targetZoom = clampZoom(targetZoom + 0.12); }
      else if (e.key === 'g' || e.key === 'G') { if (gumsBtn) gumsBtn.click(); }
      else if (e.key === 'r' || e.key === 'R') { setView('front'); }
      else { handled = false; }
      if (handled) { e.preventDefault(); dirty = true; }
    });

    function pickIdAt(clientX, clientY) {
      if (!ready || contextLost) return 0;
      if (pickDirty) render(true);
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return 0;
      var px = Math.round((clientX - rect.left) * canvas.width / rect.width);
      var py = Math.round((rect.bottom - clientY) * canvas.height / rect.height);
      if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return 0;
      var buf = new Uint8Array(4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, pickFb);
      gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return buf[0] + (buf[1] << 8);
    }

    function pickAt(clientX, clientY) {
      var id = pickIdAt(clientX, clientY);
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
        var tr = window.svTr || function (s) { return s; };
        var html = '<strong>' + tr('Tooth') + ' ' + escapeHtml(t.code) + (t.isExtra ? ' (' + escapeHtml(t.positionLabel || '') + ')' : '') + '</strong> · ' +
          '<span class="chip">' + escapeHtml(t.label) + '</span>';
        if (t.severity) html += ' <span class="small muted">(' + escapeHtml(t.severity) + ')</span>';
        if (t.patientNote) html += '<p style="margin:6px 0 0">' + escapeHtml(t.patientNote) + '</p>';
        else if (data.forPatient) html += '<p class="small muted" style="margin:6px 0 0">' + tr(t.condition === 'healthy' ? 'No issues recorded on this tooth.' : 'Your dentist recorded this condition.') + '</p>';
        if (!data.forPatient && t.notes) html += '<p class="small muted" style="margin:6px 0 0">' + tr('Clinical note:') + ' ' + escapeHtml(t.notes) + '</p>';
        if (!data.forPatient) {
          var editUrl = root.getAttribute('data-edit-base');
          if (editUrl) html += '<p style="margin:8px 0 0"><a class="btn sm primary" href="' + editUrl + '&tooth=' + encodeURIComponent(t.code) + '#tooth">' + tr('Edit tooth') + ' ' + escapeHtml(t.code) + '</a></p>';
        }
        infoEl.innerHTML = html;
        infoEl.hidden = false;
      }
    }

    function escapeHtml(s) {
      return String(s || '').replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function setView(v) {
      velX = 0; velY = 0;
      targetZoom = 1;
      archView = v === 'upper' || v === 'lower' ? v : 'all';
      targetCenter = centres[archView].slice();
      targetRadius = radius[archView];
      // upper and lower show one arch from its biting surface, front teeth drawn as on a chart
      if (v === 'front') { targetRotX = 0.06; targetRotY = 0; }
      else if (v === 'upper') { targetRotX = -1.5708; targetRotY = 0; }
      else if (v === 'lower') { targetRotX = 1.5708; targetRotY = 0; }
      else if (v === 'left') { targetRotX = 0.08; targetRotY = -1.35; }
      else if (v === 'right') { targetRotX = 0.08; targetRotY = 1.35; }
      syncViewButtons(v);
      markDirty();
    }

    // Camera preset buttons
    root.querySelectorAll('[data-odo-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setView(btn.getAttribute('data-odo-view'));
      });
    });

    var gumsBtn = root.querySelector('[data-odo-gums]');
    if (gumsBtn) {
      gumsBtn.addEventListener('click', function () {
        var tr = window.svTr || function (s) { return s; };
        showGums = !showGums;
        targetGumAlpha = showGums ? GUM[3] : 0.0;
        gumsBtn.setAttribute('aria-pressed', String(showGums));
        gumsBtn.textContent = tr(showGums ? 'Hide gums' : 'Show gums');
        dirty = true;
      });
    }

    // 3D / 2D toggle
    if (toggleBtn && stage3d && fallback) {
      toggleBtn.addEventListener('click', function () {
        var tr = window.svTr || function (s) { return s; };
        var show2d = fallback.hidden;
        fallback.hidden = !show2d;
        stage3d.hidden = show2d;
        toggleBtn.textContent = tr(show2d ? 'Show 3D model' : 'Show 2D chart');
        toggleBtn.setAttribute('aria-pressed', show2d ? 'true' : 'false');
        if (!show2d) markDirty();
      });
    }

    window.addEventListener('resize', markDirty);
  }

  document.querySelectorAll('[data-odontogram-3d]').forEach(initOdontogram3D);
})();
