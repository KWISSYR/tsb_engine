/*
 * Tunable settings for the modular TSB-inspired combat animations.
 *
 * Animation durations are milliseconds: smaller numbers make moves faster,
 * larger numbers make them slower. Rotation angles are radians (not degrees):
 * increase their absolute value for a wider swing, or flip the sign to reverse it.
 * Knockback values are impulses passed directly to api.applyImpulse; increase
 * their absolute value for stronger launches/slams. Keep impulses modest to
 * avoid sending players out of the playable area.
 */

// Combo chain. Four hits are played in order; inactivity resets the chain.
export const COMBO_RESET_MS = 1500;

// Attack animation lengths in milliseconds.
export const M1_ANIMATION_MS = 380;
export const DOWNSLAM_ANIMATION_MS = 620;
export const UPPERCUT_ANIMATION_MS = 520;
export const FRONT_DASH_ANIMATION_MS = 420;

// Radial pose tuning (radians). Positive/negative signs determine direction.
export const M1_TORSO_TWIST = 0.42;
export const M1_ARM_SWING = 1.72;
export const M2_TORSO_TWIST = -0.46;
export const M2_ARM_PUNCH = -1.88;
export const M3_TORSO_LEAN_BACK = -0.38;
export const M3_RIGHT_KICK = -1.95;
export const M4_TORSO_PITCH = 0.58;
export const M4_ARM_SLAM = 1.92;
export const DOWNSLAM_TORSO_PITCH = 0.72;
export const DOWNSLAM_ARM_RAISE = -2.35;
export const DOWNSLAM_ARM_SLAM = 1.82;
export const UPPERCUT_TORSO_TILT = -0.42;
export const UPPERCUT_ARM_LOW = 1.72;
export const UPPERCUT_ARM_HIGH = -1.95;
export const DASH_TORSO_PITCH = 0.92;
export const DASH_ARM_SWEEP = 1.48;

// Aerial move thresholds in blocks/second, matching api.getVelocity's Y value.
export const FALLING_Y_VELOCITY_THRESHOLD = -0.1;
export const RISING_Y_VELOCITY_THRESHOLD = 0.1;

// Impulses (blocks/second-like game impulse units) applied to the victim.
export const DOWNSLAM_KNOCKBACK_X = 0;
export const DOWNSLAM_KNOCKBACK_Y = -8;
export const DOWNSLAM_KNOCKBACK_Z = 0;
export const UPPERCUT_KNOCKBACK_X = 0;
export const UPPERCUT_KNOCKBACK_Y = 10;
export const UPPERCUT_KNOCKBACK_Z = 0;

// Dash detection/cooldown. A dash needs a sharp increase in horizontal speed
// as well as exceeding the minimum speed, which avoids animating normal strolls.
export const DASH_MIN_HORIZONTAL_SPEED = 7;
export const DASH_SPEED_SPIKE = 3.5;
export const DASH_COOLDOWN_MS = 700;
