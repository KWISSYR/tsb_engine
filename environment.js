import {
  WALL_COMBO_BONUS_DAMAGE,
  WALL_COMBO_WINDOW_MS,
  WALL_COMBO_MAX_REGEN_QUEUE,
  WALL_COMBO_PARTICLE_COUNT,
  WALL_COMBO_UNBREAKABLE,
  WALL_COMBO_BLOCK_REGEN_MS,
} from "./config.js";
import { getCombatState } from "./combat-state.js";

const regenerationQueue = [];
const unbreakableBlocks = Object.create(null);
for (let i = 0; i < WALL_COMBO_UNBREAKABLE.length; i++) {
  unbreakableBlocks[WALL_COMBO_UNBREAKABLE[i]] = true;
}

function isBreakable(blockName) {
  return !!blockName && !unbreakableBlocks[blockName];
}

function directionToTarget(attackerId, targetId) {
  try {
    const velocity = api.getVelocity(targetId);
    const vx = velocity && typeof velocity[0] === "number" ? velocity[0] : 0;
    const vz = velocity && typeof velocity[2] === "number" ? velocity[2] : 0;
    const speed = Math.sqrt(vx * vx + vz * vz);
    if (speed > 0.25) return [vx / speed, 0, vz / speed];
  } catch (_error) {
    // Use the attacker camera direction below.
  }
  try {
    const facing = api.getPlayerFacingInfo(attackerId);
    if (facing && facing.dir) {
      const length = Math.sqrt(facing.dir[0] * facing.dir[0] + facing.dir[2] * facing.dir[2]);
      if (length > 0.0001) return [facing.dir[0] / length, 0, facing.dir[2] / length];
    }
  } catch (_error) {
    // Fall through to a stable forward direction.
  }
  return [0, 0, 1];
}

function queueRegeneration(x, y, z, blockName, dueAt) {
  if (regenerationQueue.length >= WALL_COMBO_MAX_REGEN_QUEUE) return;
  regenerationQueue.push({ x: x, y: y, z: z, blockName: blockName, dueAt: dueAt });
}

function spawnWallDebris(x, y, z) {
  try {
    api.playParticleEffect({
      dir1: [-2, -1, -2],
      dir2: [2, 3, 2],
      pos1: [x + 0.1, y + 0.1, z + 0.1],
      pos2: [x + 0.9, y + 0.9, z + 0.9],
      texture: "square_particle",
      minLifeTime: 0.2,
      maxLifeTime: 0.65,
      minEmitPower: 1,
      maxEmitPower: 3,
      minSize: 0.12,
      maxSize: 0.28,
      manualEmitCount: WALL_COMBO_PARTICLE_COUNT,
      gravity: [0, -8, 0],
      colorGradients: [
        { timeFraction: 0, minColor: [145, 135, 125, 1], maxColor: [210, 195, 175, 1] },
      ],
      velocityGradients: [{ timeFraction: 0, factor: 1, factor2: 1 }],
      blendMode: 1,
    }, null);
    api.broadcastSound("thud", 0.8, 0.9, {
      playerIdOrPos: [x + 0.5, y + 0.5, z + 0.5],
      maxHearDist: 28,
    }, null);
  } catch (_error) {
    // FX are optional; block damage must remain independent of VFX errors.
  }
}

function tryBreakWallBlock(x, y, z, now) {
  let blockName;
  try {
    blockName = api.getBlock([x, y, z]);
  } catch (_error) {
    return false;
  }
  if (!isBreakable(blockName) || regenerationQueue.length >= WALL_COMBO_MAX_REGEN_QUEUE) return false;

  try {
    api.setBlock([x, y, z], "Air");
  } catch (_error) {
    return false;
  }
  queueRegeneration(x, y, z, blockName, now + WALL_COMBO_BLOCK_REGEN_MS);
  spawnWallDebris(x, y, z);
  return true;
}

export function tryWallCombo(attackerId, now) {
  const attacker = getCombatState(attackerId);
  const targetId = attacker.lastEnderTarget;
  if (!targetId || now - attacker.lastEnderAt > WALL_COMBO_WINDOW_MS || now < attacker.lastEnderAt) return false;

  let targetPosition;
  try {
    targetPosition = api.getPosition(targetId);
  } catch (_error) {
    return false;
  }
  if (!targetPosition || targetPosition.length < 3) return false;
  const direction = directionToTarget(attackerId, targetId);
  const baseX = Math.floor(targetPosition[0] + direction[0] * 0.9);
  const baseY = Math.floor(targetPosition[1] + 0.4);
  const baseZ = Math.floor(targetPosition[2] + direction[2] * 0.9);

  let wallX = baseX;
  let wallY = baseY;
  let wallZ = baseZ;
  let wallBlock = "Air";
  for (let height = 0; height < 3; height++) {
    try {
      wallBlock = api.getBlock([baseX, baseY + height, baseZ]);
    } catch (_error) {
      wallBlock = "Air";
    }
    if (isBreakable(wallBlock)) {
      wallX = baseX;
      wallY = baseY + height;
      wallZ = baseZ;
      break;
    }
    wallBlock = "Air";
  }
  if (!isBreakable(wallBlock)) return false;

  try {
    api.applyMeleeHit(attackerId, targetId, direction, null, {
      damage: WALL_COMBO_BONUS_DAMAGE,
      horizontalKbMultiplier: 0.35,
      verticalKbMultiplier: 0.15,
    });
  } catch (_error) {
    // The follow-up is still allowed to produce terrain impact if damage fails.
  }
  try {
    api.applyImpulse(targetId, 0, -0.75, 0);
  } catch (_error) {
    // The victim may have left during the callback.
  }

  tryBreakWallBlock(wallX, wallY, wallZ, now);
  // Break one additional voxel above when the wall is at least two blocks tall.
  tryBreakWallBlock(wallX, wallY + 1, wallZ, now);
  attacker.lastEnderAt = 0;
  attacker.lastEnderTarget = null;
  return true;
}

export function tickEnvironment(now) {
  for (let i = regenerationQueue.length - 1; i >= 0; i--) {
    const entry = regenerationQueue[i];
    if (now < entry.dueAt) continue;
    regenerationQueue.splice(i, 1);
    try {
      if (api.getBlock([entry.x, entry.y, entry.z]) === "Air") {
        api.setBlock([entry.x, entry.y, entry.z], entry.blockName);
      }
    } catch (_error) {
      // Don't retry unloaded or changed terrain indefinitely.
    }
  }
}
