# Combat and movement audit

## Baseline before this expansion

| System | Baseline status | Notes |
| --- | --- | --- |
| Four-hit M1 / whiffs | Partial | Primary clicks advanced and animated whiffs; `onPlayerAttack` was a fallback, with a 350 ms swing gate and hit association. The input/state logic needed consolidating around a single attack pipeline and consistent tick-clock timers. |
| M4 / mini-uppercut / downslam | Partial | M4 already launched horizontally; rising attacks could uppercut, falling attacks could downslam, and downslam already had a pending landing pin/crater pose plus an uppercut apex hold. Downslam could trigger outside the jump-buffered fourth M1, and there was no wall follow-up. |
| Dash | Partial | Front dash, a token/crouch/speed-spike trigger, and a 2.5-second cooldown existed. There were no directional cooldown classes, curved velocity steering, or M1-hitstun cancel/backdash bypass. |
| Block / parry | Missing | No crouch guard, frontal facing check, damage prevention, or timed counter window. |
| Evasive / ragdoll recovery | Partial | Launches and uppercut tumble existed, but there was no tracked ragdoll state, evasive input/cooldown, or post-M1 evasive lockout. |
| Environment | Missing | No wall detection, bonus wall damage, destructible debris, or timed voxel restoration. |

## Integration and state changes

The four M1s remain click-driven and now share a single hit-association path, so
whiffs advance once while damage callbacks attach a target without replaying the
animation. Jump-buffered M4 selects mini-uppercut; jump-buffered, falling,
airborne M4 selects downslam; otherwise M4 applies the horizontal launch. M4
and aerial ender lockout applies on whiff as well as hit.

Per-player state now includes combo and active-swing data, hitstun/ragdoll and
evasive deadlines, `dashCooldowns` (shared front/back plus side), blocking and
parry windows, buffered jump, active curved dash, ender-target timing, landing
pin/apex timers, and saved client-option values. `onPlayerLeave` removes the
entire state record.

Front/back dashes share a five-second cooldown; side dashes have a separate
cooldown. A front dash during M1 hitstun clears that stun and grants a
three-second backdash bypass. Dash motion re-reads facing each server tick so
turning can curve/reverse it. A front dash within 200 ms of a hit M4/uppercut/
downslam checks the target's knockback direction for a wall, applies bonus
melee damage, emits debris/sound, and optionally restores broken voxels.

Crouch guards a frontal 180-degree arc; the first 220 ms after crouch begins is
a parry window. A successful parry prevents the incoming hit, stuns/pushes the
attacker, and attempts a critical counter. Jump during a tracked ragdoll can
spend evasive after its 200 ms post-M1 lockout.

## Runtime hardening (latest review)

The named `updateDefenseInput` / `resolveDefense` imports were removed from the
separate `defense.js` module and moved into `index.js`. This avoids the reported
runtime `import_defense.updateDefenseInput isn't a function` binding failure
while keeping the guard/parry behavior in the global callback entrypoint.

Animation schemas now omit stationary body nodes and redundant consecutive
poses. If `api.animateEntity` still rejects a full clip with an argument-size
error, the cosmetic animation retries with a torso + lead-limb clip containing
only the start, strongest pose, and recovery; a second animation failure is
contained so it cannot abort click/combat handling. Regular M1 swings also skip
velocity and ground queries unless the fourth-hit aerial decision needs them.

## API and behavior boundaries

The implementation uses official `api.now()`, `api.getBlockCoordinatesPlayerStandingOn`,
`api.getClientOption`, `api.setClientOption`, `api.getPlayerFacingInfo`,
`api.applyMeleeHit`, `api.attemptApplyDamage`, `api.getBlock`, `api.setBlock`,
`api.playParticleEffect`, and `api.broadcastSound` signatures where needed.

The documented client options include `speedMultiplier`, `airAccScale`, and
`groundFrictionScale`; there is no `groundAccScale` or sprint-state query in the
current reference. Sprint-like bursts are therefore inferred from velocity
spikes. Q uses the official drop-item callback to consume a configurable real
item from hotbar slot 9. `getPlayerPhysicsState` is documented but unnecessary
for these velocity and block-contact tests; `getBlockCoordinatesPlayerStandingOn`
is the ground-contact query used here.
