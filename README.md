<div align="center">

# tsunami-wave

**Flood your background. Not your bundle.**

[![npm version](https://img.shields.io/npm/v/tsunami-wave?color=0ea5e9&label=npm)](https://www.npmjs.com/package/tsunami-wave)
[![install](https://img.shields.io/badge/install-npm%20i%20tsunami--wave-0284c7)](https://www.npmjs.com/package/tsunami-wave)
[![dependencies](https://img.shields.io/badge/dependencies-zero-14b8a6)](https://www.npmjs.com/package/tsunami-wave)
[![license](https://img.shields.io/badge/license-MIT-64748b)](./LICENSE)

</div>

---

## Why `tsunami-wave`?

Because apparently, this is web design in 2026.

> **Me:** Finally, after weeks of tweaking CSS, my landing page is done.
>
> **Friend:** It looks a bit dry.
>
> **Me:** It's minimalist. Clean white space.
>
> **Friend:** *scrolls past it in 0.4 seconds*
>
> **Me:** ...
>
> **Friend:** Have you tried flooding the background with a 60fps procedural tsunami and beach audio?
>
> **Me:** That wasn't supposed to be a UI requirement.

**Your landing page is meant to make waves.**
**Your `node_modules` folder isn't.**

`tsunami-wave` gives you a multi-layered, high-DPI HTML5 `<canvas>` ocean background and an optional Web Audio surf synthesizer in a zero-dependency package (`< 10 KB` gzipped, `react` optional). No external `.mp4` loops, no `.mp3` files, and no 40-package dependency tree just to draw moving water.

---

## Install

```bash
npm i tsunami-wave
```

```bash
pnpm add tsunami-wave
```

```bash
yarn add tsunami-wave
```

---

## Quick start

### Vanilla JS / HTML (`initTsunami`)

```html
<div id="hero" style="position: relative; height: 420px;">
  <h1>Everything is fine.</h1>
</div>

<script type="module">
  import { initTsunami } from 'tsunami-wave';

  const wave = initTsunami('#hero', {
    waveHeight: 56,
    baseLevel: 0.36,
    layers: 5,
    foam: true,
    surgeInterval: 12,
  });

  // Update live without recreating the <canvas>
  wave.updateOptions({ speed: 1.5, consistency: 0.45 });
</script>
```

> Omit the target (`initTsunami({ zIndex: -1 })`) to mount fixed behind `document.body`. Using a bundler without React installed? Import directly from `'tsunami-wave/core'`.

### React / Next.js (`<TsunamiBackground />`)

```tsx
'use client'; // Required in Next.js App Router

import { TsunamiBackground } from 'tsunami-wave';

export function LandingHero() {
  return (
    <section style={{ position: 'relative', minHeight: '100vh' }}>
      <TsunamiBackground
        waveHeight={52}
        baseLevel={0.34}
        layers={5}
        foam={true}
        surgeInterval={12}
        zIndex={-1}
      />
      <main>Your typography stays dry above the waterline.</main>
    </section>
  );
}
```

`<TsunamiBackground />` syncs prop changes dynamically through `updateOptions()` without recreating the canvas, and also accepts `className`, `style`, `paused`, and `onReady`.

### Procedural beach & tsunami audio

No `.wav` or `.mp3` assets required — `tsunami-wave` synthesizes stereo brown/pink noise through a dynamic `BiquadFilterNode` and `GainNode` synced directly to `waveHeight`, `speed`, `consistency`, and `surgeInterval`:

```ts
import { initTsunami } from 'tsunami-wave';

const wave = initTsunami(document.body, {
  waveHeight: 48,
  surgeInterval: 10,
  sound: true,
  soundPreset: 'calm-beach', // 'calm-beach' | 'deep-ocean' | 'tsunami-roar' | 'off'
  volume: 0.35,
});

// Autoplay-safe: wakes up on first pointerdown/click/keydown,
// or toggle explicitly from a UI button:
document.querySelector('#sound-toggle')?.addEventListener('click', async () => {
  const playing = await wave.toggleAudio();
  console.log('Ocean audio active:', playing);
});
```

---

## Configuration

Every field on `TsunamiOptions` is optional:

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `colors` | `string[]` | `['#041a2b', '#07314a', '#0a4f6b', '#12768c', '#26a6a6']` | Back-to-front layer colors (hex, `rgb()`, `rgba()`, or CSS colors), smoothly interpolated across `layers`. |
| `waveHeight` | `number` | `54` | Amplitude of wave peaks in CSS pixels. |
| `baseLevel` | `number` | `0.36` | Baseline water level from the bottom (`0.0` = bottom edge, `1.0` = top edge). |
| `layers` | `number` | `5` | Number of overlapping depth wave layers (`1`–`12`, recommended `3`–`6`). |
| `speed` | `number` | `1` | Horizontal wave velocity multiplier (negative values reverse direction). |
| `consistency` | `number` | `0.38` | Ocean surface irregularity (`0.0` = smooth rolling swell, `1.0` = choppy irregular surface). |
| `foam` | `boolean` | `true` | Toggles broken white-water crest foam, lacy surf, and sea-spray mist particles. |
| `surgeInterval` | `number` | `12` | Interval in seconds for periodic larger tsunami swells (`0` to disable). |
| `sound` | `boolean` | `false` | Enables procedural Web Audio API ocean sound synthesis synced to wave motion. |
| `soundPreset` | `'calm-beach' \| 'deep-ocean' \| 'tsunami-roar' \| 'off'` | `'off'` | Procedural soundscape profile controlling filter sweep and noise balance. |
| `volume` | `number` | `0.35` | Master audio volume (`0.0` to `1.0`). |
| `zIndex` | `number` | `-1` | CSS `z-index` applied to the rendered canvas element. |
| `interactive` | `boolean` | `false` | Enables subtle pointer-driven surface wake ripples via passive `window` listeners (`pointer-events` stays `none`). |
| `positioning` | `'fixed' \| 'absolute'` | Auto (`'fixed'` on `body`, `'absolute'` on containers) | Overrides CSS positioning mode of the canvas. |

### Controller methods (`TsunamiEngine`)

- `instance.start()` / `instance.pause()` — start or pause the `requestAnimationFrame` loop.
- `instance.updateOptions(partial)` — merge new `TsunamiOptions` without recreating the canvas.
- `instance.triggerSurge()` — fire an immediate tsunami swell on demand.
- `instance.enableAudio()` / `instance.disableAudio()` / `instance.toggleAudio(force?)` — unlock, mute, or toggle Web Audio playback.
- `instance.destroy()` — cancel animation frames, disconnect `ResizeObserver`, remove listeners, close `AudioContext`, and remove the `<canvas>`.

---

## Theme presets

### Tropical Beach

```ts
initTsunami(document.body, {
  colors: ['#064e3b', '#0d9488', '#14b8a6', '#2dd4bf', '#99f6e4'],
  waveHeight: 34,
  baseLevel: 0.28,
  layers: 4,
  speed: 0.85,
  consistency: 0.2,
  foam: true,
  surgeInterval: 0,
  sound: true,
  soundPreset: 'calm-beach',
  volume: 0.3,
});
```

### Midnight Tsunami

```ts
initTsunami(document.body, {
  colors: ['#030712', '#0a192f', '#0f3460', '#1b6ca8', '#38bdf8'],
  waveHeight: 84,
  baseLevel: 0.42,
  layers: 6,
  speed: 1.75,
  consistency: 0.65,
  foam: true,
  surgeInterval: 7,
  sound: true,
  soundPreset: 'tsunami-roar',
  volume: 0.45,
});
```

### Sunset Pastel

```ts
initTsunami(document.body, {
  colors: ['#3b1d5e', '#7c2d6e', '#be4b78', '#f472b6', '#fda4af'],
  waveHeight: 44,
  baseLevel: 0.32,
  layers: 5,
  speed: 0.95,
  consistency: 0.28,
  foam: true,
  surgeInterval: 14,
});
```

---

## Physics & limits

`tsunami-wave` renders procedural HTML5 Canvas waves (multi-octave trochoidal/Gerstner-inspired synthesis with subsurface shading and broken foam) and synthesized Web Audio pink/brown noise modulated by a low-pass `BiquadFilterNode`.

It is **not**:

- **A Navier-Stokes fluid-dynamics simulator.** The waves look convincing behind your hero text, not inside an oceanography dissertation.
- **A weather forecast API.** Setting `surgeInterval: 6` will not predict coastal tides or alert anyone about actual storms.
- **A flood insurance policy.** If your layout breaks when `waveHeight: 160` covers your CTA button, that is between you and `zIndex`.
- **An autoplay-policy bypass.** Browsers block unmuted `AudioContext` playback until a user interaction (`click`, `pointerdown`, or `keydown`), so `tsunami-wave` respectfully waits for the first gesture or an explicit `enableAudio()` / `toggleAudio()` call.
- **A browser runtime on the server.** Importing `tsunami-wave` or rendering `<TsunamiBackground />` during Node.js/Next.js SSR is safe and won't throw `ReferenceError` — canvas drawing and `AudioContext` only initialize after client mount.

---

## License

[MIT](./LICENSE) — Copyright (c) 2026 Shreshtha Gupta
