import {
  M1_HITSTUN_MS,
  M1_VICTIM_MICRO_IMPULSE,
  M4_LAUNCH_HORIZONTAL_FORCE,
  M4_LAUNCH_VERTICAL_FORCE,
  DOWNSLAM_IMPULSE_Y,
  DOWNSLAM_GROUND_PIN_MS,
  UPPERCUT_IMPULSE_Y,
  UPPERCUT_APEX_DELAY_MS,
  UPPERCUT_APEX_HOLD_MS,
} from "./config.js";
import { playCrateredVictim, playUppercutVictim } from "./animations.js";

const effectsByPlayer = Object.create(null);

function getEffects(playerId) {
  let effects = effectsByPlayer[playerId];
  if (!effects) {
    effects = effectsByPlayer[playerId] = {
      hitstunUntil: 0,
      groundPinPendingUntil: 0,
      groundPinUntil: 0,
      apexHoldFrom: 0,
      apexHoldUntil: 0,
      lastGroundContactAt: 0,
    };
  }
  return effects;
}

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
    // The entity may have left between the callback and the physics update.
  }
}

function isGrounded(playerId, effects, now, verticalVelocity) {
  // This optional method is requested by the game design, but is absent from
  // some official API-reference revisions. Never depend on it being present.
  if (typeof api.isOnGround === "function") {
    try {
      return !!api.isOnGround(playerId);
    } catch (_error) {
      // Fall through to the documented velocity + onBlockStand fallback.
    }
  }
  return effects.lastGroundContactAt > 0 &&
    now - effects.lastGroundContactAt < 500 &&
    Math.abs(verticalVelocity) < 0.12;
}

function beginGroundPin(playerId, effects, now) {
  effects.groundPinPendingUntil = 0;
  effects.groundPinUntil = now + DOWNSLAM_GROUND_PIN_MS;
  playCrateredVictim(playerId);
}

export function applyAttackerLunge(attackerId, force) {
  const direction = getHorizontalFacing(attackerId);
  applyImpulseSafe(attackerId, direction[0] * force, 0, direction[2] * force);
}

export function applyHitPhysics(attackerId, targetId, moveType, now) {
  if (moveType === "m1") {
    const effects = getEffects(targetId);
    effects.hitstunUntil = Math.max(effects.hitstunUntil, now + M1_HITSTUN_MS);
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
    applyImpulseSafe(
      targetId,
      direction[0] * M4_LAUNCH_HORIZONTAL_FORCE,
      M4_LAUNCH_VERTICAL_FORCE,
      direction[2] * M4_LAUNCH_HORIZONTAL_FORCE,
    );
    return;
  }

  if (moveType === "downslam") {
    const effects = getEffects(targetId);
    effects.groundPinUntil = 0;
    effects.groundPinPendingUntil = now + 2500;
    applyImpulseSafe(targetId, 0, DOWNSLAM_IMPULSE_Y, 0);
    try {
      if (typeof api.isOnGround === "function" && api.isOnGround(targetId)) {
        beginGroundPin(targetId, effects, now);
      }
    } catch (_error) {
      // onBlockStand / the vertical-velocity fallback will detect landing.
    }
    return;
  }

  if (moveType === "uppercut") {
    const effects = getEffects(targetId);
    effects.apexHoldFrom = now + UPPERCUT_APEX_DELAY_MS;
    effects.apexHoldUntil = effects.apexHoldFrom + UPPERCUT_APEX_HOLD_MS;
    applyImpulseSafe(targetId, 0, UPPERCUT_IMPULSE_Y, 0);
    playUppercutVictim(targetId);
  }
}

/* Called by the official onBlockStand callback. */
export function notePlayerGroundContact(playerId) {
  const effects = effectsByPlayer[playerId];
  if (!effects) return;
  const now = Date.now();
  effects.lastGroundContactAt = now;
  if (effects.groundPinPendingUntil && now <= effects.groundPinPendingUntil) {
    beginGroundPin(playerId, effects, now);
  }
}

/* Clear the fallback grounded marker after the official jump callback. */
export function notePlayerAirborne(playerId) {
  const effects = effectsByPlayer[playerId];
  if (effects) effects.lastGroundContactAt = 0;
}

export function tickPhysics(now, playerIds) {
  const ids = playerIds || api.getPlayerIds();
  for (let i = 0; i < ids.length; i++) {
    const playerId = ids[i];
    const effects = effectsByPlayer[playerId];
    if (!effects) continue;

    let velocity;
    try {
      velocity = api.getVelocity(playerId);
    } catch (_error) {
      delete effectsByPlayer[playerId];
      continue;
    }
    const vx = velocity && typeof velocity[0] === "number" ? velocity[0] : 0;
    const vy = velocity && typeof velocity[1] === "number" ? velocity[1] : 0;
    const vz = velocity && typeof velocity[2] === "number" ? velocity[2] : 0;

    if (effects.groundPinPendingUntil) {
      if (now > effects.groundPinPendingUntil) {
        effects.groundPinPendingUntil = 0;
      } else if (isGrounded(playerId, effects, now, vy)) {
        beginGroundPin(playerId, effects, now);
      }
    }

    if (effects.groundPinUntil > now) {
      try {
        api.setVelocity(playerId, 0, 0, 0);
      } catch (_error) {
        delete effectsByPlayer[playerId];
      }
      continue;
    }
    if (effects.groundPinUntil) effects.groundPinUntil = 0;

    if (effects.hitstunUntil > now) {
      // api.setWalkSpeedMultiplier is not in the official API reference.
      // Dampen only horizontal velocity while preserving normal gravity/jumps.
      try {
        api.setVelocity(playerId, vx * 0.15, vy, vz * 0.15);
      } catch (_error) {
        delete effectsByPlayer[playerId];
      }
    } else if (effects.hitstunUntil) {
      effects.hitstunUntil = 0;
    }

    if (effects.apexHoldFrom && now >= effects.apexHoldFrom && now < effects.apexHoldUntil) {
      try {
        api.setVelocity(playerId, vx, 0, vz);
      } catch (_error) {
        delete effectsByPlayer[playerId];
      }
    } else if (effects.apexHoldUntil && now >= effects.apexHoldUntil) {
      effects.apexHoldFrom = 0;
      effects.apexHoldUntil = 0;
    }

    if (
      !effects.hitstunUntil &&
      !effects.groundPinPendingUntil &&
      !effects.groundPinUntil &&
      !effects.apexHoldUntil
    ) {
      delete effectsByPlayer[playerId];
    }
  }
}

export function clearPlayerPhysicsState(playerId) {
  delete effectsByPlayer[playerId];
}
