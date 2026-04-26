/* =========================================================================
 * Premium 3D Graduation Cap with Syrian Independence Flag
 * ---------------------------------------------------------------------------
 * Enhancements over v1:
 *   - Higher-poly, bevelled mortarboard (looks like real felt over wood)
 *   - Realistic fabric with subtle sheen + velvety material
 *   - Truly dangling tassel strands (each strand individually animated)
 *   - Floating knowledge particles (pages, stars, formulae symbols)
 *   - Interactive: drag to rotate (inertia), hover glow, double-click to toss cap
 *   - Studio 3-point lighting + rim light in brand colors
 *   - Ground-contact shadow disc
 *   - Fabric flag with realistic multi-wave simulation
 * ======================================================================= */
(function () {
  if (typeof THREE === 'undefined') {
    console.warn('Three.js not loaded');
    return;
  }

  const container = document.getElementById('cap-container');
  if (!container) return;

  // ---- Brand colors (from university logo) ----
  const NAVY    = 0x002060;
  const NAVY_D  = 0x001848;
  const CRIMSON = 0xc00020;
  const GOLD    = 0xd4af37;
  const GOLD_L  = 0xf5cf5a;

  /* ======================================================
   * Scene / Camera / Renderer
   * ====================================================== */
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 10, 30); // subtle depth fade

  const camera = new THREE.PerspectiveCamera(
    38,
    container.clientWidth / container.clientHeight,
    0.1,
    100
  );
  camera.position.set(0, 1.4, 6.4);

  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  /* ======================================================
   * Lighting — studio 3-point + brand rim lights
   * ====================================================== */
  const ambient = new THREE.AmbientLight(0xffffff, 0.55);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
  keyLight.position.set(5, 7, 5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 20;
  keyLight.shadow.camera.left = -5;
  keyLight.shadow.camera.right = 5;
  keyLight.shadow.camera.top = 5;
  keyLight.shadow.camera.bottom = -5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xe6f0ff, 0.45);
  fillLight.position.set(-4, 3, 4);
  scene.add(fillLight);

  // Brand rim lights
  const crimsonRim = new THREE.PointLight(CRIMSON, 0.9, 12);
  crimsonRim.position.set(-3.5, 2.5, -2);
  scene.add(crimsonRim);

  const navyRim = new THREE.PointLight(NAVY, 0.7, 12);
  navyRim.position.set(3.5, 2.5, -2);
  scene.add(navyRim);

  const topSpot = new THREE.PointLight(GOLD_L, 0.5, 10);
  topSpot.position.set(0, 4.5, 3);
  scene.add(topSpot);

  /* ======================================================
   * Build Syrian Independence Flag Texture
   *   Bands: GREEN / WHITE / BLACK  + 3 red 5-point stars
   * ====================================================== */
  function buildFlagTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 680;
    const ctx = canvas.getContext('2d');

    // Bands
    ctx.fillStyle = '#1f8b4c';
    ctx.fillRect(0, 0, 1024, 226);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 226, 1024, 228);
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 454, 1024, 226);

    // Subtle fabric noise
    const img = ctx.getImageData(0, 0, 1024, 680);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 8;
      img.data[i]   = Math.max(0, Math.min(255, img.data[i]   + n));
      img.data[i+1] = Math.max(0, Math.min(255, img.data[i+1] + n));
      img.data[i+2] = Math.max(0, Math.min(255, img.data[i+2] + n));
    }
    ctx.putImageData(img, 0, 0);

    // 3 red stars on white band
    function drawStar(cx, cy, outer, inner, points) {
      ctx.beginPath();
      ctx.fillStyle = '#ce1126';
      ctx.shadowColor = 'rgba(0,0,0,0.15)';
      ctx.shadowBlur = 6;
      let rot = (Math.PI / 2) * 3;
      const step = Math.PI / points;
      ctx.moveTo(cx, cy - outer);
      for (let i = 0; i < points; i++) {
        let x = cx + Math.cos(rot) * outer;
        let y = cy + Math.sin(rot) * outer;
        ctx.lineTo(x, y);
        rot += step;
        x = cx + Math.cos(rot) * inner;
        y = cy + Math.sin(rot) * inner;
        ctx.lineTo(x, y);
        rot += step;
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    const starY = 340;
    drawStar(256, starY, 62, 28, 5);
    drawStar(512, starY, 62, 28, 5);
    drawStar(768, starY, 62, 28, 5);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 16;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /* ======================================================
   * Build Premium Graduation Cap
   * ====================================================== */
  const capGroup = new THREE.Group();

  // --- Mortarboard (top square) — bevelled rounded square ---
  function makeRoundedSquareShape(size, radius) {
    const s = size / 2, r = radius;
    const shape = new THREE.Shape();
    shape.moveTo(-s + r, -s);
    shape.lineTo( s - r, -s);
    shape.quadraticCurveTo( s, -s,  s, -s + r);
    shape.lineTo( s,  s - r);
    shape.quadraticCurveTo( s,  s,  s - r,  s);
    shape.lineTo(-s + r,  s);
    shape.quadraticCurveTo(-s,  s, -s,  s - r);
    shape.lineTo(-s, -s + r);
    shape.quadraticCurveTo(-s, -s, -s + r, -s);
    return shape;
  }

  const boardShape = makeRoundedSquareShape(3.4, 0.12);
  const boardGeom = new THREE.ExtrudeGeometry(boardShape, {
    depth: 0.18, bevelEnabled: true, bevelThickness: 0.03,
    bevelSize: 0.03, bevelSegments: 4, steps: 1,
  });
  boardGeom.rotateX(-Math.PI / 2);

  const feltMat = new THREE.MeshPhysicalMaterial({
    color: NAVY_D,
    roughness: 0.78,
    metalness: 0.05,
    clearcoat: 0.35,
    clearcoatRoughness: 0.6,
    sheen: 0.6,
    sheenColor: new THREE.Color(0x4060c0),
    sheenRoughness: 0.8,
  });
  const board = new THREE.Mesh(boardGeom, feltMat);
  board.position.y = 1.12;
  board.castShadow = true;
  board.receiveShadow = true;
  capGroup.add(board);

  // --- Headband (cap body) — torus-like cylinder ---
  const bandGeom = new THREE.CylinderGeometry(1.0, 1.12, 0.85, 64, 2, true);
  const bandMat = new THREE.MeshPhysicalMaterial({
    color: NAVY_D,
    roughness: 0.7,
    metalness: 0.06,
    sheen: 0.5,
    sheenColor: new THREE.Color(0x3050a0),
    side: THREE.DoubleSide,
  });
  const band = new THREE.Mesh(bandGeom, bandMat);
  band.position.y = 0.58;
  band.castShadow = true;
  capGroup.add(band);

  // Brand trim ribbon on headband (crimson strip)
  const trimGeom = new THREE.CylinderGeometry(1.005, 1.125, 0.07, 64, 1, true);
  const trimMat = new THREE.MeshStandardMaterial({
    color: CRIMSON, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide,
  });
  const trim = new THREE.Mesh(trimGeom, trimMat);
  trim.position.y = 0.23;
  capGroup.add(trim);

  // --- Inner lining (crimson interior) ---
  const liningGeom = new THREE.CylinderGeometry(0.98, 1.10, 0.82, 64, 1, true);
  const liningMat = new THREE.MeshStandardMaterial({
    color: 0x5a0010, roughness: 0.95, side: THREE.BackSide,
  });
  const lining = new THREE.Mesh(liningGeom, liningMat);
  lining.position.y = 0.58;
  capGroup.add(lining);

  // Inner bottom disc
  const innerBottom = new THREE.Mesh(
    new THREE.CircleGeometry(1.10, 48),
    new THREE.MeshStandardMaterial({ color: 0x1a0005, roughness: 0.9 })
  );
  innerBottom.rotation.x = -Math.PI / 2;
  innerBottom.position.y = 0.18;
  capGroup.add(innerBottom);

  // Connecting disc between band top and board bottom
  const topDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0, 1.0, 0.03, 48),
    feltMat
  );
  topDisc.position.y = 1.04;
  capGroup.add(topDisc);

  // --- Button on top (golden) ---
  const btnBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 0.06, 24),
    new THREE.MeshPhysicalMaterial({
      color: GOLD, metalness: 0.85, roughness: 0.22,
      clearcoat: 1, clearcoatRoughness: 0.08,
    })
  );
  btnBase.position.y = 1.32;
  btnBase.castShadow = true;
  capGroup.add(btnBase);

  const btnTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 24, 24),
    new THREE.MeshPhysicalMaterial({
      color: GOLD_L, metalness: 0.9, roughness: 0.15,
      clearcoat: 1, emissive: 0x3a2a00, emissiveIntensity: 0.3,
    })
  );
  btnTop.position.y = 1.39;
  capGroup.add(btnTop);

  /* ======================================================
   * Tassel — with many real dangling strands
   * ====================================================== */
  const tasselAnchor = new THREE.Vector3(1.3, 1.32, 0.2); // right corner of board

  // Gold cord curving from button to tassel anchor
  function buildCordGeometry() {
    const pts = [];
    const start = new THREE.Vector3(0, 1.38, 0);
    const end   = tasselAnchor.clone();
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const p = new THREE.Vector3().lerpVectors(start, end, t);
      // sag
      p.y -= Math.sin(t * Math.PI) * 0.18;
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 40, 0.022, 10, false);
  }
  const cordMat = new THREE.MeshStandardMaterial({
    color: GOLD, metalness: 0.65, roughness: 0.4,
  });
  const cord = new THREE.Mesh(buildCordGeometry(), cordMat);
  cord.castShadow = true;
  capGroup.add(cord);

  // Tassel hub (wrapped knot)
  const tasselGroup = new THREE.Group();
  tasselGroup.position.copy(tasselAnchor);

  const knot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.14, 0.18, 20),
    new THREE.MeshPhysicalMaterial({
      color: GOLD, metalness: 0.7, roughness: 0.35,
    })
  );
  knot.position.y = -0.1;
  tasselGroup.add(knot);

  // Individual strands - each with its own sway data
  const strands = [];
  const STRAND_COUNT = 26;
  const STRAND_LEN   = 0.7;
  const STRAND_SEGS  = 8;

  for (let s = 0; s < STRAND_COUNT; s++) {
    const ang = (s / STRAND_COUNT) * Math.PI * 2;
    const rx = Math.cos(ang) * 0.09;
    const rz = Math.sin(ang) * 0.09;

    const segs = [];
    const strandGroup = new THREE.Group();
    strandGroup.position.set(rx, -0.19, rz);
    // Random phase for nice natural variation
    const phase = Math.random() * Math.PI * 2;
    const freq  = 2.0 + Math.random() * 1.2;

    for (let i = 0; i < STRAND_SEGS; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.011, STRAND_LEN / STRAND_SEGS, 6),
        new THREE.MeshStandardMaterial({
          color: i < 1 ? GOLD : GOLD_L,
          roughness: 0.6, metalness: 0.3,
        })
      );
      seg.position.y = -((i + 0.5) * (STRAND_LEN / STRAND_SEGS));
      strandGroup.add(seg);
      segs.push(seg);
    }

    // Small bead at the bottom
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 8, 8),
      new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.7, roughness: 0.3 })
    );
    tip.position.y = -STRAND_LEN - 0.015;
    strandGroup.add(tip);

    tasselGroup.add(strandGroup);
    strands.push({ group: strandGroup, segs, phase, freq, baseX: rx, baseZ: rz });
  }

  capGroup.add(tasselGroup);

  /* ======================================================
   * Flag — fabric with pole
   * ====================================================== */
  const flagTex = buildFlagTexture();
  // Higher-poly flag mesh for smoother, fabric-like waves
  const flagGeom = new THREE.PlaneGeometry(2.4, 1.55, 120, 75);
  const flagMat = new THREE.MeshPhysicalMaterial({
    map: flagTex,
    side: THREE.DoubleSide,
    roughness: 0.72,         // more fabric-like (less glossy)
    metalness: 0.0,
    sheen: 0.8,              // cloth sheen
    sheenColor: new THREE.Color(0xffffff),
    sheenRoughness: 0.9,
    clearcoat: 0.15,
    clearcoatRoughness: 0.85,
  });
  const flag = new THREE.Mesh(flagGeom, flagMat);
  // Position ABOVE the cap, offset so pole hides at left edge
  flag.position.set(0.2, 2.55, 0);
  flag.castShadow = true;
  capGroup.add(flag);

  // Pole (wooden + gold cap)
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 2.4, 16),
    new THREE.MeshStandardMaterial({
      color: 0x6b3410, metalness: 0.55, roughness: 0.4,
    })
  );
  pole.position.set(-1.05, 2.4, 0);
  capGroup.add(pole);

  const poleCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 16, 16),
    new THREE.MeshPhysicalMaterial({
      color: GOLD_L, metalness: 0.9, roughness: 0.15, clearcoat: 1,
    })
  );
  poleCap.position.set(-1.05, 3.65, 0);
  capGroup.add(poleCap);

  // Store flag original vertices for wave animation
  const flagOriginal = [];
  const flagPos = flag.geometry.attributes.position;
  for (let i = 0; i < flagPos.count; i++) {
    flagOriginal.push({
      x: flagPos.getX(i), y: flagPos.getY(i), z: flagPos.getZ(i),
    });
  }

  scene.add(capGroup);

  /* ======================================================
   * Floating knowledge particles
   * ====================================================== */
  const particleGroup = new THREE.Group();
  const PARTICLE_COUNT = 20;
  const particles = [];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const size = 0.04 + Math.random() * 0.05;
    const colors = [GOLD_L, 0xffffff, CRIMSON, 0x88a4f0];
    const p = new THREE.Mesh(
      new THREE.IcosahedronGeometry(size, 0),
      new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        emissive: colors[i % colors.length],
        emissiveIntensity: 0.4,
        transparent: true, opacity: 0.85,
      })
    );
    const radius = 2.6 + Math.random() * 1.2;
    const angle  = (i / PARTICLE_COUNT) * Math.PI * 2 + Math.random() * 0.5;
    const height = (Math.random() - 0.5) * 3;
    p.position.set(
      Math.cos(angle) * radius, height, Math.sin(angle) * radius
    );
    particleGroup.add(p);
    particles.push({
      mesh: p, angle, radius, height,
      speed: 0.003 + Math.random() * 0.004,
      wobbleFreq: 1 + Math.random() * 2,
      wobblePhase: Math.random() * Math.PI * 2,
    });
  }
  scene.add(particleGroup);

  /* ======================================================
   * Ground contact shadow
   * ====================================================== */
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2, 40),
    new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: 0.22,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = -0.7;
  scene.add(shadowDisc);

  /* ======================================================
   * Interaction — ultra-smooth drag / parallax hover / celebration toss
   * ------------------------------------------------------
   * Design goals (v2 — smoother & more responsive):
   *   - Spring-damped rotation (critically-damped, no jitter, no overshoot)
   *   - Parallax cursor tracking that gently leads the user (feels alive)
   *   - Momentum scrolling on drag release (decays over ~1.2s)
   *   - Single-click: playful tilt pop   (quick emphasized wobble)
   *   - Double-click: celebration toss   (cap flies & spins once)
   *   - Touch-first: single-touch drag + two-finger pinch to scale
   *   - Scroll-wheel: gentle zoom in/out (clamped)
   * ==================================================== */
  let mouseX = 0, mouseY = 0;           // [-1, 1] normalized cursor within container
  let targetRotY = 0;                    // desired yaw
  let targetRotX = 0.14;                 // desired pitch (slight upward tilt by default)
  let isDragging = false;
  let dragStartX = 0, dragStartY = 0;
  let dragStartRotY = 0, dragStartRotX = 0;
  let velY = 0, velX = 0;                // current rotational velocity
  let isHovering = false;
  let tossTime = 0;                      // countdown for dbl-click celebration
  let popTime = 0;                       // countdown for single-click wobble
  let lastMoveT = performance.now();     // timestamp of last pointer movement (for velocity)
  let zoom = 1;                          // camera zoom multiplier (0.8 – 1.25)
  let targetZoom = 1;

  // Shared helper: compute normalized cursor inside the container
  function toLocal(clientX, clientY) {
    const r = container.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / r.width) * 2 - 1,
      y: ((clientY - r.top) / r.height) * 2 - 1,
    };
  }

  container.addEventListener('mousemove', (e) => {
    const p = toLocal(e.clientX, e.clientY);
    mouseX = p.x; mouseY = p.y;
    if (isDragging) {
      const now = performance.now();
      const dt = Math.max(8, now - lastMoveT); // ms (>=8 to avoid div/0)
      lastMoveT = now;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      const newY = dragStartRotY + dx * 0.009;                    // slightly less sensitive for smoother feel
      const newX = Math.max(-0.6, Math.min(0.9, dragStartRotX + dy * 0.009));
      // Track instantaneous velocity from the *delta* over dt for natural inertia
      velY = (newY - targetRotY) * (16 / dt); // normalized to ~60fps
      velX = (newX - targetRotX) * (16 / dt);
      targetRotY = newY;
      targetRotX = newX;
    } else if (isHovering) {
      // Silky parallax — non-linear easing (cubic) so near-centre moves feel micro, far moves feel wider
      const px = Math.sign(mouseX) * Math.pow(Math.abs(mouseX), 1.3);
      const py = Math.sign(mouseY) * Math.pow(Math.abs(mouseY), 1.3);
      targetRotY = px * 0.9;
      targetRotX = 0.14 + py * 0.32;
    }
  });

  container.addEventListener('mousedown', (e) => {
    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragStartRotY = targetRotY;
    dragStartRotX = targetRotX;
    lastMoveT = performance.now();
    container.style.cursor = 'grabbing';
  });
  window.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    container.style.cursor = 'grab';
  });

  container.addEventListener('mouseenter', () => {
    isHovering = true;
    container.style.cursor = 'grab';
  });
  container.addEventListener('mouseleave', () => {
    isHovering = false;
    if (!isDragging) {
      // Gently return to a neutral pose
      targetRotY = 0;
      targetRotX = 0.14;
    }
  });

  // Single-click: quick playful "pop" (brief emphasized wobble + slight scale)
  // — but don't trigger if this is part of a drag gesture.
  let downAt = 0, downX = 0, downY = 0;
  container.addEventListener('mousedown', (e) => { downAt = performance.now(); downX = e.clientX; downY = e.clientY; });
  container.addEventListener('click', (e) => {
    const dt = performance.now() - downAt;
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dt < 220 && dist < 5 && popTime <= 0 && tossTime <= 0) popTime = 0.55;
  });

  // Double-click: "toss the cap" celebration
  container.addEventListener('dblclick', () => {
    if (tossTime <= 0) tossTime = 1.1;
    popTime = 0; // cancel any pending pop
  });

  // Scroll-wheel zoom (smooth, clamped)
  container.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.06 : 0.06;
    targetZoom = Math.max(0.8, Math.min(1.25, targetZoom + delta));
  }, { passive: false });

  // ---- Touch (single-finger drag + two-finger pinch-zoom) ----
  let touchId = null;
  let pinchStartDist = 0;
  let pinchStartZoom = 1;

  container.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      // Start pinch
      const [a, b] = e.touches;
      pinchStartDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      pinchStartZoom = targetZoom;
      isDragging = false;
      return;
    }
    if (e.touches.length === 0) return;
    const t = e.touches[0];
    touchId = t.identifier;
    isDragging = true;
    dragStartX = t.clientX;
    dragStartY = t.clientY;
    dragStartRotY = targetRotY;
    dragStartRotX = targetRotX;
    lastMoveT = performance.now();
  }, { passive: true });

  container.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinchStartDist > 0) {
      const [a, b] = e.touches;
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      targetZoom = Math.max(0.8, Math.min(1.25, pinchStartZoom * (d / pinchStartDist)));
      return;
    }
    if (!isDragging) return;
    const t = Array.from(e.touches).find((x) => x.identifier === touchId);
    if (!t) return;
    const now = performance.now();
    const dt = Math.max(8, now - lastMoveT);
    lastMoveT = now;
    const dx = t.clientX - dragStartX;
    const dy = t.clientY - dragStartY;
    const newY = dragStartRotY + dx * 0.009;
    const newX = Math.max(-0.6, Math.min(0.9, dragStartRotX + dy * 0.009));
    velY = (newY - targetRotY) * (16 / dt);
    velX = (newX - targetRotX) * (16 / dt);
    targetRotY = newY;
    targetRotX = newX;
  }, { passive: true });

  container.addEventListener('touchend', () => {
    isDragging = false;
    touchId = null;
    pinchStartDist = 0;
  }, { passive: true });

  // Keyboard accessibility: arrows rotate, space = celebrate
  container.tabIndex = 0;
  container.addEventListener('keydown', (e) => {
    const step = 0.18;
    if (e.key === 'ArrowLeft')  { targetRotY -= step; velY = -step * 0.3; }
    if (e.key === 'ArrowRight') { targetRotY += step; velY =  step * 0.3; }
    if (e.key === 'ArrowUp')    { targetRotX = Math.max(-0.6, targetRotX - step * 0.5); }
    if (e.key === 'ArrowDown')  { targetRotX = Math.min( 0.9, targetRotX + step * 0.5); }
    if (e.key === ' ' || e.key === 'Enter') { if (tossTime <= 0) tossTime = 1.1; }
  });

  /* ======================================================
   * Animation loop — frame-rate independent, silky interpolation
   * ====================================================== */
  let time = 0;
  let lastFrameT = performance.now();

  // Currently-rendered (smoothed) rotations, distinct from target*
  let curRotY = 0, curRotX = 0.14, curRotZ = 0;
  let curZoom = 1;

  // Exponential smoothing that's frame-rate independent:
  //   factor = 1 - exp(-k * dt)   where dt is in seconds, k controls speed
  function damp(current, target, k, dt) {
    return current + (target - current) * (1 - Math.exp(-k * dt));
  }

  function animate() {
    requestAnimationFrame(animate);

    const now = performance.now();
    let dt = (now - lastFrameT) / 1000;            // seconds
    lastFrameT = now;
    if (dt > 0.05) dt = 0.05;                      // clamp after tab-switch pauses
    time += dt;

    // ---- Momentum / inertia (only when not actively dragging) ----
    if (!isDragging) {
      targetRotY += velY * dt * 60;               // velocity is per-frame-at-60fps
      targetRotX += velX * dt * 60;
      // Exponential decay — feels natural and silky
      const decay = Math.exp(-1.6 * dt);          // ~62% per second → ~2s settle
      velY *= decay;
      velX *= decay;
      if (Math.abs(velY) < 0.0004) velY = 0;
      if (Math.abs(velX) < 0.0004) velX = 0;
    }

    // ---- Spring-damped rotation (frame-rate independent) ----
    //   k ≈ 9 → silky but responsive  (tuned empirically)
    curRotY = damp(curRotY, targetRotY, 9.0, dt);
    curRotX = damp(curRotX, targetRotX, 9.0, dt);
    capGroup.rotation.y = curRotY;
    capGroup.rotation.x = curRotX;

    // ---- Idle ambient drift when user isn't interacting ----
    //   Very slow + mouse-driven so cap feels alive
    if (!isHovering && !isDragging && Math.abs(velY) < 0.002 && tossTime <= 0) {
      targetRotY += 0.12 * dt;                    // ~0.12 rad/s
    }

    // ---- Gentle floating breath (layered sines for organic motion) ----
    const breath  = Math.sin(time * 0.85) * 0.085 + Math.sin(time * 2.2) * 0.014;
    const driftX  = Math.cos(time * 0.55) * 0.04;
    capGroup.position.y = breath;
    capGroup.position.x = driftX;

    // ---- Click "pop" — emphasized quick wobble + bounce ----
    let popScale = 1;
    if (popTime > 0) {
      popTime -= dt;
      const t = Math.max(0, popTime);
      const phase = 1 - t / 0.55;                 // 0 → 1 over duration
      const env   = Math.sin(phase * Math.PI);    // sin-shaped envelope
      // Small playful z-wobble + scale pop + tiny jump
      curRotZ = env * 0.18 * Math.sin(phase * Math.PI * 3);
      popScale = 1 + env * 0.07;
      capGroup.position.y += env * 0.18;
    }

    // ---- Toss celebration (double-click) — cap flies up, spins, returns ----
    if (tossTime > 0) {
      tossTime -= dt;
      const t    = Math.max(0, tossTime);
      const phase = 1 - t / 1.1;                  // 0 → 1
      const env   = Math.sin(phase * Math.PI);    // smooth up-and-down
      capGroup.position.y += env * 1.6;
      curRotZ = env * 0.7 * Math.sin(phase * Math.PI * 2); // one full spin accent
      curRotX = damp(curRotX, 0.14 - env * 0.35, 9.0, dt); // slight nose-down while airborne
    } else if (popTime <= 0) {
      curRotZ *= Math.exp(-6 * dt);               // frictionless decay back to zero
    }
    capGroup.rotation.z = curRotZ;
    capGroup.scale.setScalar(popScale);

    // ---- Smooth zoom (mouse wheel / pinch) ----
    curZoom = damp(curZoom, targetZoom, 6.0, dt);
    camera.position.z = 6.4 / curZoom;

    // ---- Tassel strand animation (smoother cloth-like sway) ----
    // Primary slow sway + secondary fast breeze perturbation
    const tassSway = Math.sin(time * 1.1) * 0.14 + Math.sin(time * 3.3) * 0.03;
    const tassTilt = Math.cos(time * 0.85) * 0.09;
    tasselGroup.rotation.z = tassSway;
    tasselGroup.rotation.x = tassTilt;
    strands.forEach((s) => {
      // Each segment sways more than the one above (cumulative fabric effect)
      let cumZ = 0, cumX = 0;
      s.segs.forEach((seg, idx) => {
        const intensity = Math.pow((idx + 1) / STRAND_SEGS, 1.35);  // exponential growth = natural fabric
        // Low-freq primary wave + high-freq breeze
        const baseZ = Math.sin(time * s.freq + s.phase + idx * 0.35) * 0.06;
        const baseX = Math.cos(time * s.freq * 0.7 + s.phase + idx * 0.3) * 0.05;
        const breezeZ = Math.sin(time * 4.2 + s.phase * 1.7) * 0.02;
        const breezeX = Math.cos(time * 3.6 + s.phase * 1.3) * 0.015;
        cumZ += (baseZ + breezeZ) * intensity;
        cumX += (baseX + breezeX) * intensity;
        seg.rotation.z = cumZ;
        seg.rotation.x = cumX;
      });
    });

    // ---- Flag waving (realistic multi-layer cloth simulation) ----
    // Layered sinusoids at different freqs/amplitudes create realistic fabric
    const fpos = flag.geometry.attributes.position;
    for (let i = 0; i < fpos.count; i++) {
      const o = flagOriginal[i];
      // Strength grows with distance from pole (at x = -1.2) using smoother easing
      const rawFactor = Math.max(0, Math.min(1, (o.x + 1.2) / 2.4));
      const factor = rawFactor * rawFactor;  // quadratic easing — pole end is more anchored
      // Primary slow wave (main billow)
      const w1 = Math.sin(o.x * 2.4 + time * 2.2) * 0.11 * factor;
      // Secondary medium wave (ripples)
      const w2 = Math.cos(o.x * 4.1 - o.y * 1.8 + time * 3.1) * 0.05 * factor;
      // Tertiary high-freq wave (fine cloth texture)
      const w3 = Math.sin(o.x * 7.5 + o.y * 3.2 + time * 4.8) * 0.022 * factor;
      // Vertical flutter
      const wV = Math.sin(o.y * 3.0 + time * 2.6) * 0.035 * factor;
      fpos.setZ(i, o.z + w1 + w2 + w3 + wV);
      // slight Y displacement for extra realism (flag lifts a little)
      fpos.setY(i, o.y + Math.sin(o.x * 2.0 + time * 1.8) * 0.015 * factor);
    }
    fpos.needsUpdate = true;
    flag.geometry.computeVertexNormals();

    // ---- Particles orbit + wobble ----
    particles.forEach((p) => {
      p.angle += p.speed;
      const wob = Math.sin(time * p.wobbleFreq + p.wobblePhase) * 0.15;
      p.mesh.position.x = Math.cos(p.angle) * (p.radius + wob);
      p.mesh.position.z = Math.sin(p.angle) * (p.radius + wob);
      p.mesh.position.y = p.height + Math.sin(time * 0.8 + p.wobblePhase) * 0.25;
      p.mesh.rotation.x += 0.01;
      p.mesh.rotation.y += 0.015;
    });

    // ---- Dynamic rim light pulsing ----
    crimsonRim.intensity = 0.8 + Math.sin(time * 1.5) * 0.2;
    navyRim.intensity    = 0.6 + Math.cos(time * 1.5) * 0.2;

    renderer.render(scene, camera);
  }

  /* ======================================================
   * Resize
   * ====================================================== */
  function onResize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  // Helpful tooltip on load
  const hint = document.createElement('div');
  hint.textContent = '🖱️ اسحب للتدوير — انقر مرتين للاحتفال 🎓';
  hint.style.cssText = `
    position: absolute; bottom: 10px; left: 50%;
    transform: translateX(-50%); z-index: 5;
    background: rgba(255,255,255,0.15); backdrop-filter: blur(6px);
    color: white; font-size: 0.72rem; padding: 6px 12px;
    border-radius: 999px; border: 1px solid rgba(255,255,255,0.25);
    pointer-events: none; font-weight: 700;
    opacity: 0; transition: opacity 0.6s;
  `;
  container.appendChild(hint);
  setTimeout(() => { hint.style.opacity = '1'; }, 1000);
  setTimeout(() => { hint.style.opacity = '0'; }, 6000);

  animate();
})();
