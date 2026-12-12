import { useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TSUNAMI_OPTIONS,
  TsunamiBackground,
  type TsunamiEngine,
  type TsunamiOptions,
  type TsunamiSoundPreset,
} from 'tsunami-wave';

interface WavePreset {
  name: string;
  options: Required<
    Omit<TsunamiOptions, 'positioning' | 'sound' | 'soundPreset' | 'volume' | 'interactive'>
  >;
}

const SOUND_PRESETS: { value: TsunamiSoundPreset; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'calm-beach', label: 'Calm Beach' },
  { value: 'deep-ocean', label: 'Deep Ocean' },
  { value: 'tsunami-roar', label: 'Tsunami Roar' },
];

const PRESETS: WavePreset[] = [
  {
    name: 'Deep Pacific',
    options: {
      colors: [...DEFAULT_TSUNAMI_OPTIONS.colors],
      waveHeight: 54,
      baseLevel: 0.36,
      layers: 5,
      speed: 1,
      consistency: 0.38,
      foam: true,
      surgeInterval: 12,
      zIndex: -1,
    },
  },
  {
    name: 'Sunlit Breaking Surf',
    options: {
      colors: ['#031521', '#063247', '#0b536b', '#1b7f8c', '#c78946'],
      waveHeight: 68,
      baseLevel: 0.38,
      layers: 5,
      speed: 1.45,
      consistency: 0.56,
      foam: true,
      surgeInterval: 9,
      zIndex: -1,
    },
  },
  {
    name: 'Tsunami Surge',
    options: {
      colors: ['#031122', '#062849', '#0d4a7a', '#1674a6', '#4dc9e0'],
      waveHeight: 86,
      baseLevel: 0.42,
      layers: 6,
      speed: 1.8,
      consistency: 0.62,
      foam: true,
      surgeInterval: 6,
      zIndex: -1,
    },
  },
  {
    name: 'Tropical Lagoon',
    options: {
      colors: ['#064e3b', '#0d9488', '#14b8a6', '#2dd4bf', '#99f6e4'],
      waveHeight: 36,
      baseLevel: 0.28,
      layers: 4,
      speed: 0.85,
      consistency: 0.2,
      foam: true,
      surgeInterval: 0,
      zIndex: -1,
    },
  },
  {
    name: 'Arctic Storm',
    options: {
      colors: ['#0f172a', '#1e293b', '#334155', '#475569', '#94a3b8'],
      waveHeight: 78,
      baseLevel: 0.4,
      layers: 5,
      speed: 2.2,
      consistency: 0.82,
      foam: true,
      surgeInterval: 8,
      zIndex: -1,
    },
  },
];

export default function App() {
  const engineRef = useRef<TsunamiEngine | null>(null);
  const [options, setOptions] = useState<Required<Omit<TsunamiOptions, 'positioning'>>>(
    () => ({
      ...PRESETS[0].options,
      colors: [...PRESETS[0].options.colors],
      interactive: true,
      sound: DEFAULT_TSUNAMI_OPTIONS.sound,
      soundPreset: DEFAULT_TSUNAMI_OPTIONS.soundPreset,
      volume: DEFAULT_TSUNAMI_OPTIONS.volume,
    })
  );
  const [activePreset, setActivePreset] = useState<string>(PRESETS[0].name);
  const [paused, setPaused] = useState(false);
  const [snippetTab, setSnippetTab] = useState<'react' | 'vanilla'>('react');
  const [copied, setCopied] = useState(false);

  const updateOption = <K extends keyof typeof options>(
    key: K,
    value: (typeof options)[K]
  ) => {
    setActivePreset('Custom');
    setOptions((prev) => ({ ...prev, [key]: value }));
  };

  const applyPreset = (preset: WavePreset) => {
    setActivePreset(preset.name);
    setOptions((prev) => ({
      ...prev,
      ...preset.options,
      colors: [...preset.options.colors],
    }));
  };

  const handleToggleSound = async () => {
    const nextSound = !options.sound;
    const nextPreset: TsunamiSoundPreset =
      nextSound && options.soundPreset === 'off' ? 'deep-ocean' : options.soundPreset;

    setOptions((prev) => ({
      ...prev,
      sound: nextSound,
      soundPreset: nextPreset,
    }));

    if (engineRef.current) {
      if (nextSound) {
        engineRef.current.updateOptions({ sound: true, soundPreset: nextPreset });
        await engineRef.current.enableAudio();
      } else {
        engineRef.current.disableAudio();
      }
    }
  };

  const handleSoundPresetChange = async (preset: TsunamiSoundPreset) => {
    const nextSound = preset !== 'off';
    setOptions((prev) => ({
      ...prev,
      sound: nextSound,
      soundPreset: preset,
    }));

    if (engineRef.current) {
      engineRef.current.updateOptions({ sound: nextSound, soundPreset: preset });
      if (nextSound) {
        await engineRef.current.enableAudio();
      } else {
        engineRef.current.disableAudio();
      }
    }
  };

  const handleColorChange = (index: number, nextColor: string) => {
    const next = [...options.colors];
    next[index] = nextColor;
    updateOption('colors', next);
  };

  const handleAddColor = () => {
    updateOption('colors', [...options.colors, '#67e8f9']);
  };

  const handleRemoveColor = (index: number) => {
    if (options.colors.length <= 1) return;
    updateOption(
      'colors',
      options.colors.filter((_, idx) => idx !== index)
    );
  };

  const codeSnippet = useMemo(() => {
    const formattedColors = JSON.stringify(options.colors);
    const soundReactLines = options.sound
      ? `\n      sound={${options.sound}}\n      soundPreset="${options.soundPreset}"\n      volume={${options.volume}}`
      : '';
    const soundVanillaLines = options.sound
      ? `\n  sound: ${options.sound},\n  soundPreset: '${options.soundPreset}',\n  volume: ${options.volume},`
      : '';

    if (snippetTab === 'react') {
      return `import { TsunamiBackground } from 'tsunami-wave';

export function OceanHero() {
  return (
    <TsunamiBackground
      colors={${formattedColors}}
      waveHeight={${options.waveHeight}}
      baseLevel={${options.baseLevel}}
      layers={${options.layers}}
      speed={${options.speed}}
      consistency={${options.consistency}}
      foam={${options.foam}}
      surgeInterval={${options.surgeInterval}}
      zIndex={${options.zIndex}}${soundReactLines}
    />
  );
}`;
    }

    return `import { initTsunami } from 'tsunami-wave';

const wave = initTsunami(document.body, {
  colors: ${formattedColors},
  waveHeight: ${options.waveHeight},
  baseLevel: ${options.baseLevel},
  layers: ${options.layers},
  speed: ${options.speed},
  consistency: ${options.consistency},
  foam: ${options.foam},
  surgeInterval: ${options.surgeInterval},
  zIndex: ${options.zIndex},${soundVanillaLines}
});`;
  }, [options, snippetTab]);

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(codeSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <>
      <TsunamiBackground
        {...options}
        paused={paused}
        onReady={(engine) => {
          engineRef.current = engine;
        }}
      />

      <main className="playground-shell">
        <section className="hero-card">
          <div className="badge-row">
            <span className="pill">Zero Dependencies</span>
            <span className="pill">High-DPI Canvas</span>
            <span className="pill">Vanilla JS + React</span>
          </div>

          <h1>tsunami-wave</h1>
          <p>
            A customizable, multi-layered ocean &amp; tsunami wave background engine. Tweak
            wave height, depth layers, choppiness, sea-foam crests, and periodic tsunami
            surges in real time.
          </p>

          <div className="install-box">
            <code>npm i tsunami-wave</code>
            <span style={{ fontSize: '11.5px', color: '#7dd3fc' }}>ESM • CJS • .d.ts</span>
          </div>

          <div className="preset-group-label">Ocean Presets</div>
          <div className="preset-row">
            {PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className={`btn ${activePreset === preset.name ? 'btn-active' : ''}`}
                onClick={() => applyPreset(preset)}
              >
                {preset.name}
              </button>
            ))}
          </div>

          <div className="snippet-card">
            <div className="snippet-header">
              <div className="tab-group">
                <button
                  type="button"
                  className={`btn ${snippetTab === 'react' ? 'btn-active' : ''}`}
                  onClick={() => setSnippetTab('react')}
                >
                  React
                </button>
                <button
                  type="button"
                  className={`btn ${snippetTab === 'vanilla' ? 'btn-active' : ''}`}
                  onClick={() => setSnippetTab('vanilla')}
                >
                  Vanilla JS
                </button>
              </div>
              <button type="button" className="btn" onClick={copySnippet}>
                {copied ? 'Copied!' : 'Copy Code'}
              </button>
            </div>
            <pre className="snippet-pre">
              <code>{codeSnippet}</code>
            </pre>
          </div>
        </section>

        <aside className="control-panel" aria-label="Wave Controls">
          <div className="panel-header">
            <h2>Live Wave Controls</h2>
            <div className="panel-actions">
              <button
                type="button"
                className="btn"
                onClick={() => engineRef.current?.triggerSurge()}
                title="Trigger an immediate tsunami swell"
              >
                Surge
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setPaused((p) => !p)}
              >
                {paused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => applyPreset(PRESETS[0])}
              >
                Reset
              </button>
            </div>
          </div>

          <div className="control-row">
            <label className="control-label" htmlFor="waveHeight">
              <span>Wave Height</span>
              <span className="control-value">{options.waveHeight} px</span>
            </label>
            <input
              id="waveHeight"
              type="range"
              min={0}
              max={160}
              step={1}
              value={options.waveHeight}
              onChange={(e) => updateOption('waveHeight', Number(e.target.value))}
            />
          </div>

          <div className="control-row">
            <label className="control-label" htmlFor="baseLevel">
              <span>Base Level</span>
              <span className="control-value">{options.baseLevel.toFixed(2)}</span>
            </label>
            <input
              id="baseLevel"
              type="range"
              min={0.05}
              max={0.85}
              step={0.01}
              value={options.baseLevel}
              onChange={(e) => updateOption('baseLevel', Number(e.target.value))}
            />
          </div>

          <div className="control-row">
            <label className="control-label" htmlFor="layers">
              <span>Layers</span>
              <span className="control-value">{options.layers}</span>
            </label>
            <input
              id="layers"
              type="range"
              min={1}
              max={8}
              step={1}
              value={options.layers}
              onChange={(e) => updateOption('layers', Number(e.target.value))}
            />
          </div>

          <div className="control-row">
            <label className="control-label" htmlFor="speed">
              <span>Speed</span>
              <span className="control-value">{options.speed.toFixed(2)}x</span>
            </label>
            <input
              id="speed"
              type="range"
              min={-3}
              max={4}
              step={0.05}
              value={options.speed}
              onChange={(e) => updateOption('speed', Number(e.target.value))}
            />
          </div>

          <div className="control-row">
            <label className="control-label" htmlFor="consistency">
              <span>Consistency (Smooth ↔ Choppy)</span>
              <span className="control-value">{options.consistency.toFixed(2)}</span>
            </label>
            <input
              id="consistency"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={options.consistency}
              onChange={(e) => updateOption('consistency', Number(e.target.value))}
            />
          </div>

          <div className="control-row">
            <label className="control-label" htmlFor="surgeInterval">
              <span>Tsunami Surge Interval</span>
              <span className="control-value">
                {options.surgeInterval === 0 ? 'Off' : `${options.surgeInterval}s`}
              </span>
            </label>
            <input
              id="surgeInterval"
              type="range"
              min={0}
              max={25}
              step={1}
              value={options.surgeInterval}
              onChange={(e) => updateOption('surgeInterval', Number(e.target.value))}
            />
          </div>

          <div className="control-row">
            <label className="control-label" htmlFor="zIndex">
              <span>zIndex</span>
              <span className="control-value">{options.zIndex}</span>
            </label>
            <input
              id="zIndex"
              type="range"
              min={-5}
              max={5}
              step={1}
              value={options.zIndex}
              onChange={(e) => updateOption('zIndex', Number(e.target.value))}
            />
          </div>

          <label className="toggle-row" htmlFor="foam">
            <span>Sea-Foam Crests &amp; Mist</span>
            <input
              id="foam"
              type="checkbox"
              checked={options.foam}
              onChange={(e) => updateOption('foam', e.target.checked)}
            />
          </label>

          <label className="toggle-row" htmlFor="interactive">
            <span>Pointer Wake Ripple</span>
            <input
              id="interactive"
              type="checkbox"
              checked={options.interactive}
              onChange={(e) => updateOption('interactive', e.target.checked)}
            />
          </label>

          <div className="audio-section">
            <div className="audio-header">
              <span>Procedural Ocean Audio</span>
              <button
                type="button"
                className={`btn ${options.sound && options.soundPreset !== 'off' ? 'btn-sound-on' : ''}`}
                onClick={handleToggleSound}
              >
                {options.sound && options.soundPreset !== 'off' ? 'Sound: On' : 'Sound: Off'}
              </button>
            </div>

            <div className="control-row">
              <label className="control-label" htmlFor="soundPreset">
                <span>Sound Preset</span>
              </label>
              <select
                id="soundPreset"
                className="audio-select"
                value={options.soundPreset}
                onChange={(e) =>
                  handleSoundPresetChange(e.target.value as TsunamiSoundPreset)
                }
              >
                {SOUND_PRESETS.map((preset) => (
                  <option key={preset.value} value={preset.value}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="control-row">
              <label className="control-label" htmlFor="volume">
                <span>Volume</span>
                <span className="control-value">{Math.round(options.volume * 100)}%</span>
              </label>
              <input
                id="volume"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={options.volume}
                onChange={(e) => updateOption('volume', Number(e.target.value))}
              />
            </div>
          </div>

          <div className="colors-section">
            <div className="colors-header">
              <span>Layer Colors (Back → Front)</span>
              <button type="button" className="btn" onClick={handleAddColor}>
                + Add Stop
              </button>
            </div>
            <div className="color-list">
              {options.colors.map((color, idx) => (
                <div key={idx} className="color-chip">
                  <input
                    type="color"
                    aria-label={`Layer color ${idx + 1}`}
                    value={color.startsWith('#') && color.length === 7 ? color : '#2196b8'}
                    onChange={(e) => handleColorChange(idx, e.target.value)}
                  />
                  <span>{color}</span>
                  {options.colors.length > 1 && (
                    <button
                      type="button"
                      className="color-remove"
                      aria-label={`Remove color ${idx + 1}`}
                      onClick={() => handleRemoveColor(idx)}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </>
  );
}
