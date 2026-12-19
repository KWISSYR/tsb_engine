import {
  COMBO_RESET_MS,
  FALLING_Y_VELOCITY_THRESHOLD,
  RISING_Y_VELOCITY_THRESHOLD,
  DASH_MIN_HORIZONTAL_SPEED,
  DASH_SPEED_SPIKE,
  DASH_COOLDOWN_MS,
} from "./config.js";
import {
  playM1Combo,
  playDownslam,
  playUppercut,
  playFrontDash,
} from "./animations.js";

/*
 * Per-player state is created lazily and removed when a player leaves.
 * dashCooldown is an absolute Date.now() timestamp; lastHorizontalSpeed is
 * retained to detect a sudden horizontal-velocity increase in tick().
 */
const combatState = Object.create(null);

function getCombatState(playerId) {
  let state = combatState[playerId];
  if (!state) {
    state = combatState[playerId] = {
      comboCount: 1,
      lastHitTime: 0,
      dashCooldown: 0,
      lastHorizontalSpeed: 0,
    };
  }
  return state;
}

function getVerticalVelocity(playerId) {
  const velocity = api.getVelocity(playerId);
  return velocity && typeof velocity[1] === "number" ? velocity[1] : 0;
}

function isFallingAndAirborne(playerId, verticalVelocity) {
  if (verticalVelocity >= FALLING_Y_VELOCITY_THRESHOLD) return false;

  // isOnGround is not currently listed in the official API reference. Use it
  // when present in a runtime; otherwise a falling Y velocity is the reliable
  // documented signal available here for an airborne downslam.
  if (typeof api.isOnGround === "function") {
    try {
      return !api.isOnGround(playerId);
    } catch (_error) {
      // Fall back to the velocity signal if a partially supported method fails.
    }
  }
  return true;
}

/* Bloxd World Code callback: fixed timestep, documented as 20 calls per second. */
tick = function tick(_ms) {
  const playerIds = api.getPlayerIds();
  const now = Date.now();

  for (let i = 0; i < playerIds.length; i++) {
    const playerId = playerIds[i];
    const state = getCombatState(playerId);
    let velocity;
    try {
      velocity = api.getVelocity(playerId);
    } catch (_error) {
      continue;
    }
    const vx = velocity && typeof velocity[0] === "number" ? velocity[0] : 0;
    const vz = velocity && typeof velocity[2] === "number" ? velocity[2] : 0;
    const horizontalSpeed = Math.sqrt(vx * vx + vz * vz);
    const speedIncrease = horizontalSpeed - state.lastHorizontalSpeed;

    if (
      now >= state.dashCooldown &&
      horizontalSpeed >= DASH_MIN_HORIZONTAL_SPEED &&
      speedIncrease >= DASH_SPEED_SPIKE
    ) {
      playFrontDash(playerId);
      state.dashCooldown = now + DASH_COOLDOWN_MS;
    }

    state.lastHorizontalSpeed = horizontalSpeed;
  }
};

/*
 * Official callback parameters include damageInfo as an optional seventh
 * argument in current docs. The first six are the commonly used signature.
 */
onPlayerDamagingOtherPlayer = function onPlayerDamagingOtherPlayer(
  attackingPlayer,
  damagedPlayer,
  _damageDealt,
  _withItem,
  _bodyPartHit,
  _damagerDbId,
  _damageInfo,
) {
  // The official callback docs note that attackingPlayer can equal the victim
  // when the original damager has left (for example, a lingering spike hit).
  if (!attackingPlayer || attackingPlayer === damagedPlayer) return;

  const now = Date.now();
  const state = getCombatState(attackingPlayer);
  if (now - state.lastHitTime > COMBO_RESET_MS) state.comboCount = 1;
  state.lastHitTime = now;

  let verticalVelocity = 0;
  try {
    verticalVelocity = getVerticalVelocity(attackingPlayer);
  } catch (_error) {
    // Keep ordinary M1s functional if velocity is unavailable for this hit.
    verticalVelocity = 0;
  }

  if (isFallingAndAirborne(attackingPlayer, verticalVelocity)) {
    playDownslam(attackingPlayer, damagedPlayer);
    state.comboCount = 1;
    return;
  }

  if (verticalVelocity > RISING_Y_VELOCITY_THRESHOLD) {
    playUppercut(attackingPlayer, damagedPlayer);
    state.comboCount = 1;
    return;
  }

  playM1Combo(attackingPlayer, state.comboCount);
  state.comboCount = state.comboCount === 4 ? 1 : state.comboCount + 1;
};

/* Delete all per-player tracking when the engine reports a disconnect. */
onPlayerLeave = function onPlayerLeave(playerId) {
  delete combatState[playerId];
};
