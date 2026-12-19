/*
 * Combat timings use milliseconds; rotation arrays use radians; impulse values
 * are passed directly to api.applyImpulse. Tune durations and forces here.
 */

// M1 input and combo timing.
export const MIN_SWING_INTERVAL_MS = 350;
export const COMBO_RESET_MS = 1400;
export const ATTACK_ENDLAG_MS = 1100;
export const HIT_ASSOCIATION_WINDOW_MS = 750;
export const ATTACK_INPUT_DEBOUNCE_MS = 100;

// Animation lengths (ms) match the final keyframe times in animations.js.
export const M1_ANIMATION_MS = 320;
export const M2_ANIMATION_MS = 320;
export const M3_ANIMATION_MS = 360;
export const M4_ANIMATION_MS = 450;
export const DOWNSLAM_ANIMATION_MS = 500;
export const UPPERCUT_ANIMATION_MS = 450;
export const FRONT_DASH_ANIMATION_MS = 350;
export const CRATERED_VICTIM_ANIMATION_MS = 1200;
export const UPPERCUT_VICTIM_ANIMATION_MS = 600;

// Aerial move trigger thresholds (vertical velocity units from api.getVelocity).
export const FALLING_Y_VELOCITY_THRESHOLD = -0.08;
export const RISING_Y_VELOCITY_THRESHOLD = 0.08;
export const JUMP_UPPERCUT_WINDOW_MS = 350;

// Hitstun / control lock durations.
export const M1_HITSTUN_MS = 550;
export const DOWNSLAM_GROUND_PIN_MS = 1200;
export const UPPERCUT_APEX_DELAY_MS = 350;
export const UPPERCUT_APEX_HOLD_MS = 100;

// Hit and movement impulses. Values are Bloxd physics impulses, not SI units.
export const M1_LUNGE_FORCE = 0.22;
export const M1_VICTIM_MICRO_IMPULSE = 0.10;
export const M4_LAUNCH_HORIZONTAL_FORCE = 1.6;
export const M4_LAUNCH_VERTICAL_FORCE = 0.35;
export const DOWNSLAM_IMPULSE_Y = -1.8;
export const UPPERCUT_IMPULSE_Y = 1.45;
export const DASH_IMPULSE_FORCE = 1.35;

// Dash input. Human hotbar slot 9 is API index 8 (indices are zero-based).
// Use a real Bloxd item as the slot token; Diamond is the default example.
export const DASH_HOTBAR_SLOT_INDEX = 8;
export const DASH_ITEM_NAME = "Diamond";
export const DASH_COOLDOWN_MS = 2500;
export const DASH_CROUCH_TAP_WINDOW_MS = 550;
export const DASH_MIN_HORIZONTAL_SPEED = 7;
export const DASH_SPEED_SPIKE = 3.5;
