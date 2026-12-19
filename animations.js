import {
  M1_ANIMATION_MS,
  M2_ANIMATION_MS,
  M3_ANIMATION_MS,
  M4_ANIMATION_MS,
  DOWNSLAM_ANIMATION_MS,
  UPPERCUT_ANIMATION_MS,
  FRONT_DASH_ANIMATION_MS,
  CRATERED_VICTIM_ANIMATION_MS,
  UPPERCUT_VICTIM_ANIMATION_MS,
  RAGDOLL_VICTIM_ANIMATION_MS,
} from "./config.js";

const PARTS = [
  "TorsoNode",
  "HeadMesh",
  "ArmRightMesh",
  "ArmLeftMesh",
  "LegRightMesh",
  "LegLeftMesh",
];
/*
 * Bloxd's documented signature is api.animateEntity(entityId, animationSchema,
 * initialTimeFraction, animationSpeed). Every authored frame below is in
 * milliseconds and radians, then converted to the official timeFraction and
 * rotation.point node-timeline format here.
 */
let useCompactAnimations = false;

function createNodeTimeline(partName, durationMs, frames, frameIndexes) {
  const timeline = [];
  let lastRotation = null;
  let lastPosition = null;
  for (let i = 0; i < frameIndexes.length; i++) {
    const frame = frames[frameIndexes[i]];
    const rotation = frame[partName];
    const position = frame.positions && frame.positions[partName];
    const sameRotation = lastRotation && rotation[0] === lastRotation[0] &&
      rotation[1] === lastRotation[1] && rotation[2] === lastRotation[2];
    const samePosition = (!position && !lastPosition) || (position && lastPosition &&
      position[0] === lastPosition[0] && position[1] === lastPosition[1] && position[2] === lastPosition[2]);
    const isLast = i === frameIndexes.length - 1;
    if (i > 0 && !isLast && sameRotation && samePosition) continue;

    const keyframe = {
      timeFraction: frame.time / durationMs,
      rotation: { point: rotation },
    };
    if (position) keyframe.position = { point: position };
    timeline.push(keyframe);
    lastRotation = rotation;
    lastPosition = position || null;
  }
  return { timeline: timeline };
}

function getMovingParts(frames) {
  const active = [];
  for (let partIndex = 0; partIndex < PARTS.length; partIndex++) {
    const partName = PARTS[partIndex];
    let moves = false;
    for (let frameIndex = 0; frameIndex < frames.length; frameIndex++) {
      const rotation = frames[frameIndex][partName];
      const position = frames[frameIndex].positions && frames[frameIndex].positions[partName];
      if ((rotation && (rotation[0] !== 0 || rotation[1] !== 0 || rotation[2] !== 0)) || position) {
        moves = true;
        break;
      }
    }
    if (moves) active.push(partName);
  }
  return active.length ? active : ["TorsoNode"];
}

function buildSchema(durationMs, frames, partNames, frameIndexes) {
  const nodeAnimations = {};
  for (let i = 0; i < partNames.length; i++) {
    nodeAnimations[partNames[i]] = createNodeTimeline(
      partNames[i], durationMs, frames, frameIndexes,
    );
  }
  return { animationDurationMs: durationMs, loop: false, nodeAnimations: nodeAnimations };
}

function compactParts(frames) {
  let leadPart = "ArmRightMesh";
  let largestMotion = -1;
  for (let i = 0; i < PARTS.length; i++) {
    const partName = PARTS[i];
    if (partName === "TorsoNode" || partName === "HeadMesh") continue;
    let motion = 0;
    for (let frameIndex = 0; frameIndex < frames.length; frameIndex++) {
      const rotation = frames[frameIndex][partName];
      if (rotation) motion += Math.abs(rotation[0]) + Math.abs(rotation[1]) + Math.abs(rotation[2]);
    }
    if (motion > largestMotion) {
      largestMotion = motion;
      leadPart = partName;
    }
  }
  return ["TorsoNode", leadPart];
}

function peakFrameIndex(frames, partNames) {
  let peakIndex = 1;
  let peakMotion = -1;
  for (let frameIndex = 1; frameIndex < frames.length - 1; frameIndex++) {
    let motion = 0;
    for (let partIndex = 0; partIndex < partNames.length; partIndex++) {
      const rotation = frames[frameIndex][partNames[partIndex]];
      if (rotation) motion += Math.abs(rotation[0]) + Math.abs(rotation[1]) + Math.abs(rotation[2]);
    }
    if (motion > peakMotion) {
      peakMotion = motion;
      peakIndex = frameIndex;
    }
  }
  return peakIndex;
}

function playPoseFrames(entityId, durationMs, frames) {
  const frameIndexes = [];
  for (let i = 0; i < frames.length; i++) frameIndexes.push(i);
  const partNames = useCompactAnimations ? compactParts(frames) : getMovingParts(frames);
  try {
    api.animateEntity(entityId, buildSchema(durationMs, frames, partNames, frameIndexes), 0, 1);
  } catch (_error) {
    // Large six-node clips can exceed World Code's animation argument budget.
    // Switch once to a compact torso + lead-limb version to keep combat live.
    useCompactAnimations = true;
    const compactPartNames = compactParts(frames);
    const compactIndexes = [0, peakFrameIndex(frames, compactPartNames), frames.length - 1];
    try {
      api.animateEntity(entityId, buildSchema(durationMs, frames, compactPartNames, compactIndexes), 0, 1);
    } catch (_fallbackError) {
      // Animation is cosmetic; never let a client payload failure cancel a hit.
    }
  }
}

export function playM1Combo(playerId, step) {
  if (step === 1) {
    playPoseFrames(playerId, M1_ANIMATION_MS, [
      { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
      { time: 60, TorsoNode: [0, -0.45, 0], HeadMesh: [0.08, -0.08, 0], ArmRightMesh: [-0.8, 0.3, 0.2], ArmLeftMesh: [0.4, 0, -0.2], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
      { time: 140, TorsoNode: [0.15, 0.65, 0], HeadMesh: [-0.08, 0.1, 0], ArmRightMesh: [0.5, 0, 0.2], ArmLeftMesh: [-1.75, -0.25, 0], LegRightMesh: [0.4, 0, 0], LegLeftMesh: [-0.5, 0, 0] },
      { time: 320, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
    ]);
    return;
  }

  if (step === 2) {
    playPoseFrames(playerId, M2_ANIMATION_MS, [
      { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
      { time: 60, TorsoNode: [0, 0.5, 0], HeadMesh: [0.08, 0.08, 0], ArmRightMesh: [0.5, 0, 0.2], ArmLeftMesh: [-0.8, -0.3, -0.2], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
      { time: 140, TorsoNode: [0.15, -0.7, 0], HeadMesh: [-0.08, -0.1, 0], ArmRightMesh: [-1.85, 0.25, 0], ArmLeftMesh: [0.6, 0, -0.25], LegRightMesh: [-0.55, 0, 0], LegLeftMesh: [0.45, 0, 0] },
      { time: 320, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
    ]);
    return;
  }

  if (step === 3) {
    playPoseFrames(playerId, M3_ANIMATION_MS, [
      { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
      { time: 70, TorsoNode: [-0.45, 0.6, -0.25], HeadMesh: [-0.1, -0.12, 0.08], ArmRightMesh: [-0.2, 0, 0.2], ArmLeftMesh: [0.1, 0, -0.2], LegRightMesh: [0.2, 0, 0], LegLeftMesh: [-0.7, 0, -0.3] },
      { time: 160, TorsoNode: [0.25, 1.05, -0.35], HeadMesh: [0.1, 0.16, -0.08], ArmRightMesh: [-0.6, 0, 0.6], ArmLeftMesh: [0.5, 0, -0.8], LegRightMesh: [-0.1, 0, 0], LegLeftMesh: [-1.95, 0.35, -0.4] },
      { time: 240, TorsoNode: [0.08, 0.4, -0.12], HeadMesh: [0, 0.08, 0], ArmRightMesh: [-0.25, 0, 0.3], ArmLeftMesh: [0.2, 0, -0.35], LegRightMesh: [0.15, 0, 0], LegLeftMesh: [-0.75, 0.1, -0.15] },
      { time: 360, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
    ]);
    return;
  }

  if (step === 4) {
    playPoseFrames(playerId, M4_ANIMATION_MS, [
      { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
      { time: 80, TorsoNode: [-0.35, 0.85, 0], HeadMesh: [-0.12, 0.1, 0], ArmRightMesh: [-2.6, 0, 0.35], ArmLeftMesh: [-0.9, -0.3, 0], LegRightMesh: [0.12, 0, 0], LegLeftMesh: [0, 0, 0] },
      { time: 170, TorsoNode: [0.65, -0.85, 0], HeadMesh: [0.16, -0.1, 0], ArmRightMesh: [-0.75, 0.45, -0.3], ArmLeftMesh: [0.9, 0, -0.4], LegRightMesh: [-0.75, 0, 0], LegLeftMesh: [0.75, 0, 0] },
      { time: 280, TorsoNode: [0.55, -0.72, 0], HeadMesh: [0.14, -0.1, 0], ArmRightMesh: [-0.68, 0.4, -0.28], ArmLeftMesh: [0.82, 0, -0.36], LegRightMesh: [-0.68, 0, 0], LegLeftMesh: [0.68, 0, 0] },
      { time: 450, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
    ]);
  }
}

export function playDownslam(attackerId) {
  playPoseFrames(attackerId, DOWNSLAM_ANIMATION_MS, [
    { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
    { time: 80, TorsoNode: [-0.45, 0, 0], HeadMesh: [-0.18, 0, 0], ArmRightMesh: [-2.85, 0, 0], ArmLeftMesh: [-2.85, 0, 0], LegRightMesh: [-0.2, 0, 0], LegLeftMesh: [-0.2, 0, 0] },
    { time: 160, TorsoNode: [0.95, 0, 0], HeadMesh: [0.18, 0, 0], ArmRightMesh: [-0.55, 0, 0], ArmLeftMesh: [-0.55, 0, 0], LegRightMesh: [-0.6, 0, 0], LegLeftMesh: [-0.6, 0, 0] },
    { time: 300, TorsoNode: [0.82, 0, 0], HeadMesh: [0.15, 0, 0], ArmRightMesh: [-0.48, 0, 0], ArmLeftMesh: [-0.48, 0, 0], LegRightMesh: [-0.6, 0, 0], LegLeftMesh: [-0.6, 0, 0] },
    { time: 500, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
  ]);
}

export function playUppercut(attackerId) {
  playPoseFrames(attackerId, UPPERCUT_ANIMATION_MS, [
    { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
    { time: 60, TorsoNode: [0.4, 0.55, 0], HeadMesh: [0.12, 0.08, 0], ArmRightMesh: [1.2, 0, -0.2], ArmLeftMesh: [0.1, 0, -0.15], LegRightMesh: [0.2, 0, 0], LegLeftMesh: [0.1, 0, 0] },
    { time: 150, TorsoNode: [-0.4, -0.75, 0], HeadMesh: [-0.18, -0.1, 0], ArmRightMesh: [-2.95, 0, -0.2], ArmLeftMesh: [-0.2, 0, -0.15], LegRightMesh: [-1.15, 0, 0], LegLeftMesh: [0.1, 0, 0] },
    { time: 280, TorsoNode: [-0.32, -0.6, 0], HeadMesh: [-0.14, -0.08, 0], ArmRightMesh: [-2.4, 0, -0.18], ArmLeftMesh: [-0.16, 0, -0.12], LegRightMesh: [-0.9, 0, 0], LegLeftMesh: [0.08, 0, 0] },
    { time: 450, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
  ]);
}

export function playFrontDash(playerId) {
  playPoseFrames(playerId, FRONT_DASH_ANIMATION_MS, [
    { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
    { time: 50, TorsoNode: [0.85, 0, 0], HeadMesh: [-0.65, 0, 0], ArmRightMesh: [1.3, 0, 0.25], ArmLeftMesh: [1.3, 0, -0.25], LegRightMesh: [0.25, 0, 0], LegLeftMesh: [0.9, 0, 0] },
    { time: 220, TorsoNode: [0.82, 0, 0], HeadMesh: [-0.62, 0, 0], ArmRightMesh: [1.25, 0, 0.24], ArmLeftMesh: [1.25, 0, -0.24], LegRightMesh: [0.22, 0, 0], LegLeftMesh: [0.86, 0, 0] },
    { time: 350, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
  ]);
}

export function playCrateredVictim(playerId) {
  playPoseFrames(playerId, CRATERED_VICTIM_ANIMATION_MS, [
    { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0], positions: { TorsoNode: [0, 0, 0] } },
    { time: 100, TorsoNode: [1.45, 0, 0], HeadMesh: [0.35, 0, 0], ArmRightMesh: [0.15, 0, 1.2], ArmLeftMesh: [0.15, 0, -1.2], LegRightMesh: [-0.35, 0, 0.2], LegLeftMesh: [-0.35, 0, -0.2], positions: { TorsoNode: [0, -0.45, 0] } },
    { time: 1050, TorsoNode: [1.45, 0, 0], HeadMesh: [0.35, 0, 0], ArmRightMesh: [0.15, 0, 1.2], ArmLeftMesh: [0.15, 0, -1.2], LegRightMesh: [-0.35, 0, 0.2], LegLeftMesh: [-0.35, 0, -0.2], positions: { TorsoNode: [0, -0.45, 0] } },
    { time: 1200, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0], positions: { TorsoNode: [0, 0, 0] } },
  ]);
}

export function playUppercutVictim(playerId) {
  playPoseFrames(playerId, UPPERCUT_VICTIM_ANIMATION_MS, [
    { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
    { time: 100, TorsoNode: [0.55, 0.2, 0.3], HeadMesh: [-0.4, 0, 0], ArmRightMesh: [-1.7, 0, 0.4], ArmLeftMesh: [1.2, 0, -0.5], LegRightMesh: [1.4, 0, 0.3], LegLeftMesh: [-1.1, 0, -0.3] },
    { time: 350, TorsoNode: [1.1, 0.6, 0.8], HeadMesh: [-0.75, 0.2, 0.2], ArmRightMesh: [-2.3, 0.2, 0.7], ArmLeftMesh: [1.7, -0.1, -0.8], LegRightMesh: [1.9, 0, 0.5], LegLeftMesh: [-1.6, 0, -0.5] },
    { time: 600, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
  ]);
}

export function playRagdollVictim(playerId) {
  playPoseFrames(playerId, RAGDOLL_VICTIM_ANIMATION_MS, [
    { time: 0, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
    { time: 60, TorsoNode: [0.45, 0.25, 0.35], HeadMesh: [-0.25, 0, 0.1], ArmRightMesh: [-1.7, 0, 0.65], ArmLeftMesh: [1.4, 0, -0.7], LegRightMesh: [1.1, 0, 0.25], LegLeftMesh: [-0.8, 0, -0.25] },
    { time: 180, TorsoNode: [0.9, 0.5, 0.7], HeadMesh: [-0.55, 0.15, 0.2], ArmRightMesh: [-2.2, 0.2, 0.9], ArmLeftMesh: [1.8, -0.15, -0.9], LegRightMesh: [1.5, 0.1, 0.35], LegLeftMesh: [-1.3, -0.1, -0.35] },
    { time: 350, TorsoNode: [0, 0, 0], HeadMesh: [0, 0, 0], ArmRightMesh: [0, 0, 0], ArmLeftMesh: [0, 0, 0], LegRightMesh: [0, 0, 0], LegLeftMesh: [0, 0, 0] },
  ]);
}
