import type { AudioPreset, AudioPresetId } from './types.js';

export const AUDIO_PRESETS: AudioPreset[] = [
  {
    id: 'piano-reverie',
    title: 'Piano Reverie',
    subtitle: 'Soft felt piano arpeggios in F major',
    mood: 'Intimate & Timeless',
    durationSec: 20,
    url: '/audio/piano-reverie.wav',
  },
  {
    id: 'golden-strings',
    title: 'Golden Strings',
    subtitle: 'Warm chamber string swells in G major',
    mood: 'Sweeping & Cinematic',
    durationSec: 24,
    url: '/audio/golden-strings.wav',
  },
  {
    id: 'acoustic-waltz',
    title: 'Acoustic Waltz',
    subtitle: 'Gentle 3/4 acoustic fingerpicking in C major',
    mood: 'Warm & Organic',
    durationSec: 24,
    url: '/audio/acoustic-waltz.wav',
  },
  {
    id: 'starlight-harp',
    title: 'Starlight Harp',
    subtitle: 'Dreamy celestial harp & soft pad in D major',
    mood: 'Ethereal & Romantic',
    durationSec: 20,
    url: '/audio/starlight-harp.wav',
  },
];

export const AUDIO_PRESET_MAP: Record<AudioPresetId, AudioPreset> = {
  'piano-reverie': AUDIO_PRESETS[0],
  'golden-strings': AUDIO_PRESETS[1],
  'acoustic-waltz': AUDIO_PRESETS[2],
  'starlight-harp': AUDIO_PRESETS[3],
};

export function getAudioPreset(id: AudioPresetId | string | null | undefined): AudioPreset | null {
  if (!id) return null;
  if (id in AUDIO_PRESET_MAP) {
    return AUDIO_PRESET_MAP[id as AudioPresetId];
  }
  return null;
}
