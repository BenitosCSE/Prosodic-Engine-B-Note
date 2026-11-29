import { useState, useEffect, useCallback } from 'react';

export interface SongSettings {
  bpm: number;
  beats: number;
  subdivisions: number;
  showMetrics: boolean;
  showStressHighlight: boolean;
  metronome: boolean;
  customDictionary: Record<string, number>;
}

const DEFAULT_SETTINGS: SongSettings = {
  bpm: 120,
  beats: 4,
  subdivisions: 4,
  showMetrics: true,
  showStressHighlight: true,
  metronome: false,
  customDictionary: {},
};

const SETTINGS_KEY = 'b-note-song-settings';

export function useSongSettings(initialSettings?: Partial<SongSettings>) {
  const [settings, setSettings] = useState<SongSettings>(() => {
    const saved = localStorage.getItem(SETTINGS_KEY);
    let base = DEFAULT_SETTINGS;
    if (saved) {
      try {
        base = { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
      } catch (e) {
        console.error('Failed to parse song settings', e);
      }
    }
    return initialSettings ? { ...base, ...initialSettings } : base;
  });

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  const applySongSettings = useCallback((partial: Partial<SongSettings>) => {
    setSettings(prev => {
      const nextBpm =
        typeof partial.bpm === 'number' && !Number.isNaN(partial.bpm)
          ? Math.max(40, Math.min(300, partial.bpm))
          : prev.bpm;
      const nextBeats =
        typeof partial.beats === 'number' && partial.beats > 0 ? partial.beats : prev.beats;
      const nextSubs =
        typeof partial.subdivisions === 'number' && partial.subdivisions > 0
          ? partial.subdivisions
          : prev.subdivisions;

      return {
        ...prev,
        ...partial,
        bpm: nextBpm,
        beats: nextBeats,
        subdivisions: nextSubs,
        customDictionary: partial.customDictionary
          ? { ...prev.customDictionary, ...partial.customDictionary }
          : prev.customDictionary,
      };
    });
  }, []);

  const updateBPM = useCallback(
    (bpm: number) => setSettings(s => ({ ...s, bpm: Math.max(40, Math.min(300, bpm)) })),
    []
  );
  const updateBeats = useCallback(
    (beats: number) => setSettings(s => ({ ...s, beats })),
    []
  );
  const updateSubdivisions = useCallback(
    (subdivisions: number) => setSettings(s => ({ ...s, subdivisions })),
    []
  );
  const toggleMetrics = useCallback(
    () => setSettings(s => ({ ...s, showMetrics: !s.showMetrics })),
    []
  );
  const toggleStress = useCallback(
    () => setSettings(s => ({ ...s, showStressHighlight: !s.showStressHighlight })),
    []
  );
  const toggleMetronome = useCallback(
    () => setSettings(s => ({ ...s, metronome: !s.metronome })),
    []
  );
  const updateDictionary = useCallback(
    (dict: Record<string, number>) => setSettings(s => ({ ...s, customDictionary: dict })),
    []
  );

  return {
    settings,
    applySongSettings,
    updateBPM,
    updateBeats,
    updateSubdivisions,
    toggleMetrics,
    toggleStress,
    toggleMetronome,
    updateDictionary,
  };
}

