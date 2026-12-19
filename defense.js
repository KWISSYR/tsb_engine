import {
  FRONTAL_BLOCK_DOT_THRESHOLD,
  PARRY_WINDOW_MS,
} from "./config.js";
import { getCombatState } from "./combat-state.js";
import { applyCounterStun } from "./physics.js";

function getFrontalDot(attackerId, defenderId) {
  try {
    const attackerPos = api.getPosition(attackerId);
    const defenderPos = api.getPosition(defenderId);
    const facingInfo = api.getPlayerFacingInfo(defenderId);
    if (!attackerPos || !defenderPos || !facingInfo || !facingInfo.dir) return -1;

    const dx = attackerPos[0] - defenderPos[0];
    const dz = attackerPos[2] - defenderPos[2];
    const toAttackerLength = Math.sqrt(dx * dx + dz * dz);
    const fx = facingInfo.dir[0];
    const fz = facingInfo.dir[2];
    const facingLength = Math.sqrt(fx * fx + fz * fz);
    if (toAttackerLength < 0.0001 || facingLength < 0.0001) return -1;
    return (dx * fx + dz * fz) / (toAttackerLength * facingLength);
  } catch (_error) {
    return -1;
  }
}

export function updateDefenseInput(playerId, now) {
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

function movePiercesBlock(moveType) {
  return moveType === "m4" || moveType === "uppercut" || moveType === "downslam" || moveType === "shove";
}

export function resolveDefense(attackerId, defenderId, moveType, now) {
  const defender = getCombatState(defenderId);
  if (movePiercesBlock(moveType)) return null;
  if (!defender.isBlocking && now > defender.parryUntil) return null;
  if (getFrontalDot(attackerId, defenderId) < FRONTAL_BLOCK_DOT_THRESHOLD) return null;

  if (now <= defender.parryUntil) {
    applyCounterStun(attackerId, defenderId, now);
    defender.parryUntil = 0;
    return "parry";
  }
  return defender.isBlocking ? "block" : null;
}
