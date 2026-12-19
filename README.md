# Modular Bloxd.io combat engine

Paste these four modules into the World's Code project, preserving their
filenames and relative imports. Set `index.js` as the entry file.

- `config.js` — combo/end-lag timings, aerial thresholds, dash token, and forces.
- `animations.js` — fully keyed six-part M1, aerial, dash, and victim animations.
- `physics.js` — hitstun, lunge/launch impulses, landing pin, and apex hold.
- `index.js` — whiff-safe attack pipeline, callback debounce, combo state, and dash inputs.

## Official API compatibility notes

The implementation was checked against the official [API reference](https://github.com/Bloxdy/code-api/blob/main/API_REFERENCE.md)
and [callbacks](https://github.com/Bloxdy/code-api/blob/main/CALLBACKS.md).

- `onPlayerClick` is the official click callback and starts a primary M1 even
  when `targetEId` is null. `onPlayerAttack` and
  `onPlayerDamagingOtherPlayer` use the same per-player swing state, so a hit
  callback associates the victim with the active swing instead of replaying it.
  `onPlayerAltAction` is not used for M1 because it is the repeated right-click /
  interact callback in the reference.
- Q normally drops the selected item. The official `onPlayerDropItem` callback
  consumes a configured token in hotbar index 8 (human slot 9) with
  `"preventDrop"`; the official alt-action callback is also accepted. Put the
  configured valid item (`DASH_ITEM_NAME`, default `"Diamond"`) in that slot to
  use it as the Dash [Q] token. Rapid crouch taps and sudden horizontal-speed
  increases are secondary dash inputs; the docs do not expose a sprint-state API.
- `api.animateEntity` takes a full animation schema plus initial fraction and
  speed, not a part name and raw keyframes. `animations.js` converts the
  explicit millisecond/radian frames to documented node timelines.
- The current API reference does not list `api.isOnGround` or
  `api.setWalkSpeedMultiplier`. They are guarded/avoided: grounding uses the
  documented `onBlockStand` callback, plus `isOnGround` only if a runtime
  exposes it; hitstun uses documented `api.setVelocity` to damp horizontal
  motion while preserving vertical velocity.
- `api.getPlayerFacingInfo`, `api.getVelocity`, `api.getHeldItem`,
  `api.getSelectedInventorySlotI`, `api.isPlayerCrouching`, `api.applyImpulse`,
  and `api.setVelocity` use the signatures in the official reference.

Vanilla Bloxd damage is left unchanged. The damaging-player callback supplies
confirmed hit events for physics; the click callback alone advances the combo
and plays whiff animations. All per-player attack and physics state is deleted
in `onPlayerLeave`.
