import {
  MIN_SWING_INTERVAL_MS,
  COMBO_RESET_MS,
  ATTACK_ENDLAG_MS,
  HIT_ASSOCIATION_WINDOW_MS,
  ATTACK_INPUT_DEBOUNCE_MS,
  FALLING_Y_VELOCITY_THRESHOLD,
  RISING_Y_VELOCITY_THRESHOLD,
  JUMP_UPPERCUT_WINDOW_MS,
  M1_LUNGE_FORCE,
  DASH_HOTBAR_SLOT_INDEX,
  DASH_ITEM_NAME,
  DASH_COOLDOWN_MS,
  DASH_CROUCH_TAP_WINDOW_MS,
  DASH_MIN_HORIZONTAL_SPEED,
  DASH_SPEED_SPIKE,
} from "./config.js";
import {
  playM1Combo,
  playDownslam,
  playUppercut,
  playFrontDash,
} from "./animations.js";
import {
  applyAttackerLunge,
  applyHitPhysics,
  clearPlayerPhysicsState,
  notePlayerAirborne,
  notePlayerGroundContact,
  tickPhysics,
} from "./physics.js";

const combatState = Object.create(null);

function getState(playerId) {
  let state = combatState[playerId];
  if (!state) {
    state = combatState[playerId] = {
      comboCount: 1,
      lastHitTime: 0,
      lastSwingTime: 0,
      lastPrimaryClickAt: 0,
      attackLockoutUntil: 0,
      dashCooldownUntil: 0,
      jumpQueuedUntil: 0,
      crouching: false,
      lastCrouchTapAt: 0,
      lastHorizontalSpeed: 0,
      activeAttack: null,
    };
  }
  return state;
}

function playerIdList() {
  return api.getPlayerIds();
}

function isPlayerId(entityId) {
  if (!entityId) return false;
  const ids = playerIdList();
  for (let i = 0; i < ids.length; i++) {
    if (ids[i] === entityId) return true;
  }
  return false;
}

function getVelocity(playerId) {
  try {
    const velocity = api.getVelocity(playerId);
    return velocity && velocity.length >= 3 ? velocity : [0, 0, 0];
  } catch (_error) {
    return [0, 0, 0];
  }
}

function isGroundedIfSupported(playerId) {
  // Guard the requested helper because it is not listed in all official API
  // reference revisions. Falling velocity remains the fallback signal.
  if (typeof api.isOnGround !== "function") return false;
  try {
    return !!api.isOnGround(playerId);
  } catch (_error) {
    return false;
  }
}

function recordAttack(state, moveType, step, now, targetId) {
  state.lastSwingTime = now;
  state.lastHitTime = now;
  state.activeAttack = {
    moveType: moveType,
    step: step,
    startedAt: now,
    candidateTargetId: targetId,
    resolvedTargets: [],
  };
}

/**
 * The single attack pipeline. Clicks start the move immediately, including
 * whiffs; hit callbacks later attach the victim to this swing without replaying
 * the animation or advancing the combo a second time.
 */
export function triggerAttack(attackerId, targetId = null) {
  if (!attackerId) return false;
  const now = Date.now();
  const state = getState(attackerId);

  if (now < state.attackLockoutUntil) return false;
  if (now - state.lastSwingTime < MIN_SWING_INTERVAL_MS) return false;
  if (state.lastHitTime && now - state.lastHitTime > COMBO_RESET_MS) {
    state.comboCount = 1;
  }

  const velocity = getVelocity(attackerId);
  const verticalVelocity = velocity[1];
  const grounded = isGroundedIfSupported(attackerId);
  let moveType;
  let step = state.comboCount;

  if (!grounded && verticalVelocity < FALLING_Y_VELOCITY_THRESHOLD) {
    moveType = "downslam";
    playDownslam(attackerId);
    state.comboCount = 1;
    state.attackLockoutUntil = now + ATTACK_ENDLAG_MS;
  } else if (
    verticalVelocity > RISING_Y_VELOCITY_THRESHOLD ||
    (step === 4 && now <= state.jumpQueuedUntil)
  ) {
    moveType = "uppercut";
    playUppercut(attackerId);
    state.comboCount = 1;
    state.attackLockoutUntil = now + ATTACK_ENDLAG_MS;
  } else {
    moveType = step === 4 ? "m4" : "m1";
    playM1Combo(attackerId, step);
    state.comboCount = step === 4 ? 1 : step + 1;
    if (step === 4) state.attackLockoutUntil = now + ATTACK_ENDLAG_MS;
    applyAttackerLunge(attackerId, M1_LUNGE_FORCE);
  }

  recordAttack(state, moveType, step, now, targetId);
  return true;
}

function resolveHit(attackerId, targetId, now) {
  if (!isPlayerId(targetId) || attackerId === targetId) return false;
  const state = getState(attackerId);
  let attack = state.activeAttack;

  // Damage callbacks are a fallback for runtimes where a click callback was
  // absent or arrived late. The 350 ms swing gate prevents duplicate triggers.
  if (!attack || now - attack.startedAt > HIT_ASSOCIATION_WINDOW_MS) {
    triggerAttack(attackerId, targetId);
    attack = state.activeAttack;
  }
  if (!attack || now - attack.startedAt > HIT_ASSOCIATION_WINDOW_MS) return false;

  for (let i = 0; i < attack.resolvedTargets.length; i++) {
    if (attack.resolvedTargets[i] === targetId) return false;
  }
  attack.resolvedTargets.push(targetId);
  applyHitPhysics(attackerId, targetId, attack.moveType, now);
  return true;
}

function hasDashToken(playerId) {
  try {
    if (api.getSelectedInventorySlotI(playerId) !== DASH_HOTBAR_SLOT_INDEX) return false;
    const heldItem = api.getHeldItem(playerId);
    return !!heldItem && heldItem.name === DASH_ITEM_NAME;
  } catch (_error) {
    return false;
  }
}

function triggerDash(playerId) {
  const now = Date.now();
  const state = getState(playerId);
  if (now < state.dashCooldownUntil) return false;

  state.dashCooldownUntil = now + DASH_COOLDOWN_MS;
  // Q-dash is the explicit cancel option for a finisher/aerial end-lag.
  state.attackLockoutUntil = Math.min(state.attackLockoutUntil, now);
  playFrontDash(playerId);
  applyAttackerLunge(playerId, 1.35);
  return true;
}

/* Tick-driven effects plus crouch-tap and sprint-speed-spike dash detection. */
tick = function tick(_ms) {
  const now = Date.now();
  const ids = playerIdList();
  tickPhysics(now, ids);

  for (let i = 0; i < ids.length; i++) {
    const playerId = ids[i];
    const state = getState(playerId);
    let crouching = false;
    try {
      crouching = !!api.isPlayerCrouching(playerId);
    } catch (_error) {
      crouching = false;
    }

    if (crouching && !state.crouching) {
      if (state.lastCrouchTapAt && now - state.lastCrouchTapAt <= DASH_CROUCH_TAP_WINDOW_MS) {
        triggerDash(playerId);
        state.lastCrouchTapAt = 0;
      } else {
        state.lastCrouchTapAt = now;
      }
    }
    state.crouching = crouching;

    const velocity = getVelocity(playerId);
    const horizontalSpeed = Math.sqrt(
      velocity[0] * velocity[0] + velocity[2] * velocity[2],
    );
    const speedSpike = horizontalSpeed - state.lastHorizontalSpeed;
    if (
      horizontalSpeed >= DASH_MIN_HORIZONTAL_SPEED &&
      speedSpike >= DASH_SPEED_SPIKE
    ) {
      triggerDash(playerId);
    }
    state.lastHorizontalSpeed = horizontalSpeed;
  }
};

/* Official primary-click event is the whiff-safe M1 input. */
onPlayerClick = function onPlayerClick(
  playerId,
  wasAltClick,
  _x,
  _y,
  _z,
  blockName,
  targetEId,
) {
  if (wasAltClick === true) return;
  const now = Date.now();
  const state = getState(playerId);
  if (now - state.lastPrimaryClickAt < ATTACK_INPUT_DEBOUNCE_MS) return;
  state.lastPrimaryClickAt = now;

  const targetId = isPlayerId(targetEId) ? targetEId : null;
  // Avoid turning block mining into a combat swing unless a player was the
  // actual clicked entity. "Air" covers empty-space whiffs.
  if (blockName && blockName !== "Air" && targetId === null) return;
  triggerAttack(playerId, targetId);
};

/* Secondary official hit callback; shared min-swing debounce avoids replay. */
onPlayerAttack = function onPlayerAttack(playerId) {
  triggerAttack(playerId, null);
};

onPlayerDamagingOtherPlayer = function onPlayerDamagingOtherPlayer(
  attackingPlayer,
  damagedPlayer,
  _damageDealt,
  _withItem,
  _bodyPartHit,
  _damagerDbId,
  _damageInfo,
) {
  // Environmental/spike damage may report the victim as attacker when the
  // original attacker has already left; never turn that into self-hit physics.
  if (!attackingPlayer || attackingPlayer === damagedPlayer) return;
  resolveHit(attackingPlayer, damagedPlayer, Date.now());
};

/* Default Q is Bloxd's drop-item key: consume the configured Dash token. */
onPlayerDropItem = function onPlayerDropItem(
  playerId,
  _x,
  _y,
  _z,
  itemName,
  _itemAmount,
  fromIdx,
) {
  if (fromIdx === DASH_HOTBAR_SLOT_INDEX && itemName === DASH_ITEM_NAME) {
    triggerDash(playerId);
    return "preventDrop";
  }
};

/* Also accept the official interact/alt-action input while the token is held. */
onPlayerAltAction = function onPlayerAltAction(playerId) {
  if (hasDashToken(playerId)) triggerDash(playerId);
};

onPlayerJump = function onPlayerJump(playerId) {
  const state = getState(playerId);
  state.jumpQueuedUntil = Date.now() + JUMP_UPPERCUT_WINDOW_MS;
  notePlayerAirborne(playerId);
};

onBlockStand = function onBlockStand(playerId) {
  notePlayerGroundContact(playerId);
};

onPlayerLeave = function onPlayerLeave(playerId) {
  delete combatState[playerId];
  clearPlayerPhysicsState(playerId);
};
