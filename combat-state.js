import { JUMP_UPPERCUT_WINDOW_MS } from "./config.js";

const combatStates = Object.create(null);

export function getCombatState(playerId) {
  let state = combatStates[playerId];
  if (!state) {
    state = combatStates[playerId] = {
      comboCount: 1,
      lastAttackAt: 0,
      lastHitTime: 0,
      attackLockoutUntil: 0,
      activeAttack: null,
      jumpHeldUntil: 0,
      hitstunUntil: 0,
      hitstunKind: null,
      ragdollUntil: 0,
      evasiveCooldownUntil: 0,
      evasiveLockedUntil: 0,
      dashCooldowns: {
        frontBackUntil: 0,
        sideUntil: 0,
        backBypassUntil: 0,
      },
      activeDash: null,
      isBlocking: false,
      wasCrouching: false,
      blockStartedAt: 0,
      parryUntil: 0,
      lastEnderAt: 0,
      lastEnderTarget: null,
      lastCrouchTapAt: 0,
      lastHorizontalSpeed: 0,
      lastPrimaryClickAt: 0,
      originalSpeedMultiplier: null,
      forcedSpeedMultiplier: null,
      originalAirAccScale: null,
      originalGroundFrictionScale: null,
      lastGroundContactAt: 0,
      groundPinPendingUntil: 0,
      groundPinUntil: 0,
      apexHoldFrom: 0,
      apexHoldUntil: 0,
      suppressedDamageTarget: null,
      suppressedDamageUntil: 0,
    };
  }
  return state;
}

export function markJumpInput(playerId, now) {
  const state = getCombatState(playerId);
  state.jumpHeldUntil = now + JUMP_UPPERCUT_WINDOW_MS;
}

export function removeCombatState(playerId) {
  delete combatStates[playerId];
}

export function getCombatStateTable() {
  return combatStates;
}
