# Bloxd.io modular combat animation system

This project is split into the three World Code tabs below:

1. `config.js` — animation, combo, dash, angle, and impulse settings.
2. `animations.js` — reusable move animations and victim impulses.
3. `index.js` — combo state and the World Code callbacks.

Create those files in the World's Code multi-file editor, keep their names and
relative imports unchanged, and use `index.js` as the entry file. The files use
only vanilla JavaScript and Bloxd's built-in `api` global.

## API-reference compatibility

This follows Bloxd's official [`Bloxdy/code-api`](https://github.com/Bloxdy/code-api)
reference and callbacks. Two requested call shapes are not in the current
official reference, so the code adapts them rather than invoking unsupported
signatures:

- `api.animateEntity` takes an entity ID, a complete animation schema, an
  initial time fraction, and an animation speed. It does not take a part name
  and a keyframe list as separate arguments. `animations.js` converts its
  millisecond / radians keyframes to the documented `nodeAnimations` timeline
  schema, with a zero-rotation final keyframe for every animated part.
- `api.isOnGround` is not listed in the current official API reference. The
  downslam detector checks that the attacker is falling and uses
  `api.isOnGround` only if the current runtime exposes it; otherwise falling
  vertical velocity is used as the airborne signal. `api.getVelocity`,
  `api.getPlayerIds`, and `api.applyImpulse` follow the documented signatures.

The official damaging-player callback currently documents an optional seventh
`damageInfo` argument; this implementation accepts it but only relies on the
six arguments in the requested signature.
