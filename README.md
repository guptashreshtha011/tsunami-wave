<div align="center">

# tsunami-wave

**A zero-dependency, high-DPI multi-layered tsunami & ocean wave canvas background with procedural Web Audio surf — for Vanilla JS, React, and Next.js.**

[![npm version](https://img.shields.io/npm/v/tsunami-wave?color=0ea5e9&label=npm)](https://www.npmjs.com/package/tsunami-wave)
[![bundle size](https://img.shields.io/bundlephobia/minzip/tsunami-wave?color=14b8a6&label=minzipped)](https://bundlephobia.com/package/tsunami-wave)
[![downloads](https://img.shields.io/npm/dm/tsunami-wave?color=38bdf8)](https://www.npmjs.com/package/tsunami-wave)
[![license](https://img.shields.io/npm/l/tsunami-wave?color=64748b)](./LICENSE)

</div>

---

- **Zero runtime dependencies** — tiny `< 10 KB` gzipped bundle (`react` is an optional peer dependency)
- **Organic multi-layered waves** — overlapping harmonics, depth parallax, crest sharpening & sea-foam mist
- **Built-in Web Audio surf** — procedural brown/pink-noise ocean & tsunami audio synced to wave swells (no `.mp3`/`.wav` assets)
- **SSR & Strict Mode safe** — zero `window`/`document` access on import; clean `ResizeObserver`, `requestAnimationFrame`, and `AudioContext` teardown

---

## Quick Install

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

## 30-Second Quickstart

### Vanilla JS / HTML

```html
<div id="hero" style="position: relative; height: 420px;">
  <h1>Ride the Tide</h1>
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
</script>
```

> **Tip:** Omit the selector (`initTsunami({ zIndex: -1 })`) to mount fixed behind `document.body`. In React-less bundlers, you can also import directly from `'tsunami-wave/core'`.

### React / Next.js

```tsx
'use client'; // Required in Next.js App Router

import { TsunamiBackground } from 'tsunami-wave';

export function OceanHero() {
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
      <main>Your content floats cleanly above the waves.</main>
    </section>
  );
}
```

### Ambient Beach & Tsunami Sound

Enable zero-asset procedural Web Audio ocean sound with `sound: true` and `soundPreset`:

```ts
import { initTsunami } from 'tsunami-wave';

const wave = initTsunami(document.body, {
  waveHeight: 42,
  surgeInterval: 10,
  sound: true,
  soundPreset: 'calm-beach', // 'calm-beach' | 'deep-ocean' | 'tsunami-roar' | 'off'
  volume: 0.35,
});

// Autoplay-safe: starts automatically on first click/pointerdown/keydown,
// or unlock immediately inside your own button click handler:
document.querySelector('#sound-btn')?.addEventListener('click', () => {
  wave.toggleAudio();
});
```

---

## Configuration (`TsunamiOptions`)

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `colors` | `string[]` | `['#071e3d', '#0d3b66', '#156594', '#2196b8', '#4ecdc4']` | Back-to-front layer colors (hex, `rgb()`, `rgba()`, or CSS colors), smoothly interpolated across `layers`. |
| `waveHeight` | `number` | `48` | Amplitude of wave peaks in CSS pixels. |
| `baseLevel` | `number` | `0.34` | Baseline water level from the bottom (`0.0` = bottom edge, `1.0` = top edge). |
| `layers` | `number` | `5` | Number of overlapping depth wave layers (`1`–`12`, recommended `3`–`6`). |
| `speed` | `number` | `1` | Horizontal wave velocity multiplier (negative values reverse travel direction). |
| `consistency` | `number` | `0.65` | Wave regularity (`0.0` = choppy irregular peaks, `1.0` = smooth rolling swells). |
| `foam` | `boolean` | `true` | Toggles white/translucent sea-foam crest highlights and mist spray particles. |
| `surgeInterval` | `number` | `12` | Interval in seconds for periodic larger tsunami swells (`0` to disable). |
| `sound` | `boolean` | `false` | Enables procedural Web Audio API ocean sound synthesis synced to wave physics. |
| `soundPreset` | `'calm-beach' \| 'deep-ocean' \| 'tsunami-roar' \| 'off'` | `'off'` | Procedural soundscape profile controlling filter sweep & noise texture. |
| `volume` | `number` | `0.35` | Master audio volume (`0.0` to `1.0`). |
| `zIndex` | `number` | `-1` | CSS `z-index` applied to the background canvas. |
| `positioning` | `'fixed' \| 'absolute'` | Auto (`'fixed'` on `body`, `'absolute'` on containers) | Overrides CSS positioning mode of the canvas. |

---

## Copy-Paste Theme Presets

### 1. Tropical Beach

```ts
initTsunami(document.body, {
  colors: ['#064e3b', '#0d9488', '#14b8a6', '#2dd4bf', '#99f6e4'],
  waveHeight: 34,
  baseLevel: 0.28,
  layers: 4,
  speed: 0.85,
  consistency: 0.82,
  foam: true,
  surgeInterval: 0,
  sound: true,
  soundPreset: 'calm-beach',
  volume: 0.3,
});
```

### 2. Midnight Tsunami

```ts
initTsunami(document.body, {
  colors: ['#030712', '#0a192f', '#0f3460', '#1b6ca8', '#38bdf8'],
  waveHeight: 84,
  baseLevel: 0.42,
  layers: 6,
  speed: 1.75,
  consistency: 0.35,
  foam: true,
  surgeInterval: 7,
  sound: true,
  soundPreset: 'tsunami-roar',
  volume: 0.45,
});
```

### 3. Sunset Pastel

```ts
initTsunami(document.body, {
  colors: ['#3b1d5e', '#7c2d6e', '#be4b78', '#f472b6', '#fda4af'],
  waveHeight: 44,
  baseLevel: 0.32,
  layers: 5,
  speed: 0.95,
  consistency: 0.74,
  foam: true,
  surgeInterval: 14,
});
```

---

## Runtime Control (`updateOptions` & `toggleAudio`)

Every `initTsunami()` call returns a `TsunamiEngine` controller so you can update visuals or audio live without recreating the canvas:

```ts
const wave = initTsunami('#hero', {
  waveHeight: 40,
  soundPreset: 'calm-beach',
});

// Dynamically transition to storm mode without remounting the canvas
wave.updateOptions({
  waveHeight: 90,
  speed: 2.1,
  consistency: 0.3,
  soundPreset: 'tsunami-roar',
});

// Trigger an immediate tsunami swell on demand
wave.triggerSurge();

// Toggle procedural Web Audio playback on/off (returns Promise<boolean>)
const isPlaying = await wave.toggleAudio();

// Pause, resume, or clean up on unmount
wave.pause();
wave.start();
wave.destroy();
```

---

## License

[MIT](./LICENSE)
