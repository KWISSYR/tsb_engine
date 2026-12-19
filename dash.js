import {
  DASH_FRONT_BACK_COOLDOWN_MS,
  DASH_SIDE_COOLDOWN_MS,
  DASH_CANCEL_BACK_BYPASS_MS,
  DASH_DURATION_MS,
  DASH_CURVE_SPEED,
  DASH_CURVE_BLEND,
  DASH_MIN_DIRECTIONAL_SPEED,
  DASH_IMPULSE_FORCE,
  DASH_AIR_ACC_SCALE,
  DASH_GROUND_FRICTION_SCALE,
} from "./config.js";
import { getCombatState } from "./combat-state.js";
import { cancelPlayerHitstun } from "./physics.js";
import { playFrontDash } from "./animations.js";
import { tryWallCombo } from "./environment.js";

function getFacing(playerId) {
  try {
    const info = api.getPlayerFacingInfo(playerId);
    if (info && info.dir) {
      const length = Math.sqrt(info.dir[0] * info.dir[0] + info.dir[2] * info.dir[2]);
      if (length > 0.0001) return [info.dir[0] / length, 0, info.dir[2] / length];
    }
  } catch (_error) {
    // Stable default direction below.
  }
  return [0, 0, 1];
}

function inferDashDirection(playerId, state, now) {
  if (state.hitstunKind === "m1" && state.hitstunUntil > now) return "forward";
  let velocity = [0, 0, 0];
  try {
    velocity = api.getVelocity(playerId) || velocity;
  } catch (_error) {
    return "forward";
  }
  const vx = velocity[0] || 0;
  const vz = velocity[2] || 0;
  const speed = Math.sqrt(vx * vx + vz * vz);
  if (speed < DASH_MIN_DIRECTIONAL_SPEED) return "forward";

  const facing = getFacing(playerId);
  const forwardDot = (vx * facing[0] + vz * facing[2]) / speed;
  if (forwardDot > 0.55) return "forward";
  if (forwardDot < -0.55) return "backward";
  const right = [facing[2], 0, -facing[0]];
  return vx * right[0] + vz * right[2] >= 0 ? "right" : "left";
}

function directionVector(playerId, dashDirection) {
  const facing = getFacing(playerId);
  if (dashDirection === "backward") return [-facing[0], 0, -facing[2]];
  if (dashDirection === "right") return [facing[2], 0, -facing[0]];
  if (dashDirection === "left") return [-facing[2], 0, facing[0]];
  return facing;
}

function setDashOptions(playerId, state) {
  try {
    if (state.originalAirAccScale === null) {
      const value = api.getClientOption(playerId, "airAccScale");
      state.originalAirAccScale = typeof value === "number" ? value : 1;
    }
    api.setClientOption(playerId, "airAccScale", DASH_AIR_ACC_SCALE);
  } catch (_error) {
    state.originalAirAccScale = null;
  }
  try {
    if (state.originalGroundFrictionScale === null) {
      const value = api.getClientOption(playerId, "groundFrictionScale");
      state.originalGroundFrictionScale = typeof value === "number" ? value : 1;
    }
    api.setClientOption(playerId, "groundFrictionScale", DASH_GROUND_FRICTION_SCALE);
  } catch (_error) {
    state.originalGroundFrictionScale = null;
  }
}

function restoreDashOptions(playerId, state) {
  if (state.originalAirAccScale !== null) {
    try { api.setClientOption(playerId, "airAccScale", state.originalAirAccScale); } catch (_error) { /* leaving */ }
    state.originalAirAccScale = null;
  }
  if (state.originalGroundFrictionScale !== null) {
    try { api.setClientOption(playerId, "groundFrictionScale", state.originalGroundFrictionScale); } catch (_error) { /* leaving */ }
    state.originalGroundFrictionScale = null;
  }
}

export function tryDirectionalDash(playerId, requestedDirection, now) {
  const state = getCombatState(playerId);
  const direction = requestedDirection || inferDashDirection(playerId, state, now);
  const isSideDash = direction === "left" || direction === "right";
  const cancelsM1Stun = direction === "forward" &&
    state.hitstunKind === "m1" && state.hitstunUntil > now;

  if (isSideDash) {
    if (now < state.dashCooldowns.sideUntil) return false;
    state.dashCooldowns.sideUntil = now + DASH_SIDE_COOLDOWN_MS;
  } else {
    const bypassBackCooldown = direction === "backward" && now < state.dashCooldowns.backBypassUntil;
    if (now < state.dashCooldowns.frontBackUntil && !bypassBackCooldown && !cancelsM1Stun) return false;
    state.dashCooldowns.frontBackUntil = now + DASH_FRONT_BACK_COOLDOWN_MS;
  }

  if (cancelsM1Stun) {
    cancelPlayerHitstun(playerId);
    state.dashCooldowns.backBypassUntil = now + DASH_CANCEL_BACK_BYPASS_MS;
    // Keep the normal front/back cooldown, but grant a three-second backdash bypass.
  }

  const vector = directionVector(playerId, direction);
  let velocity = [0, 0, 0];
  try { velocity = api.getVelocity(playerId) || velocity; } catch (_error) { /* use zero */ }
  const speed = Math.max(
    DASH_CURVE_SPEED,
    Math.sqrt((velocity[0] || 0) * (velocity[0] || 0) + (velocity[2] || 0) * (velocity[2] || 0)) + DASH_IMPULSE_FORCE,
  );
  state.activeDash = { direction: direction, endsAt: now + DASH_DURATION_MS, speed: speed };
  setDashOptions(playerId, state);
  playFrontDash(playerId);
  try {
    const impulse = DASH_IMPULSE_FORCE * (direction === "forward" ? 1 : 0.8);
    api.applyImpulse(playerId, vector[0] * impulse, 0, vector[2] * impulse);
  } catch (_error) {
    // The dash animation and cooldown still progress if physics is unavailable.
  }

  if (direction === "forward") tryWallCombo(playerId, now);
  return true;
}

export function updateDashMotion(playerId, state, now) {
  const dash = state.activeDash;
  if (!dash) return;
  if (now >= dash.endsAt) {
    state.activeDash = null;
    restoreDashOptions(playerId, state);
    return;
  }

  const vector = directionVector(playerId, dash.direction);
  let velocity;
  try {
    velocity = api.getVelocity(playerId);
  } catch (_error) {
    return;
  }
  if (!velocity) return;
  const blend = DASH_CURVE_BLEND;
  const desiredX = vector[0] * dash.speed;
  const desiredZ = vector[2] * dash.speed;
  const currentX = typeof velocity[0] === "number" ? velocity[0] : 0;
  const currentY = typeof velocity[1] === "number" ? velocity[1] : 0;
  const currentZ = typeof velocity[2] === "number" ? velocity[2] : 0;
  try {
    api.setVelocity(
      playerId,
      currentX * (1 - blend) + desiredX * blend,
      currentY,
      currentZ * (1 - blend) + desiredZ * blend,
    );
  } catch (_error) {
    // Player may have left between the dash callback and tick.
  }
}
