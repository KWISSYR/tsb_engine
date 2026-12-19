# Modular Bloxd.io TSB-inspired combat engine

Use the World Code multi-file project with `index.js` as entry. Keep these
relative imports and filenames intact:

- `config.js` — tuned combat, dash, timer, and environment constants.
- `animations.js` — explicit six-node combo, aerial, dash, and victim keyframes.
- `combat-state.js` — per-player combo, hitstun, parry, ragdoll, dash, and recovery state.
- `physics.js` — velocity/impulse work, hitstun, ragdoll, ground-pin, and evade recovery.
- `dash.js` — direction selection, cooldowns, cancel window, and curve updates.
- `environment.js` — wall combo detection, bonus damage, debris, and optional voxel regeneration.
- `index.js` — global callbacks, attack orchestration, and inline guard/parry handlers.

## Verified API use

Signatures were checked against Bloxd's [official API reference](https://github.com/Bloxdy/code-api/blob/main/API_REFERENCE.md),
[callback reference](https://github.com/Bloxdy/code-api/blob/main/CALLBACKS.md),
and [client options](https://github.com/Bloxdy/code-api/blob/main/CLIENT_OPTIONS.md).

- Timers use `api.now()` from the World Code tick clock; there are no JS timers.
- Primary clicks use `onPlayerClick`; `onPlayerAttack` and
  `onPlayerDamagingOtherPlayer` share the active-swing state to avoid duplicate
  combo advancement. `onPlayerAltAction` is not used for M1 because it is the
  repeating interact/right-click callback.
- M1 hitstun uses the documented `speedMultiplier` client option and restores
  the previous option value. Directional dashes temporarily adjust the
  documented `airAccScale` and `groundFrictionScale` options, then restore them.
- Ground contact uses the documented `getBlockCoordinatesPlayerStandingOn`
  and `onBlockStand`; it does not depend on undocumented `api.isOnGround`.
- Bloxd has no separate documented `groundAccScale`, sprint-state query,
  `setWalkSpeedMultiplier`, or `onPlayerUseItem`. Sprint-like dash bursts are
  inferred from velocity spikes. The Q action consumes the selected token with
  `onPlayerDropItem` (default Q) and can also be triggered via
  `onPlayerAltAction`.
- `api.animateEntity` receives a full animation schema, initial time fraction,
  and speed. `animations.js` maps the explicit millisecond/radian poses into
  the official node timeline schema. To stay below QuickJS's host-argument
  ceiling, it sends only the torso and lead limb with start, peak, and recovery
  frames; cosmetic animation failures cannot abort a click/combo.

Crouch guards within a 180-degree frontal arc; the first 220 ms after crouch
begins is the parry window. Jump cancels a ragdoll after the 200 ms post-M1
lockout if the evasive cooldown is ready. Four M1 clicks advance through the
string; jump-buffered M4 becomes an uppercut, or a falling airborne M4 becomes
a downslam, and M4/aerial enders apply the 1100 ms attack lockout on whiff too.

The Dash [Q] token is a real Bloxd item in human hotbar slot 9 (API index 8);
`DASH_ITEM_NAME` defaults to `"Diamond"` and can be changed to any valid item.
