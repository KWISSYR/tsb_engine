import {
  M1_ANIMATION_MS,
  DOWNSLAM_ANIMATION_MS,
  UPPERCUT_ANIMATION_MS,
  FRONT_DASH_ANIMATION_MS,
  M1_TORSO_TWIST,
  M1_ARM_SWING,
  M2_TORSO_TWIST,
  M2_ARM_PUNCH,
  M3_TORSO_LEAN_BACK,
  M3_RIGHT_KICK,
  M4_TORSO_PITCH,
  M4_ARM_SLAM,
  DOWNSLAM_TORSO_PITCH,
  DOWNSLAM_ARM_RAISE,
  DOWNSLAM_ARM_SLAM,
  UPPERCUT_TORSO_TILT,
  UPPERCUT_ARM_LOW,
  UPPERCUT_ARM_HIGH,
  DASH_TORSO_PITCH,
  DASH_ARM_SWEEP,
  DOWNSLAM_KNOCKBACK_X,
  DOWNSLAM_KNOCKBACK_Y,
  DOWNSLAM_KNOCKBACK_Z,
  UPPERCUT_KNOCKBACK_X,
  UPPERCUT_KNOCKBACK_Y,
  UPPERCUT_KNOCKBACK_Z,
} from "./config.js";

const REST_ROTATION = [0, 0, 0];

/*
 * Bloxd's documented API takes one entity animation schema, not a part name
 * and raw keyframes: api.animateEntity(entityId, animation, initialTimeFraction,
 * animationSpeed). This adapter keeps the requested, readable millisecond /
 * radians keyframes in move definitions and converts them to the official
 * nodeAnimations timeline format (timeFraction + rotation.point).
 */
function playParts(entityId, durationMs, parts) {
  const nodeAnimations = {};

  for (const partName in parts) {
    const frames = parts[partName];
    const timeline = frames.map(function (frame) {
      const converted = {
        timeFraction: frame.time / durationMs,
        rotation: { point: frame.rotation },
      };
      if (frame.position) converted.position = { point: frame.position };
      return converted;
    });
    nodeAnimations[partName] = { timeline: timeline };
  }

  api.animateEntity(entityId, {
    animationDurationMs: durationMs,
    loop: false,
    nodeAnimations: nodeAnimations,
  }, 0, 1);
}

function twoKeyframes(durationMs, middleTime, middleRotation) {
  return [
    { time: 0, rotation: REST_ROTATION },
    { time: middleTime, rotation: middleRotation },
    { time: durationMs, rotation: REST_ROTATION },
  ];
}

/** Play one of the four ordered M1 combo swings. `step` must be 1 through 4. */
export function playM1Combo(playerId, step) {
  if (step === 1) {
    playParts(playerId, M1_ANIMATION_MS, {
      TorsoNode: twoKeyframes(M1_ANIMATION_MS, 125, [0, M1_TORSO_TWIST, 0]),
      ArmLeftMesh: [
        { time: 0, rotation: REST_ROTATION },
        { time: 105, rotation: [-0.28, 0, -M1_ARM_SWING] },
        { time: 210, rotation: [-0.08, 0, 0.34] },
        { time: M1_ANIMATION_MS, rotation: REST_ROTATION },
      ],
    });
    return;
  }

  if (step === 2) {
    playParts(playerId, M1_ANIMATION_MS, {
      TorsoNode: twoKeyframes(M1_ANIMATION_MS, 125, [0, M2_TORSO_TWIST, 0]),
      ArmRightMesh: [
        { time: 0, rotation: REST_ROTATION },
        { time: 100, rotation: [-0.22, 0, 0.42] },
        { time: 205, rotation: [M2_ARM_PUNCH, 0, 0] },
        { time: M1_ANIMATION_MS, rotation: REST_ROTATION },
      ],
    });
    return;
  }

  if (step === 3) {
    playParts(playerId, M1_ANIMATION_MS + 80, {
      TorsoNode: twoKeyframes(M1_ANIMATION_MS + 80, 145, [M3_TORSO_LEAN_BACK, 0, 0]),
      LegRightMesh: [
        { time: 0, rotation: REST_ROTATION },
        { time: 125, rotation: [0.18, 0, 0] },
        { time: 250, rotation: [M3_RIGHT_KICK, 0, 0] },
        { time: M1_ANIMATION_MS + 80, rotation: REST_ROTATION },
      ],
    });
    return;
  }

  if (step === 4) {
    playParts(playerId, M1_ANIMATION_MS + 180, {
      TorsoNode: twoKeyframes(M1_ANIMATION_MS + 180, 155, [M4_TORSO_PITCH, 0, 0]),
      ArmRightMesh: [
        { time: 0, rotation: REST_ROTATION },
        { time: 145, rotation: [-1.45, 0, 0.16] },
        { time: 270, rotation: [M4_ARM_SLAM, 0, 0.08] },
        { time: M1_ANIMATION_MS + 180, rotation: REST_ROTATION },
      ],
      ArmLeftMesh: [
        { time: 0, rotation: REST_ROTATION },
        { time: 145, rotation: [-1.45, 0, -0.16] },
        { time: 270, rotation: [M4_ARM_SLAM, 0, -0.08] },
        { time: M1_ANIMATION_MS + 180, rotation: REST_ROTATION },
      ],
    });
  }
}

/** Heavy overhead double-axe-handle hit with a downward victim impulse. */
export function playDownslam(attackerId, targetId) {
  playParts(attackerId, DOWNSLAM_ANIMATION_MS, {
    TorsoNode: [
      { time: 0, rotation: REST_ROTATION },
      { time: 205, rotation: [-0.34, 0, 0] },
      { time: 390, rotation: [DOWNSLAM_TORSO_PITCH, 0, 0] },
      { time: DOWNSLAM_ANIMATION_MS, rotation: REST_ROTATION },
    ],
    ArmRightMesh: [
      { time: 0, rotation: REST_ROTATION },
      { time: 180, rotation: [DOWNSLAM_ARM_RAISE, 0, 0.12] },
      { time: 370, rotation: [DOWNSLAM_ARM_SLAM, 0, 0.08] },
      { time: DOWNSLAM_ANIMATION_MS, rotation: REST_ROTATION },
    ],
    ArmLeftMesh: [
      { time: 0, rotation: REST_ROTATION },
      { time: 180, rotation: [DOWNSLAM_ARM_RAISE, 0, -0.12] },
      { time: 370, rotation: [DOWNSLAM_ARM_SLAM, 0, -0.08] },
      { time: DOWNSLAM_ANIMATION_MS, rotation: REST_ROTATION },
    ],
  });

  api.applyImpulse(
    targetId,
    DOWNSLAM_KNOCKBACK_X,
    DOWNSLAM_KNOCKBACK_Y,
    DOWNSLAM_KNOCKBACK_Z,
  );
}

/** Rising uppercut sweep with an upward victim impulse. */
export function playUppercut(attackerId, targetId) {
  playParts(attackerId, UPPERCUT_ANIMATION_MS, {
    TorsoNode: [
      { time: 0, rotation: REST_ROTATION },
      { time: 150, rotation: [0.16, 0, 0] },
      { time: 315, rotation: [UPPERCUT_TORSO_TILT, 0, 0] },
      { time: UPPERCUT_ANIMATION_MS, rotation: REST_ROTATION },
    ],
    ArmRightMesh: [
      { time: 0, rotation: REST_ROTATION },
      { time: 130, rotation: [UPPERCUT_ARM_LOW, 0, 0.12] },
      { time: 285, rotation: [UPPERCUT_ARM_HIGH, 0, 0] },
      { time: UPPERCUT_ANIMATION_MS, rotation: REST_ROTATION },
    ],
  });

  api.applyImpulse(
    targetId,
    UPPERCUT_KNOCKBACK_X,
    UPPERCUT_KNOCKBACK_Y,
    UPPERCUT_KNOCKBACK_Z,
  );
}

/** Short forward lunge pose, used by the tick-driven horizontal dash detector. */
export function playFrontDash(playerId) {
  const holdTime = 125;
  playParts(playerId, FRONT_DASH_ANIMATION_MS, {
    TorsoNode: [
      { time: 0, rotation: REST_ROTATION },
      { time: 80, rotation: [DASH_TORSO_PITCH, 0, 0] },
      { time: holdTime, rotation: [DASH_TORSO_PITCH, 0, 0] },
      { time: FRONT_DASH_ANIMATION_MS, rotation: REST_ROTATION },
    ],
    ArmRightMesh: [
      { time: 0, rotation: REST_ROTATION },
      { time: 80, rotation: [0.22, 0, DASH_ARM_SWEEP] },
      { time: holdTime, rotation: [0.22, 0, DASH_ARM_SWEEP] },
      { time: FRONT_DASH_ANIMATION_MS, rotation: REST_ROTATION },
    ],
    ArmLeftMesh: [
      { time: 0, rotation: REST_ROTATION },
      { time: 80, rotation: [0.22, 0, -DASH_ARM_SWEEP] },
      { time: holdTime, rotation: [0.22, 0, -DASH_ARM_SWEEP] },
      { time: FRONT_DASH_ANIMATION_MS, rotation: REST_ROTATION },
    ],
  });
}
