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
  DASH_CROUCH_TAP_WINDOW_MS,
  DASH_MIN_HORIZONTAL_SPEED,
  DASH_SPEED_SPIKE,
  FRONTAL_BLOCK_DOT_THRESHOLD,
  PARRY_WINDOW_MS,
} from "./config.js";
import { playM1Combo, playDownslam, playUppercut } from "./animations.js";
import {
  applyAttackerLunge,
  applyHitPhysics,
  notePlayerAirborne,
  notePlayerGroundContact,
  tickPhysics,
  tryEvasive,
  applyCounterStun,
} from "./physics.js";
import {
  getCombatState,
  markJumpInput,
  removeCombatState,
} from "./combat-state.js";
import { tryDirectionalDash, updateDashMotion } from "./dash.js";
import { tickEnvironment } from "./environment.js";


function gameNow() {
  return api.now();
}

function getPlayerIds() {
  return api.getPlayerIds();
}

function isPlayerId(entityId) {
  if (!entityId) return false;
  const ids = getPlayerIds();
  for (let i = 0; i < ids.length; i++) {
    if (ids[i] === entityId) return true;
  }
  return false;
}

function readVelocity(playerId) {
  try {
    const velocity = api.getVelocity(playerId);
    return velocity && velocity.length >= 3 ? velocity : [0, 0, 0];
  } catch (_error) {
    return [0, 0, 0];
  }
}

function isGrounded(playerId) {
  try {
    const supportBlocks = api.getBlockCoordinatesPlayerStandingOn(playerId);
    return !!supportBlocks && supportBlocks.length > 0;
  } catch (_error) {
    return false;
  }
}

function updateDefenseInput(playerId, now) {
  const state = getCombatState(playerId);
  let crouching = false;
  try {
    crouching = !!api.isPlayerCrouching(playerId);
  } catch (_error) {
    crouching = false;
  }
  if (crouching && !state.wasCrouching) {
    state.blockStartedAt = now;
    if (state.hitstunUntil <= now && state.ragdollUntil <= now) {
      state.parryUntil = now + PARRY_WINDOW_MS;
    }
  }
  state.isBlocking = crouching && state.hitstunUntil <= now && state.ragdollUntil <= now;
  state.wasCrouching = crouching;
}

function getFrontalDot(attackerId, defenderId) {
  try {
    const attackerPos = api.getPosition(attackerId);
    const defenderPos = api.getPosition(defenderId);
    const facing = api.getPlayerFacingInfo(defenderId);
    if (!attackerPos || !defenderPos || !facing || !facing.dir) return -1;
    const dx = attackerPos[0] - defenderPos[0];
    const dz = attackerPos[2] - defenderPos[2];
    const distance = Math.sqrt(dx * dx + dz * dz);
    const fx = facing.dir[0];
    const fz = facing.dir[2];
    const facingLength = Math.sqrt(fx * fx + fz * fz);
    if (distance < 0.0001 || facingLength < 0.0001) return -1;
    return (dx * fx + dz * fz) / (distance * facingLength);
  } catch (_error) {
    return -1;
  }
}

function resolveDefense(attackerId, defenderId, moveType, now) {
  const defender = getCombatState(defenderId);
  if (moveType === "m4" || moveType === "uppercut" || moveType === "downslam" || moveType === "shove") return null;
  if (!defender.isBlocking && now > defender.parryUntil) return null;
  if (getFrontalDot(attackerId, defenderId) < FRONTAL_BLOCK_DOT_THRESHOLD) return null;
  if (now <= defender.parryUntil) {
    applyCounterStun(attackerId, defenderId, now);
    defender.parryUntil = 0;
    return "parry";
  }
  return defender.isBlocking ? "block" : null;
}

function recordAttack(state, moveType, step, now, targetId) {
  state.lastAttackAt = now;
  state.lastHitTime = now;
  state.activeAttack = {
    moveType: moveType,
    step: step,
    startedAt: now,
    candidateTargetId: targetId,
    resolvedTargets: [],
  };
}

/** A single input pipeline handles whiffs and later associates real hit callbacks. */
export function triggerAttack(attackerId, targetId = null) {
  if (!attackerId) return false;
  const now = gameNow();
  const state = getCombatState(attackerId);
  if (now < state.attackLockoutUntil) return false;
  if (state.lastAttackAt && now - state.lastAttackAt < MIN_SWING_INTERVAL_MS) return false;
  if (state.lastHitTime && now - state.lastHitTime > COMBO_RESET_MS) state.comboCount = 1;

  const step = state.comboCount;
  const jumpBuffered = now <= state.jumpHeldUntil;
  // Steps 1-3 never use aerial branching; avoid position/velocity API calls on
  // ordinary swings and query support blocks only for a falling jump-buffered M4.
  const velocity = step === 4 ? readVelocity(attackerId) : [0, 0, 0];
  const falling = step === 4 && velocity[1] < FALLING_Y_VELOCITY_THRESHOLD;
  const rising = step === 4 && velocity[1] > RISING_Y_VELOCITY_THRESHOLD;
  const grounded = falling && jumpBuffered ? isGrounded(attackerId) : true;
  let moveType;

  // The TSB-style ender variants are tied to the fourth M1: jump+falling makes
  // a downslam, while jump-buffer/rising makes a mini uppercut. Both lock out
  // attacks even on a whiff.
  if (step === 4 && jumpBuffered && !grounded && falling) {
    moveType = "downslam";
    playDownslam(attackerId);
    state.comboCount = 1;
    state.attackLockoutUntil = now + ATTACK_ENDLAG_MS;
  } else if (step === 4 && (rising || jumpBuffered)) {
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

function findActiveAttack(attackerId, now) {
  const state = getCombatState(attackerId);
  const attack = state.activeAttack;
  if (attack && now >= attack.startedAt && now - attack.startedAt <= HIT_ASSOCIATION_WINDOW_MS) {
    return attack;
  }
  triggerAttack(attackerId, null);
  const fallback = state.activeAttack;
  if (fallback && now >= fallback.startedAt && now - fallback.startedAt <= HIT_ASSOCIATION_WINDOW_MS) {
    return fallback;
  }
  return null;
}

function resolveHit(attackerId, targetId, now) {
  if (!isPlayerId(targetId) || attackerId === targetId) return undefined;
  const attack = findActiveAttack(attackerId, now);
  if (!attack) return undefined;

  for (let i = 0; i < attack.resolvedTargets.length; i++) {
    if (attack.resolvedTargets[i] === targetId) return undefined;
  }

  const defenseResult = resolveDefense(attackerId, targetId, attack.moveType, now);
  if (defenseResult) {
    attack.resolvedTargets.push(targetId);
    return "preventDamage";
  }

  attack.resolvedTargets.push(targetId);
  applyHitPhysics(attackerId, targetId, attack.moveType, now);
  return undefined;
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

/* 20 Hz update: status deadlines, regeneration, defense input, and dash momentum. */
tick = function tick(_ms) {
  const now = gameNow();
  const ids = getPlayerIds();
  tickPhysics(now, ids);
  tickEnvironment(now);

  for (let i = 0; i < ids.length; i++) {
    const playerId = ids[i];
    const state = getCombatState(playerId);
    const wasCrouching = state.wasCrouching;
    updateDefenseInput(playerId, now);

    if (state.wasCrouching && !wasCrouching) {
      if (state.lastCrouchTapAt && now - state.lastCrouchTapAt <= DASH_CROUCH_TAP_WINDOW_MS) {
        tryDirectionalDash(playerId, null, now);
        state.lastCrouchTapAt = 0;
      } else {
        state.lastCrouchTapAt = now;
      }
    }

    updateDashMotion(playerId, state, now);
    const velocity = readVelocity(playerId);
    const horizontalSpeed = Math.sqrt(velocity[0] * velocity[0] + velocity[2] * velocity[2]);
    const horizontalSpeedSpike = horizontalSpeed - state.lastHorizontalSpeed;
    if (
      horizontalSpeed >= DASH_MIN_HORIZONTAL_SPEED &&
      horizontalSpeedSpike >= DASH_SPEED_SPIKE
    ) {
      tryDirectionalDash(playerId, null, now);
    }
    state.lastHorizontalSpeed = horizontalSpeed;
  }
};

/* Verified primary-click callback: starts a swing even when no player is hit. */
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
  const now = gameNow();
  const state = getCombatState(playerId);
  if (state.lastPrimaryClickAt && now - state.lastPrimaryClickAt < ATTACK_INPUT_DEBOUNCE_MS) return;
  state.lastPrimaryClickAt = now;
  const targetId = isPlayerId(targetEId) ? targetEId : null;
  if (blockName && blockName !== "Air" && targetId === null) return;
  triggerAttack(playerId, targetId);
};

/* Hit-only fallback; the same min-swing gate prevents click+hit double advance. */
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
  if (!attackingPlayer || attackingPlayer === damagedPlayer) return;
  const now = gameNow();
  const attackerState = getCombatState(attackingPlayer);
  if (
    attackerState.suppressedDamageTarget === damagedPlayer &&
    now <= attackerState.suppressedDamageUntil
  ) {
    attackerState.suppressedDamageTarget = null;
    attackerState.suppressedDamageUntil = 0;
    return;
  }
  return resolveHit(attackingPlayer, damagedPlayer, now);
};

/* Q is the default drop-item key in Bloxd. Consume the configured slot-9 dash token. */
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
    tryDirectionalDash(playerId, null, gameNow());
    return "preventDrop";
  }
};

/* Right-click/interact alternative for the same dedicated token. */
onPlayerAltAction = function onPlayerAltAction(playerId) {
  if (hasDashToken(playerId)) tryDirectionalDash(playerId, null, gameNow());
};

onPlayerJump = function onPlayerJump(playerId) {
  const now = gameNow();
  getCombatState(playerId);
  if (tryEvasive(playerId, now)) {
    notePlayerAirborne(playerId);
    return;
  }
  markJumpInput(playerId, now);
  notePlayerAirborne(playerId);
};

onBlockStand = function onBlockStand(playerId) {
  notePlayerGroundContact(playerId, gameNow());
};

onPlayerJoin = function onPlayerJoin(playerId) {
  getCombatState(playerId);
};

onPlayerLeave = function onPlayerLeave(playerId) {
  removeCombatState(playerId);
};
