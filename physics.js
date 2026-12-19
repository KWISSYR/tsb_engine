import {
  M1_HITSTUN_MS,
  HITSTUN_SPEED_MULTIPLIER,
  M4_RAGDOLL_MS,
  M1_VICTIM_MICRO_IMPULSE,
  M4_LAUNCH_HORIZONTAL_FORCE,
  M4_LAUNCH_VERTICAL_FORCE,
  DOWNSLAM_IMPULSE_Y,
  DOWNSLAM_GROUND_PIN_MS,
  DOWNSLAM_LANDING_WINDOW_MS,
  UPPERCUT_IMPULSE_Y,
  UPPERCUT_APEX_DELAY_MS,
  UPPERCUT_APEX_HOLD_MS,
  PARRY_COUNTER_STUN_MS,
  PARRY_COUNTER_IMPULSE,
  PARRY_COUNTER_DAMAGE,
  PARRY_COUNTER_HORIZONTAL_KB,
  PARRY_COUNTER_VERTICAL_KB,
  PARRY_COUNTER_ITEM_NAME,
  EVASIVE_BACK_IMPULSE,
  EVASIVE_UP_IMPULSE,
  EVASIVE_COOLDOWN_MS,
  EVASIVE_INPUT_LOCK_MS,
} from "./config.js";
import { getCombatState } from "./combat-state.js";
import {
  playCrateredVictim,
  playUppercutVictim,
  playRagdollVictim,
} from "./animations.js";

function getHorizontalFacing(playerId) {
  let direction = [0, 0, 1];
  try {
    const facing = api.getPlayerFacingInfo(playerId);
    if (facing && facing.dir) direction = facing.dir;
  } catch (_error) {
    return direction;
  }
  const x = typeof direction[0] === "number" ? direction[0] : 0;
  const z = typeof direction[2] === "number" ? direction[2] : 1;
  const length = Math.sqrt(x * x + z * z);
  return length > 0.0001 ? [x / length, 0, z / length] : [0, 0, 1];
}

function applyImpulseSafe(entityId, x, y, z) {
  try {
    api.applyImpulse(entityId, x, y, z);
  } catch (_error) {
    // The entity may have left between the event and the physics update.
  }
}

function setSpeedMultiplier(playerId, state, multiplier) {
  try {
    if (state.originalSpeedMultiplier === null) {
      const current = api.getClientOption(playerId, "speedMultiplier");
      state.originalSpeedMultiplier = typeof current === "number" ? current : 1;
    }
    if (state.forcedSpeedMultiplier !== multiplier) {
      api.setClientOption(playerId, "speedMultiplier", multiplier);
      state.forcedSpeedMultiplier = multiplier;
    }
    return true;
  } catch (_error) {
    return false;
  }
}

function restoreSpeedMultiplier(playerId, state) {
  if (state.originalSpeedMultiplier === null) return;
  try {
    api.setClientOption(playerId, "speedMultiplier", state.originalSpeedMultiplier);
  } catch (_error) {
    // Player may already have left.
  }
  state.originalSpeedMultiplier = null;
  state.forcedSpeedMultiplier = null;
}

function hasGroundContact(playerId, state, now, verticalVelocity) {
  try {
    const standingOn = api.getBlockCoordinatesPlayerStandingOn(playerId);
    if (standingOn && standingOn.length > 0) return true;
  } catch (_error) {
    // Fall back to the registered onBlockStand callback marker.
  }
  return state.lastGroundContactAt > 0 &&
    now - state.lastGroundContactAt < 500 &&
    Math.abs(verticalVelocity) < 0.12;
}

function beginGroundPin(playerId, state, now) {
  state.groundPinPendingUntil = 0;
  state.groundPinUntil = now + DOWNSLAM_GROUND_PIN_MS;
  state.ragdollUntil = Math.max(state.ragdollUntil, state.groundPinUntil);
  playCrateredVictim(playerId);
}

export function applyAttackerLunge(attackerId, force) {
  const direction = getHorizontalFacing(attackerId);
  applyImpulseSafe(attackerId, direction[0] * force, 0, direction[2] * force);
}

export function applyHitPhysics(attackerId, targetId, moveType, now) {
  const attackerState = getCombatState(attackerId);
  const targetState = getCombatState(targetId);

  if (moveType === "m1") {
    targetState.hitstunUntil = Math.max(targetState.hitstunUntil, now + M1_HITSTUN_MS);
    targetState.hitstunKind = "m1";
    targetState.evasiveLockedUntil = now + EVASIVE_INPUT_LOCK_MS;
    setSpeedMultiplier(targetId, targetState, HITSTUN_SPEED_MULTIPLIER);
    const direction = getHorizontalFacing(attackerId);
    applyImpulseSafe(
      targetId,
      direction[0] * M1_VICTIM_MICRO_IMPULSE,
      0,
      direction[2] * M1_VICTIM_MICRO_IMPULSE,
    );
    return;
  }

  if (moveType === "m4") {
    const direction = getHorizontalFacing(attackerId);
    targetState.ragdollUntil = Math.max(targetState.ragdollUntil, now + M4_RAGDOLL_MS);
    targetState.evasiveLockedUntil = now + EVASIVE_INPUT_LOCK_MS;
    playRagdollVictim(targetId);
    applyImpulseSafe(
      targetId,
      direction[0] * M4_LAUNCH_HORIZONTAL_FORCE,
      M4_LAUNCH_VERTICAL_FORCE,
      direction[2] * M4_LAUNCH_HORIZONTAL_FORCE,
    );
    attackerState.lastEnderAt = now;
    attackerState.lastEnderTarget = targetId;
    return;
  }

  if (moveType === "downslam") {
    targetState.groundPinUntil = 0;
    targetState.groundPinPendingUntil = now + DOWNSLAM_LANDING_WINDOW_MS;
    targetState.evasiveLockedUntil = now + EVASIVE_INPUT_LOCK_MS;
    applyImpulseSafe(targetId, 0, DOWNSLAM_IMPULSE_Y, 0);
    attackerState.lastEnderAt = now;
    attackerState.lastEnderTarget = targetId;
    if (hasGroundContact(targetId, targetState, now, 0)) {
      beginGroundPin(targetId, targetState, now);
    }
    return;
  }

  if (moveType === "uppercut") {
    targetState.apexHoldFrom = now + UPPERCUT_APEX_DELAY_MS;
    targetState.apexHoldUntil = targetState.apexHoldFrom + UPPERCUT_APEX_HOLD_MS;
    targetState.evasiveLockedUntil = now + EVASIVE_INPUT_LOCK_MS;
    applyImpulseSafe(targetId, 0, UPPERCUT_IMPULSE_Y, 0);
    playUppercutVictim(targetId);
    attackerState.lastEnderAt = now;
    attackerState.lastEnderTarget = targetId;
  }
}

export function applyCounterStun(attackerId, defenderId, now) {
  const attackerState = getCombatState(attackerId);
  attackerState.hitstunUntil = Math.max(
    attackerState.hitstunUntil,
    now + PARRY_COUNTER_STUN_MS,
  );
  attackerState.hitstunKind = "parry";
  setSpeedMultiplier(attackerId, attackerState, HITSTUN_SPEED_MULTIPLIER);
  const away = getHorizontalFacing(defenderId);
  applyImpulseSafe(attackerId, away[0] * PARRY_COUNTER_IMPULSE, 0.25, away[2] * PARRY_COUNTER_IMPULSE);

  // Attempt a documented critical counter hit. Suppress only its matching
  // callback so it cannot be interpreted as a fresh M1 combo input.
  const defenderState = getCombatState(defenderId);
  defenderState.suppressedDamageTarget = attackerId;
  defenderState.suppressedDamageUntil = now + 100;
  try {
    api.attemptApplyDamage({
      eId: defenderId,
      hitEId: attackerId,
      attemptedDmgAmt: PARRY_COUNTER_DAMAGE,
      withItem: PARRY_COUNTER_ITEM_NAME,
      attackDir: away,
      showCritParticles: true,
      horizontalKbMultiplier: PARRY_COUNTER_HORIZONTAL_KB,
      verticalKbMultiplier: PARRY_COUNTER_VERTICAL_KB,
    });
  } catch (_error) {
    // The stun/counter impulse still works if the native hit cannot be applied.
  }
}

export function tryEvasive(playerId, now) {
  const state = getCombatState(playerId);
  if (state.ragdollUntil <= now) return false;
  if (now < state.evasiveLockedUntil || now < state.evasiveCooldownUntil) return false;

  state.evasiveCooldownUntil = now + EVASIVE_COOLDOWN_MS;
  state.ragdollUntil = 0;
  state.groundPinUntil = 0;
  state.groundPinPendingUntil = 0;
  state.hitstunUntil = 0;
  state.hitstunKind = null;
  state.apexHoldFrom = 0;
  state.apexHoldUntil = 0;
  restoreSpeedMultiplier(playerId, state);

  const direction = getHorizontalFacing(playerId);
  applyImpulseSafe(
    playerId,
    -direction[0] * EVASIVE_BACK_IMPULSE,
    EVASIVE_UP_IMPULSE,
    -direction[2] * EVASIVE_BACK_IMPULSE,
  );
  return true;
}

export function notePlayerGroundContact(playerId, now) {
  const state = getCombatState(playerId);
  state.lastGroundContactAt = now;
  if (state.groundPinPendingUntil && now <= state.groundPinPendingUntil) {
    beginGroundPin(playerId, state, now);
  }
}

export function notePlayerAirborne(playerId) {
  getCombatState(playerId).lastGroundContactAt = 0;
}

export function cancelPlayerHitstun(playerId) {
  const state = getCombatState(playerId);
  if (state.hitstunKind !== "m1") return false;
  state.hitstunUntil = 0;
  state.hitstunKind = null;
  if (!state.ragdollUntil && !state.groundPinUntil) {
    restoreSpeedMultiplier(playerId, state);
  }
  return true;
}

export function tickPhysics(now, playerIds) {
  for (let i = 0; i < playerIds.length; i++) {
    const playerId = playerIds[i];
    const state = getCombatState(playerId);
    if (
      !state.hitstunUntil &&
      !state.groundPinPendingUntil &&
      !state.groundPinUntil &&
      !state.apexHoldUntil &&
      !state.ragdollUntil &&
      state.originalSpeedMultiplier === null
    ) continue;

    let velocity = [0, 0, 0];
    if (state.groundPinPendingUntil || state.apexHoldUntil) {
      try {
        velocity = api.getVelocity(playerId) || velocity;
      } catch (_error) {
        continue;
      }
    }
    const vy = velocity && typeof velocity[1] === "number" ? velocity[1] : 0;

    if (state.groundPinPendingUntil) {
      if (now > state.groundPinPendingUntil) {
        state.groundPinPendingUntil = 0;
      } else if (hasGroundContact(playerId, state, now, vy)) {
        beginGroundPin(playerId, state, now);
      }
    }

    const pinned = state.groundPinUntil > now;
    const hitstunned = state.hitstunUntil > now;
    if (pinned) {
      setSpeedMultiplier(playerId, state, 0);
      try {
        api.setVelocity(playerId, 0, 0, 0);
      } catch (_error) {
        // Ignore transient entity removal; leave callback clears state.
      }
    } else if (hitstunned) {
      setSpeedMultiplier(playerId, state, HITSTUN_SPEED_MULTIPLIER);
    } else {
      restoreSpeedMultiplier(playerId, state);
    }

    if (state.ragdollUntil && state.ragdollUntil <= now) state.ragdollUntil = 0;
    if (state.groundPinUntil && state.groundPinUntil <= now) state.groundPinUntil = 0;
    if (state.hitstunUntil && state.hitstunUntil <= now) {
      state.hitstunUntil = 0;
      state.hitstunKind = null;
    }

    if (state.apexHoldFrom && now >= state.apexHoldFrom && now < state.apexHoldUntil) {
      try {
        api.setVelocity(playerId, velocity[0] || 0, 0, velocity[2] || 0);
      } catch (_error) {
        // Ignore transient entity removal.
      }
    } else if (state.apexHoldUntil && now >= state.apexHoldUntil) {
      state.apexHoldFrom = 0;
      state.apexHoldUntil = 0;
    }
  }
}
