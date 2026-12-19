/* All durations are milliseconds; vectors/angles and forces use Bloxd units. */

// M1 chain, whiff cadence, and recovery.
export const MIN_SWING_INTERVAL_MS = 350;
export const COMBO_RESET_MS = 1400;
export const ATTACK_ENDLAG_MS = 1100;
export const HIT_ASSOCIATION_WINDOW_MS = 750;
export const ATTACK_INPUT_DEBOUNCE_MS = 90;
export const JUMP_UPPERCUT_WINDOW_MS = 700;
export const FALLING_Y_VELOCITY_THRESHOLD = -0.08;
export const RISING_Y_VELOCITY_THRESHOLD = 0.08;

// Authored animation durations match their final frame times.
export const M1_ANIMATION_MS = 320;
export const M2_ANIMATION_MS = 320;
export const M3_ANIMATION_MS = 360;
export const M4_ANIMATION_MS = 450;
export const DOWNSLAM_ANIMATION_MS = 500;
export const UPPERCUT_ANIMATION_MS = 450;
export const FRONT_DASH_ANIMATION_MS = 350;
export const CRATERED_VICTIM_ANIMATION_MS = 1200;
export const UPPERCUT_VICTIM_ANIMATION_MS = 600;
export const RAGDOLL_VICTIM_ANIMATION_MS = 350;

// Damage and control states.
export const M1_HITSTUN_MS = 550;
export const HITSTUN_SPEED_MULTIPLIER = 0.15;
export const M4_RAGDOLL_MS = 900;
export const DOWNSLAM_GROUND_PIN_MS = 1200;
export const DOWNSLAM_LANDING_WINDOW_MS = 2500;
export const UPPERCUT_APEX_DELAY_MS = 350;
export const UPPERCUT_APEX_HOLD_MS = 100;
export const EVASIVE_COOLDOWN_MS = 5000;
export const EVASIVE_INPUT_LOCK_MS = 200;
export const EVASIVE_UP_IMPULSE = 0.8;
export const EVASIVE_BACK_IMPULSE = 1.4;
export const PARRY_WINDOW_MS = 220;
export const PARRY_COUNTER_STUN_MS = 850;
export const PARRY_COUNTER_IMPULSE = 1.4;
export const PARRY_COUNTER_DAMAGE = 5;
export const PARRY_COUNTER_HORIZONTAL_KB = 1.4;
export const PARRY_COUNTER_VERTICAL_KB = 0.65;
export const PARRY_COUNTER_ITEM_NAME = "Iron Sword";
export const FRONTAL_BLOCK_DOT_THRESHOLD = 0;

// Hit/launch impulses.
export const M1_LUNGE_FORCE = 0.22;
export const M1_VICTIM_MICRO_IMPULSE = 0.10;
export const M4_LAUNCH_HORIZONTAL_FORCE = 1.6;
export const M4_LAUNCH_VERTICAL_FORCE = 0.35;
export const DOWNSLAM_IMPULSE_Y = -1.8;
export const UPPERCUT_IMPULSE_Y = 1.45;
export const DASH_IMPULSE_FORCE = 1.35;
// Dash directional cooldowns: front/back share one; left/right share another.
export const DASH_FRONT_BACK_COOLDOWN_MS = 5000;
export const DASH_SIDE_COOLDOWN_MS = 2500;
export const DASH_CANCEL_BACK_BYPASS_MS = 3000;
export const DASH_DURATION_MS = 350;
export const DASH_CURVE_SPEED = 10;
export const DASH_CURVE_BLEND = 0.72;
export const DASH_MIN_DIRECTIONAL_SPEED = 0.45;
export const DASH_CROUCH_TAP_WINDOW_MS = 550;
export const DASH_MIN_HORIZONTAL_SPEED = 7;
export const DASH_SPEED_SPIKE = 3.5;
export const DASH_HOTBAR_SLOT_INDEX = 8; // Human slot 9; API slots are zero-based.
export const DASH_ITEM_NAME = "Diamond"; // Replace with any valid token item name.
export const DASH_AIR_ACC_SCALE = 1.35;
export const DASH_GROUND_FRICTION_SCALE = 0.85;

// Ender-to-wall-dash conversion and optional block regeneration.
export const WALL_COMBO_WINDOW_MS = 200;
export const WALL_COMBO_BONUS_DAMAGE = 8;
export const WALL_COMBO_BLOCK_REGEN_MS = 5000;
export const WALL_COMBO_MAX_REGEN_QUEUE = 64;
export const WALL_COMBO_UNBREAKABLE = [
  "Air", "Unloaded", "Bedrock", "Barrier", "Water", "Lava",
];
export const WALL_COMBO_PARTICLE_COUNT = 18;
