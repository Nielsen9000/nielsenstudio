/* ==========================================================================
   figure3d.js — the posable figure (the About "you work with me" moment)

   A second, deliberately restrained Three.js object: a little humanoid built
   procedurally from capsules + spheres (NO model file), in the SAME dark-metal
   + burnt-orange-rim material as the hero, so it reads as a sibling — not a
   different gimmick. Grab a hand, foot or the head and it follows your cursor;
   the rest of the body swings on its joints and springs back to a neutral
   stance when you let go (so it never collapses into an ugly heap).

   The motion is a tiny VERLET sim (points + distance constraints, ~15 joints) —
   no physics engine, no dependency. The pelvis is anchored so the figure stays
   put; every other joint is pulled gently back to its rest pose.

   Bounded like the hero: orthographic camera, one RAF loop paused off-screen via
   IntersectionObserver, capped DPR, a real teardown, and the same fallbacks —
   reduced motion, no-WebGL, small screens or a failed CDN load all skip it and
   leave the column empty (the layout collapses to one column in CSS).
   ========================================================================== */

/**
 * @param {{ reducedMotion: boolean }} opts
 */
export async function initFigure3D({ reducedMotion }) {
  const mount = document.querySelector("[data-figure-canvas]");
  if (!mount) return; // not on this page

  // Cheap fallbacks FIRST — never download Three on devices that won't use it.
  // No fallback art: the CSS collapses the About top to one column when the
  // canvas never mounts (mount stays without [data-ready]).
  if (reducedMotion || !hasWebGL()) return;
  if (window.matchMedia("(max-width: 58rem)").matches) return; // hidden on mobile

  // Lazy-init: don't import Three or build the scene during the hero experience.
  // Wait until the About section is approaching the viewport, then boot once.
  // (The mount itself is display:none until ready, so observe the visible
  // section, not the mount.)
  let booted = false;
  const boot = async () => {
    if (booted) return;
    booted = true;
    let THREE, RoomEnvironment;
    try {
      THREE = await import("three");
      ({ RoomEnvironment } = await import(
        "three/addons/environments/RoomEnvironment.js"
      ));
    } catch (err) {
      console.warn("Three.js failed to load — About figure skipped.", err);
      return;
    }
    try {
      startFigure(mount, THREE, RoomEnvironment);
    } catch (err) {
      console.warn("About figure failed to start — skipped.", err);
    }
  };

  const trigger = document.querySelector("#about") || mount;
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        boot();
      }
    },
    { rootMargin: "0px 0px 500px 0px" } // start ~half a screen early
  );
  io.observe(trigger);
}

/** Cheap WebGL capability probe (same contract as hero3d.js). */
function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

function startFigure(mount, THREE, RoomEnvironment) {
  // Mark ready FIRST so CSS gives the mount its real size (it's display:none —
  // and the two-column grid only engages — until [data-ready]). Reading
  // clientWidth below then forces a layout and returns the true dimensions,
  // instead of 0×0 (which would leave the canvas invisible).
  mount.setAttribute("data-ready", "");

  // Palette pulled live from CSS tokens so JS + CSS never drift (as in hero3d).
  const css = getComputedStyle(document.documentElement);
  const COLOR_ACCENT = new THREE.Color(read(css, "--accent", "#c8643c"));
  const COLOR_FILL = new THREE.Color(read(css, "--text", "#f4f2ec"));

  const sizes = { width: mount.clientWidth, height: mount.clientHeight };
  const MAX_DPR = 1.5;

  // --- Renderer ----------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true, // page background shows through — the column isn't a hard box
    powerPreference: "high-performance",
  });
  renderer.setSize(sizes.width, sizes.height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  mount.appendChild(renderer.domElement);
  renderer.domElement.setAttribute("aria-hidden", "true");

  // --- Scene, env, camera ------------------------------------------------
  const scene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  pmrem.dispose();

  // Orthographic: no perspective distortion on a plane-facing puppet, and the
  // cursor maps straight onto the z=0 sim plane. Frustum fits ~VIEW_H tall.
  const VIEW_H = 3.6;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  function frameCamera() {
    const aspect = sizes.width / sizes.height || 1;
    const halfH = VIEW_H / 2;
    const halfW = halfH * aspect;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  }
  frameCamera();

  // --- Lighting (mirrors the hero: cool key + burnt-orange rim/kicker) ----
  scene.add(new THREE.AmbientLight(COLOR_FILL, 0.4));
  const key = new THREE.DirectionalLight(COLOR_FILL, 2.4);
  key.position.set(-4, 4, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(COLOR_ACCENT, 7);
  rim.position.set(4, -1, -3); // raking orange edge toward the viewer
  scene.add(rim);
  const kicker = new THREE.DirectionalLight(COLOR_ACCENT, 2.4);
  kicker.position.set(-3, -2, 3);
  scene.add(kicker);

  // --- Shared material (same dark metal as the hero object) --------------
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#2a2a31"),
    metalness: 0.85,
    roughness: 0.4,
    envMapIntensity: 1.1,
  });

  // --- Skeleton ----------------------------------------------------------
  // Rest pose centred on the origin (head ~+1.5, feet ~-1.5). XY plane (z=0);
  // the 3D look comes from the capsule meshes + lighting, not 3D motion.
  const REST = {
    head: [0.0, 1.42],
    neck: [0.0, 1.04],
    chest: [0.0, 0.82],
    shoulderL: [-0.42, 0.86],
    shoulderR: [0.42, 0.86],
    elbowL: [-0.62, 0.28],
    elbowR: [0.62, 0.28],
    handL: [-0.72, -0.28],
    handR: [0.72, -0.28],
    pelvis: [0.0, -0.1],
    hipL: [-0.26, -0.16],
    hipR: [0.26, -0.16],
    kneeL: [-0.3, -0.78],
    kneeR: [0.3, -0.78],
    footL: [-0.32, -1.4],
    footR: [0.32, -1.4],
  };

  // Each joint: live pos + prev (verlet), its rest target, a radius, and whether
  // it's grabbable. The pelvis is the anchor (fixed) so the figure stays put.
  const joints = {};
  for (const [name, [x, y]] of Object.entries(REST)) {
    joints[name] = {
      name,
      pos: new THREE.Vector3(x, y, 0),
      prev: new THREE.Vector3(x, y, 0),
      rest: new THREE.Vector3(x, y, 0),
      anchor: name === "pelvis", // fixed in place
      pinned: false, // currently held by the cursor
    };
  }
  // Extremities + head read as the obvious "handles".
  const GRABBABLE = ["head", "handL", "handR", "footL", "footR", "elbowL", "elbowR", "kneeL", "kneeR"];

  // Bones = distance constraints (also what we render as capsules).
  const BONES = [
    ["head", "neck"], ["neck", "chest"], ["chest", "pelvis"],
    ["shoulderL", "shoulderR"], ["chest", "shoulderL"], ["chest", "shoulderR"],
    ["shoulderL", "elbowL"], ["elbowL", "handL"],
    ["shoulderR", "elbowR"], ["elbowR", "handR"],
    ["pelvis", "hipL"], ["pelvis", "hipR"], ["hipL", "hipR"],
    ["hipL", "kneeL"], ["kneeL", "footL"],
    ["hipR", "kneeR"], ["kneeR", "footR"],
  ];
  const bones = BONES.map(([a, b]) => ({
    a: joints[a],
    b: joints[b],
    length: joints[a].pos.distanceTo(joints[b].pos),
  }));

  // --- Meshes ------------------------------------------------------------
  const group = new THREE.Group();
  scene.add(group);

  // Joint spheres (head bigger; the rest small so capsule ends read as joints).
  const sphereGeo = new THREE.SphereGeometry(1, 20, 16);
  const jointMeshes = {};
  for (const name of Object.keys(joints)) {
    const r = name === "head" ? 0.26 : name === "pelvis" || name === "chest" ? 0.14 : 0.1;
    const m = new THREE.Mesh(sphereGeo, material);
    m.scale.setScalar(r);
    group.add(m);
    jointMeshes[name] = m;
  }

  // Bone capsules (unit cylinder along Y, scaled to length each frame).
  const boneGeo = new THREE.CylinderGeometry(0.075, 0.075, 1, 14, 1, false);
  const boneMeshes = bones.map(() => {
    const m = new THREE.Mesh(boneGeo, material);
    group.add(m);
    return m;
  });
  const UP = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const q = new THREE.Quaternion();

  function syncMeshes() {
    for (const name of Object.keys(joints)) {
      jointMeshes[name].position.copy(joints[name].pos);
    }
    bones.forEach((bone, i) => {
      const m = boneMeshes[i];
      dir.subVectors(bone.b.pos, bone.a.pos);
      const len = dir.length() || 1e-6;
      mid.addVectors(bone.a.pos, bone.b.pos).multiplyScalar(0.5);
      m.position.copy(mid);
      q.setFromUnitVectors(UP, dir.multiplyScalar(1 / len));
      m.quaternion.copy(q);
      m.scale.set(1, len, 1);
    });
  }

  // --- Pointer / grab ----------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const planeNormal = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  const cursor = new THREE.Vector3();
  let grabbed = null;
  // Parallax tilt state (tx/ty = cursor across the viewport; x/y = eased).
  const tilt = { tx: 0, ty: 0, x: 0, y: 0 };

  // Cursor → the figure's own (possibly tilted) plane, then into group-local
  // space — so grabbing stays accurate even as the parallax tilts the figure.
  function toLocal(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    planeNormal.set(0, 0, 1).applyQuaternion(group.quaternion);
    plane.setFromNormalAndCoplanarPoint(planeNormal, group.position);
    raycaster.ray.intersectPlane(plane, cursor);
    group.updateWorldMatrix(true, false);
    group.worldToLocal(cursor); // → the sim's local XY (z ≈ 0)
    return cursor;
  }

  function nearestGrabbable(p) {
    let best = null;
    let bestD = 0.55; // grab radius in world units
    for (const name of GRABBABLE) {
      const d = joints[name].pos.distanceTo(p);
      if (d < bestD) {
        bestD = d;
        best = joints[name];
      }
    }
    return best;
  }

  let hovering = false;
  function onPointerDown(e) {
    const p = toLocal(e.clientX, e.clientY);
    const j = nearestGrabbable(p);
    if (!j) return;
    grabbed = j;
    grabbed.pinned = true;
    mount.classList.add("is-grabbing");
    renderer.domElement.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  }
  function onPointerMove(e) {
    // Drive the parallax tilt from the cursor's position across the viewport
    // (same input the hero object uses).
    tilt.tx = e.clientX / window.innerWidth - 0.5;
    tilt.ty = e.clientY / window.innerHeight - 0.5;

    const p = toLocal(e.clientX, e.clientY);
    if (grabbed) {
      grabbed._target = grabbed._target || new THREE.Vector3();
      grabbed._target.set(p.x, p.y, 0);
    } else {
      // Hover affordance: cursor near a handle → grab cursor.
      const near = !!nearestGrabbable(p);
      if (near !== hovering) {
        hovering = near;
        mount.classList.toggle("is-grabbable", near);
      }
    }
  }
  function onPointerUp() {
    if (grabbed) {
      grabbed.pinned = false;
      grabbed._target = null;
      grabbed = null;
      mount.classList.remove("is-grabbing");
    }
  }
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp);

  // --- Verlet simulation -------------------------------------------------
  const DAMP = 0.9; // velocity damping (energy loss)
  const POSE = 0.045; // spring back toward the rest pose
  const GRAV = -0.0009; // gentle sag so limbs feel weighted
  const ITER = 12; // constraint relaxation passes
  let t = 0;

  function simulate(dt) {
    t += dt;

    // A barely-there idle sway so the figure feels alive at rest.
    const sway = Math.sin(t * 0.9) * 0.02;
    joints.head.rest.x = REST.head[0] + sway;
    joints.handL.rest.y = REST.handL[1] + Math.sin(t * 0.8) * 0.03;
    joints.handR.rest.y = REST.handR[1] + Math.sin(t * 0.8 + 1.4) * 0.03;

    for (const name in joints) {
      const j = joints[name];
      if (j.anchor) {
        j.pos.copy(j.rest);
        j.prev.copy(j.rest);
        continue;
      }
      if (j.pinned) {
        // Track velocity through the drag so releasing imparts a fling.
        if (j._target) {
          j.prev.copy(j.pos);
          j.pos.lerp(j._target, 0.5);
        }
        continue;
      }
      // Verlet integrate.
      const vx = (j.pos.x - j.prev.x) * DAMP;
      const vy = (j.pos.y - j.prev.y) * DAMP;
      j.prev.copy(j.pos);
      j.pos.x += vx;
      j.pos.y += vy + GRAV;
      // Spring toward rest pose (self-righting).
      j.pos.x += (j.rest.x - j.pos.x) * POSE;
      j.pos.y += (j.rest.y - j.pos.y) * POSE;
      j.pos.z = 0;
    }

    // Satisfy bone lengths.
    for (let k = 0; k < ITER; k++) {
      for (const bone of bones) {
        const a = bone.a;
        const b = bone.b;
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const diff = (d - bone.length) / d;
        const aFixed = a.anchor || a.pinned;
        const bFixed = b.anchor || b.pinned;
        if (aFixed && bFixed) continue;
        if (aFixed) {
          b.pos.x -= dx * diff;
          b.pos.y -= dy * diff;
        } else if (bFixed) {
          a.pos.x += dx * diff;
          a.pos.y += dy * diff;
        } else {
          a.pos.x += dx * diff * 0.5;
          a.pos.y += dy * diff * 0.5;
          b.pos.x -= dx * diff * 0.5;
          b.pos.y -= dy * diff * 0.5;
        }
      }
    }
  }

  // --- Loop (paused off-screen / on hidden tab) --------------------------
  let rafId = 0;
  let running = false;
  let lastTime = 0;
  let acc = 0; // accumulator for fixed-timestep substeps
  const STEP = 1 / 60;

  function tick(now) {
    rafId = requestAnimationFrame(tick);
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : STEP;
    lastTime = now;
    // Fixed timestep accumulator: the sim runs at the SAME real-time speed on a
    // 60Hz and a 144Hz display. Cap the catch-up so a long stall can't spiral.
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) {
      simulate(STEP);
      acc -= STEP;
      n++;
    }

    // Parallax tilt — the whole figure turns toward the cursor, echoing the
    // hero object's pointer parallax. Transform only; eased for weight.
    tilt.x += (tilt.tx - tilt.x) * 0.07;
    tilt.y += (tilt.ty - tilt.y) * 0.07;
    group.rotation.y = tilt.x * 1.1; // yaw toward cursor (~±31°)
    group.rotation.x = tilt.y * 0.42; // pitch

    syncMeshes();
    renderer.render(scene, camera);
  }
  function play() {
    if (running) return;
    running = true;
    rafId = requestAnimationFrame(tick);
  }
  function pause() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(rafId);
    lastTime = 0;
    acc = 0;
    if (!document.hidden) renderer.render(scene, camera);
  }

  // Paint the rest pose once up front, so the figure is already there the moment
  // it scrolls into view (the loop itself only runs while on-screen).
  syncMeshes();
  renderer.render(scene, camera);

  const io = new IntersectionObserver(
    ([entry]) => (entry.isIntersecting ? play() : pause()),
    { threshold: 0.05 }
  );
  io.observe(mount);

  function onVisibility() {
    if (document.hidden) pause();
    else if (isInViewport(mount)) play();
  }
  document.addEventListener("visibilitychange", onVisibility);

  // --- Resize ------------------------------------------------------------
  function onResize() {
    sizes.width = mount.clientWidth;
    sizes.height = mount.clientHeight;
    renderer.setSize(sizes.width, sizes.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
    frameCamera();
  }
  window.addEventListener("resize", onResize);

  // --- Context-loss safety net ------------------------------------------
  renderer.domElement.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault();
      pause();
      mount.removeAttribute("data-ready");
    },
    { once: true }
  );

  // --- Teardown (exposed for a future SPA-style transition) --------------
  function destroy() {
    pause();
    io.disconnect();
    renderer.domElement.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
    sphereGeo.dispose();
    boneGeo.dispose();
    material.dispose();
    envTexture.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }
  mount.__figureDestroy = destroy;
}

/* --- helpers ------------------------------------------------------------ */

function read(css, name, fallback) {
  const v = css.getPropertyValue(name).trim();
  return v || fallback;
}

function isInViewport(el) {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight;
}
