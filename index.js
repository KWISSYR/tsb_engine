/* =============================================================================
 *  TSB-STYLE ANIME COMBAT ENGINE  -  Bloxd.io World Code
 *  M1 combos, directional blocking, M2 guard-break, 3-bounce ragdoll launches,
 *  block-colored dust, temporary impact craters.
 *
 *  Plain script: NO import/export anywhere, so it pastes straight into the
 *  single-file F8 editor. Hooks (tick, onPlayerJoin, ...) are top-level
 *  function declarations, which is what Bloxd looks for.
 *
 *  SECTIONS: 1 Config | 2 State | 3 Helpers | 4 VFX/Animation | 5 Physics
 *            6 Combat | 7 World hooks
 * ========================================================================== */

/* ============================== 1. CONFIG ================================= */
// Builds an AnimationSchema: nodes = { NodeName: [[timeFraction, [rx, ry, rz]], ...] }
function anim(ms, nodes) {
  const nodeAnimations = {};
  for (const n in nodes) {
    nodeAnimations[n] = { timeline: nodes[n].map(function (k) { return { timeFraction: k[0], rotation: k[1] }; }) };
  }
  return { animationDurationMs: ms, loop: false, nodeAnimations: nodeAnimations };
}

const CONFIG = {
  debug: true,                 // chat shows "[TSB]" messages so you can see the hooks fire; set false once it works

  // --- M1 combo ---
  comboWindowTicks: 24,        // max gap between hits to keep a combo alive
  m1Damage: 4,
  m1HitstunTicks: 6,
  m1AnimTicks: 7,
  m1DashImpulse: 6,            // attacker micro-dash (api.applyImpulse); tune to taste
  m1PullDistance: 1.7,         // victim is magnetised to this distance in front of attacker
  m1PullGain: 4,               // velocity per block of error
  m1PullMax: 6,
  finisherAnimTicks: 14,

  // --- M2 heavy ---
  m2CooldownTicks: 80,
  m2Damage: 14,
  m2Range: 4.5,
  m2ConeDot: 0.6,              // cos(half-angle); 0.6 ~ 53 degrees
  m2WindupAnimTicks: 10,

  // --- Launch / ragdoll ---
  maxBounces: 3,
  launchHorizontal: 15,
  launchVertical: 11,
  bounceRestitution: 0.6,
  bounceFriction: 0.75,
  minBounceVy: 1.5,            // below this the bounce is skipped and they just land
  bounceCooldownTicks: 3,
  launchGraceTicks: 4,         // ignore ground checks right after launch
  launchMaxTicks: 120,         // hard safety cap (6 s)
  settleTicks: 3,

  // --- Blocking ---
  blockDamageMultiplier: 0.2,
  blockDotThreshold: 0.3,      // dot(defFacing, atk->def) must be <= -threshold
  blockMaxSpeed: 2.0,          // horizontal speed cap while blocking
  shieldRingIntervalTicks: 10,
  evasiveCooldownTicks: 60,    // jump while blocking = backstep
  evasiveSpeed: 14,

  // --- Guard break ---
  guardBreakStunTicks: 50,

  // --- Craters ---
  craterRadius: 2,
  craterMinImpact: 6,          // |vy| needed on the first bounce to dent the ground
  craterRestoreTicks: 200,
  craterBlock: "Cobblestone",
  maxCraterQueue: 2000,
  unbreakable: ["Air", "Bedrock", "Barrier", "Water", "Lava", "Cobblestone"],

  // --- Poses: Bloxd only has 7: standing, sitting, zombie, gliding, driving, sleeping, riding.
  // Each slot is a candidate list (first accepted wins); [] = leave the pose alone.
  poses: {
    default:  ["standing"],
    m1a:      ["zombie"],        // arms forward
    m1b:      ["zombie"],
    m1c:      ["zombie"],
    finisher: ["gliding"],       // arms-spread lunge
    m2Windup: ["zombie"],
    block:    [],                // no pose: the player's own crouch is the guard stance
    ragdoll:  ["sleeping"],
    stun:     ["sitting"],
  },

  // --- Custom keyframe animations (api.animateEntity). Rotations are radians per node.
  // Nodes: TorsoNode, HeadMesh, ArmRightMesh, ArmLeftMesh, LegLeftMesh, LegRightMesh.
  // Axis/sign directions may need flipping in-game (e.g. -1.7 -> 1.7). Set customAnims:false to disable.
  customAnims: true,
  anims: {
    m1a: anim(350, {
      ArmRightMesh: [[0, [0, 0, 0]], [0.3, [-1.7, 0, 0]], [1, [0, 0, 0]]],
      TorsoNode:    [[0, [0, 0, 0]], [0.3, [0, -0.35, 0]], [1, [0, 0, 0]]],
    }),
    m1b: anim(350, {
      ArmLeftMesh: [[0, [0, 0, 0]], [0.3, [-1.7, 0, 0]], [1, [0, 0, 0]]],
      TorsoNode:   [[0, [0, 0, 0]], [0.3, [0, 0.35, 0]], [1, [0, 0, 0]]],
    }),
    m1c: anim(400, {
      ArmRightMesh: [[0, [0, 0, 0]], [0.35, [-1.4, 0, -0.9]], [1, [0, 0, 0]]],
      TorsoNode:    [[0, [0, 0, 0]], [0.35, [0, -0.6, 0]], [1, [0, 0, 0]]],
    }),
    finisher: anim(600, {
      ArmRightMesh: [[0, [0, 0, 0]], [0.3, [0.9, 0, 0]], [0.55, [-2.1, 0, 0]], [1, [0, 0, 0]]],
      ArmLeftMesh:  [[0, [0, 0, 0]], [0.3, [0.9, 0, 0]], [0.55, [-2.1, 0, 0]], [1, [0, 0, 0]]],
      TorsoNode:    [[0, [0, 0, 0]], [0.3, [-0.2, 0, 0]], [0.55, [0.5, 0, 0]], [1, [0, 0, 0]]],
    }),
    m2Windup: anim(500, {
      ArmRightMesh: [[0, [0, 0, 0]], [0.5, [-3.0, 0, 0]], [0.7, [-0.4, 0, 0]], [1, [0, 0, 0]]],
      ArmLeftMesh:  [[0, [0, 0, 0]], [0.5, [-3.0, 0, 0]], [0.7, [-0.4, 0, 0]], [1, [0, 0, 0]]],
      TorsoNode:    [[0, [0, 0, 0]], [0.5, [-0.3, 0, 0]], [0.7, [0.5, 0, 0]], [1, [0, 0, 0]]],
    }),
    stun: anim(2500, {                       // keep ~ guardBreakStunTicks * 50 ms
      HeadMesh:     [[0, [0, 0, 0]], [0.1, [0.6, 0, 0]], [0.9, [0.6, 0, 0]], [1, [0, 0, 0]]],
      ArmRightMesh: [[0, [0, 0, 0]], [0.1, [0.4, 0, 0.2]], [0.9, [0.4, 0, 0.2]], [1, [0, 0, 0]]],
      ArmLeftMesh:  [[0, [0, 0, 0]], [0.1, [0.4, 0, -0.2]], [0.9, [0.4, 0, -0.2]], [1, [0, 0, 0]]],
      TorsoNode:    [[0, [0, 0, 0]], [0.1, [0.3, 0, 0]], [0.9, [0.3, 0, 0]], [1, [0, 0, 0]]],
    }),
  },

  // --- Audio / textures (swap if your server uses different names) ---
  sounds: { hit: "hitHurt", block: "anvil", guardBreak: "glassBreak", launch: "hitHurt", bounce: "thud" },
  tex: { dust: "square_particle", spark: "critical_hit", shield: "square_particle", dizzy: "square_particle" },
};

/* =============================== 2. STATE ================================= */
const players = new Map();        // playerId -> per-player state
const runtime = {
  tick: 0,
  pending: new Map(),                    // playerId -> { due, vel:[x|null,y|null,z|null] }
  craterQueue: [],                       // FIFO of { due, x, y, z, name }
  badPoses: new Set(),
};

function createPlayerState() {
  return {
    comboCount: 0,
    lastHitTick: -9999,
    comboTarget: null,
    isBlocking: false,
    guardBreakTicks: 0,
    isLaunched: false,
    ragdollBouncesLeft: 0,
    animTimerTicks: 0,
    animKey: "default",
    poseKey: "default",
    currentPose: "standing",
    evasiveCooldownTicks: 0,
    // internals
    m2CooldownTicks: 0,
    hitstunTicks: 0,
    launchTicks: 0,
    bounceCooldown: 0,
    settledTicks: 0,
    craterDone: false,
    suppressKbUntil: -1,
    prevVel: [0, 0, 0],
  };
}

function getState(id) {
  let st = players.get(id);
  if (!st) { st = createPlayerState(); players.set(id, st); }
  return st;
}

/* ============================== 3. HELPERS ================================ */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.sqrt(dot(a, a));
function norm(a) { const l = len(a); return l < 1e-6 ? [0, 0, 0] : [a[0] / l, a[1] / l, a[2] / l]; }
function hNorm(a) { const l = Math.sqrt(a[0] * a[0] + a[2] * a[2]); return l < 1e-6 ? [0, 0, 1] : [a[0] / l, 0, a[2] / l]; }
const pick = (v, fallback) => (v === null || v === undefined ? fallback : v);

function log(msg) { if (CONFIG.debug) { try { api.log("[TSB] " + msg); } catch (e) { /* ignore */ } } }
function say(id, msg) {
  if (!CONFIG.debug) return;
  try { if (id === null) api.broadcastMessage("[TSB] " + msg); else api.sendMessage(id, "[TSB] " + msg); } catch (e) { /* ignore */ }
}
function flash(id, text, color, ms) {
  try { api.sendFlyingMiddleMessage(id, [{ str: text, style: { color: color, fontWeight: "bold" } }], ms || 700); } catch (e) { /* ignore */ }
}
const errorSeen = {};
function reportError(where, e) {
  const t = runtime.tick;
  if (errorSeen[where] !== undefined && t - errorSeen[where] < 100) return;   // rate-limit
  errorSeen[where] = t;
  try { api.broadcastMessage("[TSB] error in " + where + ": " + (e && e.message ? e.message : e)); } catch (x) { /* ignore */ }
}

function facingDir(id) {
  try {
    const f = api.getPlayerFacingInfo(id);
    if (f && f.dir) return [f.dir[0], f.dir[1], f.dir[2]];
  } catch (e) { /* player gone */ }
  return [0, 0, 1];
}

function isFrontalBlock(defenderId, attackerId) {
  const toDef = norm(sub(api.getPosition(defenderId), api.getPosition(attackerId)));
  return dot(facingDir(defenderId), toDef) <= -CONFIG.blockDotThreshold;
}

function isSolid(blockName) {
  return !!blockName && blockName !== "Air" && blockName !== "Water" && blockName !== "Lava";
}

function blockUnder(pos) {
  return api.getBlock(Math.floor(pos[0]), Math.floor(pos[1] - 0.2), Math.floor(pos[2]));
}

function queueVelocity(id, vel, delay) {
  runtime.pending.set(id, { due: runtime.tick + (delay || 1), vel });
}

/* ========================== 4. VFX / ANIMATIONS =========================== */
function getBlockDustColor(blockName) {
  const n = String(blockName || "").toLowerCase();
  if (n.indexOf("snow") >= 0 || n.indexOf("ice") >= 0) return [245, 248, 255];
  if (n.indexOf("sand") >= 0) return [225, 205, 150];
  if (n.indexOf("dirt") >= 0 || n.indexOf("grass") >= 0 || n.indexOf("mud") >= 0) return [110, 80, 50];
  if (n.indexOf("cobble") >= 0) return [130, 130, 130];
  if (n.indexOf("stone") >= 0 || n.indexOf("rock") >= 0 || n.indexOf("brick") >= 0) return [165, 165, 165];
  if (n.indexOf("wood") >= 0 || n.indexOf("plank") >= 0 || n.indexOf("log") >= 0) return [140, 100, 60];
  return [135, 125, 115];
}

// playParticleEffect is validated strictly: texture, life/emit/size, gravity, colorGradients,
// velocityGradients AND blendMode are all required. fx() fills in the last two. If a call is
// still rejected it degrades (plain white gradient -> texture "square_particle"); the level
// that works is remembered per texture.
const fxLevel = {};
const fxWarned = {};
function fx(opts) {
  const tex = opts.texture;
  let level = fxLevel[tex] || 0;
  for (; level <= 2; level++) {
    const o = Object.assign({ velocityGradients: [{ timeFraction: 0, factor: 1, factor2: 1 }], blendMode: 1 }, opts);
    if (level >= 1) o.colorGradients = [{ timeFraction: 0, minColor: [255, 255, 255, 1], maxColor: [255, 255, 255, 1] }];
    if (level >= 2) o.texture = "square_particle";
    try {
      api.playParticleEffect(o);
      if (level > (fxLevel[tex] || 0)) fxLevel[tex] = level;
      return;
    } catch (e) {
      const k = tex + ":" + level;
      if (!fxWarned[k]) {
        fxWarned[k] = true;
        log("particle level " + level + " rejected for '" + tex + "': " + String(e).slice(0, 140));
        say(null, "particle level " + level + " rejected for '" + tex + "' (using simpler fallback)");
      }
    }
  }
}

function sfx(id, name, vol, rate) {
  try { api.playSound(id, name, vol, rate); } catch (e) { /* bad sound name */ }
}

// Bloxd particle colors: rgb 0-255, alpha 0-1 (per the API docs' own example).
function fade(rgb, a0) {
  return [
    { timeFraction: 0, minColor: [rgb[0], rgb[1], rgb[2], a0], maxColor: [rgb[0], rgb[1], rgb[2], a0] },
    { timeFraction: 1, minColor: [rgb[0], rgb[1], rgb[2], 0], maxColor: [rgb[0], rgb[1], rgb[2], 0] },
  ];
}

function spawnDust(x, y, z, blockName, intensity) {
  const rgb = getBlockDustColor(blockName);
  const count = Math.max(4, Math.min(14, Math.round(intensity)));
  // radial burst: 6 outward cones around the impact point
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cx = Math.cos(a), cz = Math.sin(a);
    fx({
      texture: CONFIG.tex.dust,
      pos1: [x - 0.2, y, z - 0.2], pos2: [x + 0.2, y + 0.1, z + 0.2],
      dir1: [cx * 0.6 - 0.4, 1.2, cz * 0.6 - 0.4],
      dir2: [cx * 1.4 + 0.4, 2.8, cz * 1.4 + 0.4],
      minLifeTime: 0.4, maxLifeTime: 0.9,
      minEmitPower: 1.5, maxEmitPower: 3.5,
      minSize: 0.12, maxSize: 0.3,
      manualEmitCount: count,
      gravity: [0, -12, 0],
      colorGradients: fade(rgb, 1),
    });
  }
}

function spawnSparks(pos, up) {
  fx({
    texture: CONFIG.tex.spark,
    pos1: [pos[0] - 0.3, pos[1] + (up || 1.1), pos[2] - 0.3],
    pos2: [pos[0] + 0.3, pos[1] + (up || 1.1) + 0.3, pos[2] + 0.3],
    dir1: [-1, 0.5, -1], dir2: [1, 1.5, 1],
    minLifeTime: 0.2, maxLifeTime: 0.5,
    minEmitPower: 2, maxEmitPower: 5,
    minSize: 0.15, maxSize: 0.35,
    manualEmitCount: 12,
    gravity: [0, -6, 0],
    colorGradients: fade([255, 230, 120], 1),
  });
}

function spawnShieldRing(pos) {
  const r = 0.85, y = pos[1] + 1.0;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = pos[0] + Math.cos(a) * r, pz = pos[2] + Math.sin(a) * r;
    fx({
      texture: CONFIG.tex.shield,
      pos1: [px, y, pz], pos2: [px, y + 0.1, pz],
      dir1: [-0.05, 0.05, -0.05], dir2: [0.05, 0.15, 0.05],
      minLifeTime: 0.25, maxLifeTime: 0.4,
      minEmitPower: 0.1, maxEmitPower: 0.3,
      minSize: 0.1, maxSize: 0.18,
      manualEmitCount: 1,
      gravity: [0, 0, 0],
      colorGradients: fade([90, 170, 255], 0.9),
    });
  }
}

function spawnDizzy(pos) {
  fx({
    texture: CONFIG.tex.dizzy,
    pos1: [pos[0] - 0.35, pos[1] + 2.1, pos[2] - 0.35],
    pos2: [pos[0] + 0.35, pos[1] + 2.3, pos[2] + 0.35],
    dir1: [-0.5, 0.2, -0.5], dir2: [0.5, 0.6, 0.5],
    minLifeTime: 0.4, maxLifeTime: 0.7,
    minEmitPower: 0.3, maxEmitPower: 0.8,
    minSize: 0.1, maxSize: 0.2,
    manualEmitCount: 5,
    gravity: [0, -1, 0],
    colorGradients: fade([255, 235, 80], 1),
  });
}

function spawnShatter(pos) {
  fx({
    texture: CONFIG.tex.spark,
    pos1: [pos[0] - 0.4, pos[1] + 0.8, pos[2] - 0.4],
    pos2: [pos[0] + 0.4, pos[1] + 1.6, pos[2] + 0.4],
    dir1: [-3, 0.5, -3], dir2: [3, 3, 3],
    minLifeTime: 0.4, maxLifeTime: 0.9,
    minEmitPower: 3, maxEmitPower: 7,
    minSize: 0.15, maxSize: 0.4,
    manualEmitCount: 40,
    gravity: [0, -10, 0],
    colorGradients: fade([170, 225, 255], 1),
  });
}

/* ---- pose resolver: one place decides the pose every tick ---- */
function applyPose(id, st, key) {
  st.poseKey = key;
  const candidates = CONFIG.poses[key] || CONFIG.poses.default;
  for (let i = 0; i < candidates.length; i++) {
    const name = candidates[i];
    if (runtime.badPoses.has(name)) continue;
    try {
      api.setPlayerPose(id, name);
      st.currentPose = name;
      return;
    } catch (e) {
      runtime.badPoses.add(name);
      log("pose rejected: " + name);
    }
  }
}

let customAnimBroken = false;
function playCustomAnim(id, key) {
  if (!CONFIG.customAnims || customAnimBroken) return;
  const schema = CONFIG.anims[key];
  if (!schema) return;
  try { api.animateEntity(id, schema); }
  catch (e) { customAnimBroken = true; reportError("animateEntity", e); }   // falls back to poses only
}

function playAnim(id, st, key, ticks) {
  st.animKey = key;
  st.animTimerTicks = ticks;
  playCustomAnim(id, key);
}

function desiredPoseKey(st) {
  if (st.guardBreakTicks > 0) return "stun";
  if (st.isLaunched) return "ragdoll";
  if (st.isBlocking) return "block";
  if (st.animTimerTicks > 0) return st.animKey;
  return "default";
}

/* ======================= 5. PHYSICS / BOUNCES / CRATERS =================== */
function launchPlayer(victimId, attackerId, impactStrength) {
  const v = getState(victimId);
  const dir = hNorm(facingDir(attackerId));
  const s = impactStrength || 1;
  v.isLaunched = true;
  v.ragdollBouncesLeft = CONFIG.maxBounces;
  v.launchTicks = 0;
  v.bounceCooldown = 0;
  v.settledTicks = 0;
  v.craterDone = false;
  v.isBlocking = false;
  v.hitstunTicks = 0;
  const vel = [dir[0] * CONFIG.launchHorizontal * s, CONFIG.launchVertical * s, dir[2] * CONFIG.launchHorizontal * s];
  v.prevVel = vel.slice();
  // applied next tick so it lands AFTER vanilla knockback and overrides it
  queueVelocity(victimId, vel, 1);
  sfx(victimId, CONFIG.sounds.launch, 1, 0.8);
  sfx(attackerId, CONFIG.sounds.launch, 1, 0.8);
}

function endLaunch(id, st) {
  st.isLaunched = false;
  st.ragdollBouncesLeft = 0;
  st.launchTicks = 0;
  st.settledTicks = 0;
  const pos = api.getPosition(id);
  const under = blockUnder(pos);
  if (isSolid(under)) spawnDust(pos[0], Math.floor(pos[1] - 0.2) + 1, pos[2], under, 5);
}

function makeCrater(cx, gy, cz) {
  const r = CONFIG.craterRadius;
  const due = runtime.tick + CONFIG.craterRestoreTicks;
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      if (dx * dx + dz * dz > r * r) continue;
      if (runtime.craterQueue.length >= CONFIG.maxCraterQueue) return;
      const x = cx + dx, z = cz + dz;
      const name = api.getBlock(x, gy, z);
      if (!isSolid(name) || CONFIG.unbreakable.indexOf(name) >= 0) continue;
      if (isSolid(api.getBlock(x, gy + 1, z))) continue;   // only exposed surface blocks
      api.setBlock(x, gy, z, CONFIG.craterBlock);
      runtime.craterQueue.push({ due, x, y: gy, z, name });
    }
  }
}

function processCraterQueue() {
  const q = runtime.craterQueue;
  while (q.length && q[0].due <= runtime.tick) {
    const c = q.shift();
    // don't clobber anything a player changed in the meantime
    if (api.getBlock(c.x, c.y, c.z) === CONFIG.craterBlock) api.setBlock(c.x, c.y, c.z, c.name);
  }
}

function stepLaunched(id, st) {
  const pos = api.getPosition(id);
  const vel = api.getVelocity(id);
  st.launchTicks++;

  if (st.launchTicks > CONFIG.launchMaxTicks) { endLaunch(id, st); st.prevVel = vel; return; }

  const under = blockUnder(pos);
  const grounded = isSolid(under) && st.launchTicks > CONFIG.launchGraceTicks;
  // the physics engine zeroes vy on contact before we read it, so use the faster of now/last tick
  const impactVy = Math.min(vel[1], st.prevVel[1]);

  if (grounded && impactVy < -2 && st.bounceCooldown <= 0) {
    const bounceVy = Math.abs(impactVy) * CONFIG.bounceRestitution;
    if (st.ragdollBouncesLeft > 0 && bounceVy >= CONFIG.minBounceVy) {
      const hx = st.prevVel[0] * CONFIG.bounceFriction;
      const hz = st.prevVel[2] * CONFIG.bounceFriction;
      api.setVelocity(id, hx, bounceVy, hz);
      st.ragdollBouncesLeft--;
      st.bounceCooldown = CONFIG.bounceCooldownTicks;
      st.settledTicks = 0;
      const gy = Math.floor(pos[1] - 0.2);
      spawnDust(pos[0], gy + 1, pos[2], under, Math.abs(impactVy));
      sfx(id, CONFIG.sounds.bounce, 1, 0.9);
      if (!st.craterDone && -impactVy >= CONFIG.craterMinImpact) {
        st.craterDone = true;
        makeCrater(Math.floor(pos[0]), gy, Math.floor(pos[2]));
      }
      st.prevVel = [hx, bounceVy, hz];
      return;
    }
    endLaunch(id, st);                       // bounces used up (or too weak): land and reset
  } else if (grounded && Math.abs(vel[1]) < 0.3) {
    if (++st.settledTicks >= CONFIG.settleTicks) endLaunch(id, st);   // slid to rest
  } else {
    st.settledTicks = 0;
  }
  st.prevVel = vel;
}

/* ================================ 6. COMBAT =============================== */
function guardBreak(attackerId, victimId) {
  const v = getState(victimId);
  v.isBlocking = false;
  v.guardBreakTicks = CONFIG.guardBreakStunTicks;
  v.comboCount = 0;
  api.setVelocity(victimId, 0, 0, 0);
  queueVelocity(victimId, [0, null, 0], 1);   // also beats vanilla knockback
  const pos = api.getPosition(victimId);
  spawnShatter(pos);
  playCustomAnim(victimId, "stun");
  sfx(victimId, CONFIG.sounds.guardBreak, 1, 1);
  sfx(attackerId, CONFIG.sounds.guardBreak, 1, 1);
  flash(victimId, "GUARD BROKEN!", "#ff4040", 1500);
  flash(attackerId, "GUARD BROKEN!", "#ffd24a", 1500);
}

function applyBlockedHit(attackerId, victimId, damage) {
  const v = getState(victimId);
  const a = getState(attackerId);
  a.comboCount = 0;
  queueVelocity(victimId, [0, null, 0], 1);   // negate knockback
  spawnSparks(api.getPosition(victimId), 1.1);
  sfx(victimId, CONFIG.sounds.block, 1, 1.2);
  sfx(attackerId, CONFIG.sounds.block, 1, 1.2);
  v.hitstunTicks = 0;
  return damage * CONFIG.blockDamageMultiplier;
}

function m1Pull(attackerId, victimId) {
  const aPos = api.getPosition(attackerId);
  const vPos = api.getPosition(victimId);
  const d = hNorm(facingDir(attackerId));
  const target = [aPos[0] + d[0] * CONFIG.m1PullDistance, 0, aPos[2] + d[2] * CONFIG.m1PullDistance];
  let ex = target[0] - vPos[0], ez = target[2] - vPos[2];
  let vx = ex * CONFIG.m1PullGain, vz = ez * CONFIG.m1PullGain;
  const m = Math.sqrt(vx * vx + vz * vz);
  if (m > CONFIG.m1PullMax) { vx *= CONFIG.m1PullMax / m; vz *= CONFIG.m1PullMax / m; }
  queueVelocity(victimId, [vx, null, vz], 1);
}

// Returns a number (damage override) or "preventDamage", per Bloxd's callback contract.
function handleM1(attackerId, victimId, damage) {
  const a = getState(attackerId);
  const v = getState(victimId);

  if (a.guardBreakTicks > 0 || a.isLaunched) return "preventDamage";   // stunned/ragdolled players can't swing

  if (v.isBlocking && isFrontalBlock(victimId, attackerId)) {
    return applyBlockedHit(attackerId, victimId, damage);
  }

  if (v.isLaunched) { v.suppressKbUntil = runtime.tick + 2; return damage; }   // juggle hit: no combo progress

  if (runtime.tick - a.lastHitTick > CONFIG.comboWindowTicks || a.comboTarget !== victimId) a.comboCount = 0;
  a.comboCount++;
  a.lastHitTick = runtime.tick;
  a.comboTarget = victimId;
  v.suppressKbUntil = runtime.tick + 2;
  sfx(attackerId, CONFIG.sounds.hit, 1, 1 + a.comboCount * 0.08);
  spawnSparks(api.getPosition(victimId), 1.1);            // visible feedback on every hit
  flash(attackerId, "M1 x" + a.comboCount, "#ffd24a", 600);
  say(attackerId, "M1 hit " + a.comboCount + "/4");

  if (a.comboCount >= 4) {
    a.comboCount = 0;
    playAnim(attackerId, a, "finisher", CONFIG.finisherAnimTicks);
    launchPlayer(victimId, attackerId, 1);
    spawnSparks(api.getPosition(victimId), 1.1);
    return damage * 1.5;
  }

  const key = a.comboCount === 1 ? "m1a" : a.comboCount === 2 ? "m1b" : "m1c";
  playAnim(attackerId, a, key, CONFIG.m1AnimTicks);
  v.hitstunTicks = CONFIG.m1HitstunTicks;
  const d = hNorm(facingDir(attackerId));
  api.applyImpulse(attackerId, d[0] * CONFIG.m1DashImpulse, 0, d[2] * CONFIG.m1DashImpulse);
  m1Pull(attackerId, victimId);
  return CONFIG.m1Damage > 0 ? Math.max(damage, CONFIG.m1Damage) : damage;
}

function handleM2(attackerId) {
  const a = getState(attackerId);
  if (a.m2CooldownTicks > 0 || a.guardBreakTicks > 0 || a.isLaunched) return;
  a.m2CooldownTicks = CONFIG.m2CooldownTicks;
  a.isBlocking = false;
  playAnim(attackerId, a, "m2Windup", CONFIG.m2WindupAnimTicks);

  const aPos = api.getPosition(attackerId);
  const facing = norm(facingDir(attackerId));
  const ids = api.getPlayerIds();
  for (let i = 0; i < ids.length; i++) {
    const vid = ids[i];
    if (vid === attackerId) continue;
    const vPos = api.getPosition(vid);
    const to = sub(vPos, aPos);
    to[1] += 0.9;                                    // aim at torso, not feet
    const dist = len(to);
    if (dist > CONFIG.m2Range || dist < 1e-3) continue;
    if (dot(facing, norm(to)) < CONFIG.m2ConeDot) continue;

    const v = getState(vid);
    if (v.isBlocking && isFrontalBlock(vid, attackerId)) {
      guardBreak(attackerId, vid);
    } else {
      api.applyHealthChange(vid, -CONFIG.m2Damage, attackerId);
      v.suppressKbUntil = runtime.tick + 2;
      launchPlayer(vid, attackerId, 1.15);
      spawnSparks(vPos, 1.1);
    }
  }
}

function tryEvasive(id, st) {
  if (st.evasiveCooldownTicks > 0 || !st.isBlocking || st.guardBreakTicks > 0) return;
  st.evasiveCooldownTicks = CONFIG.evasiveCooldownTicks;
  const back = hNorm(facingDir(id));
  const vel = api.getVelocity(id);
  api.setVelocity(id, -back[0] * CONFIG.evasiveSpeed, Math.max(vel[1], 2), -back[2] * CONFIG.evasiveSpeed);
  spawnDust(api.getPosition(id)[0], Math.floor(api.getPosition(id)[1] - 0.2) + 1, api.getPosition(id)[2], blockUnder(api.getPosition(id)), 4);
}

/* ============================ PER-TICK UPDATE ============================= */
function updatePlayer(id, st) {
  if (st.m2CooldownTicks > 0) st.m2CooldownTicks--;
  if (st.evasiveCooldownTicks > 0) st.evasiveCooldownTicks--;
  if (st.bounceCooldown > 0) st.bounceCooldown--;
  if (st.hitstunTicks > 0) st.hitstunTicks--;
  if (st.animTimerTicks > 0) st.animTimerTicks--;

  // Blocking = holding crouch, unless stunned / launched / mid-swing
  let wantBlock = false;
  if (st.guardBreakTicks <= 0 && !st.isLaunched) {
    try { wantBlock = !!api.isPlayerCrouching(id); } catch (e) { wantBlock = false; reportError("isPlayerCrouching (blocking unavailable)", e); }
  }
  st.isBlocking = wantBlock;

  if (st.guardBreakTicks > 0) {
    st.guardBreakTicks--;
    const v = api.getVelocity(id);
    api.setVelocity(id, 0, v[1], 0);              // frozen in place, gravity still applies
    if (st.guardBreakTicks % 5 === 0) spawnDizzy(api.getPosition(id));
  } else if (st.isLaunched) {
    stepLaunched(id, st);
  } else if (st.isBlocking) {
    const v = api.getVelocity(id);
    const sp = Math.sqrt(v[0] * v[0] + v[2] * v[2]);
    if (sp > CONFIG.blockMaxSpeed) {
      const k = CONFIG.blockMaxSpeed / sp;
      api.setVelocity(id, v[0] * k, v[1], v[2] * k);
    }
    if (runtime.tick % CONFIG.shieldRingIntervalTicks === 0) spawnShieldRing(api.getPosition(id));
  } else if (st.hitstunTicks > 0) {
    const v = api.getVelocity(id);
    api.setVelocity(id, v[0] * 0.6, v[1], v[2] * 0.6);
  }

  const key = desiredPoseKey(st);
  if (key !== st.poseKey) applyPose(id, st, key);
}

/* =============================== 7. WORLD HOOKS =========================== */
function tick() {
  try {
    runtime.tick++;
    if (CONFIG.debug && runtime.tick === 40) {
      try { api.broadcastMessage("[TSB] combat engine running (tick hook OK)"); } catch (e) { /* ignore */ }
    }

    // deferred velocity writes (run after vanilla knockback of the previous tick)
    runtime.pending.forEach(function (p, id) {
      if (p.due > runtime.tick) return;
      runtime.pending.delete(id);
      try {
        const cur = api.getVelocity(id);
        api.setVelocity(id, pick(p.vel[0], cur[0]), pick(p.vel[1], cur[1]), pick(p.vel[2], cur[2]));
      } catch (e) { /* player left */ }
    });

    processCraterQueue();

    const ids = api.getPlayerIds();
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      try { updatePlayer(id, getState(id)); }
      catch (e) { reportError("tick/player", e); }
    }
  } catch (e) { reportError("tick", e); }
}

function onPlayerJoin(playerId) {
  try {
    players.set(playerId, createPlayerState());
    say(playerId, "combat engine loaded: M1 = hit, M2 = alt action (right click), block = hold crouch");
  } catch (e) { reportError("onPlayerJoin", e); }
}

function onPlayerLeave(playerId) {
  try {
    players.delete(playerId);
    runtime.pending.delete(playerId);
  } catch (e) { reportError("onPlayerLeave", e); }
}

function onPlayerDamagingOtherPlayer(attackerId, victimId, damageDealt, withItem) {
  try {
    return handleM1(attackerId, victimId, damageDealt);
  } catch (e) {
    reportError("onPlayerDamagingOtherPlayer", e);   // falls back to vanilla damage
  }
}

// Per the API docs: (attackingId, knockedPlayer, withItem) -> return a knockback MULTIPLIER;
// 0 cancels vanilla knockback. Our own motion is applied separately via the deferred queue.
function onPlayerReceivingKnockback(attackingId, knockedPlayer, withItem) {
  try {
    const st = players.get(knockedPlayer);
    if (st && (st.isLaunched || st.isBlocking || st.guardBreakTicks > 0 || st.suppressKbUntil >= runtime.tick)) return 0;
  } catch (e) { reportError("onPlayerReceivingKnockback", e); }
}

function onPlayerAttemptAltAction(playerId, x, y, z, blockName, targetEId) {
  try {
    say(playerId, "M2 (alt action) fired");
    handleM2(playerId);
  } catch (e) { reportError("onPlayerAttemptAltAction", e); }
}

function onPlayerJump(playerId) {
  try { tryEvasive(playerId, getState(playerId)); }
  catch (e) { reportError("onPlayerJump", e); }
}

/* Belt and braces: also attach every hook to the global object, in case the editor
   wraps your code in a function and only reads hooks from globals. Harmless otherwise. */
(function registerHooks() {
  const hooks = {
    tick: tick, onPlayerJoin: onPlayerJoin, onPlayerLeave: onPlayerLeave,
    onPlayerDamagingOtherPlayer: onPlayerDamagingOtherPlayer,
    onPlayerReceivingKnockback: onPlayerReceivingKnockback,
    onPlayerAttemptAltAction: onPlayerAttemptAltAction, onPlayerJump: onPlayerJump,
  };
  let g = null;
  try { g = globalThis; } catch (e) { /* no globalThis */ }
  if (!g) { try { g = (function () { return this; })(); } catch (e) { /* strict mode */ } }
  if (!g) return;
  for (const k in hooks) { try { g[k] = hooks[k]; } catch (e) { /* ignore */ } }
})();
