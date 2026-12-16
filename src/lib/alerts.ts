import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./client";

interface Summary {
  new_count: number;
  latest_id: number | null;
}

const POLL_MS = 30_000;
const SOUND_KEY = "resqgrid.alertSound";

function readSoundPref(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === "on";
  } catch {
    return false;
  }
}

function writeSoundPref(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    /* storage can be blocked; the choice then lasts until the page closes */
  }
}

let audio: AudioContext | null = null;

/** Two short tones. Browsers only allow sound after a tap, so this is called from the toggle first. */
export function playChime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio = audio ?? new Ctx();
    void audio.resume();
    const start = audio.currentTime;
    [880, 660].forEach((freq, i) => {
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.25, start + i * 0.22 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + i * 0.22 + 0.2);
      osc.connect(gain).connect(audio!.destination);
      osc.start(start + i * 0.22);
      osc.stop(start + i * 0.22 + 0.22);
    });
  } catch {
    /* no sound is not an error */
  }
}

/**
 * Polls how many reports in an official's area wait for acknowledgement.
 * Tells the caller when a newer report has arrived since the last check.
 */
export function useNewReports(enabled: boolean) {
  const [count, setCount] = useState(0);
  const [failed, setFailed] = useState(false);
  const [sound, setSoundState] = useState(readSoundPref);
  const lastId = useRef<number | null | undefined>(undefined);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const check = useCallback(async () => {
    try {
      const s = await api<Summary>("/api/v1/incidents/assigned/summary");
      setCount(s.new_count);
      setFailed(false);
      // The first answer is the starting point. Only later increases make a sound.
      if (lastId.current !== undefined && s.latest_id !== null && s.latest_id !== lastId.current) {
        if (lastId.current === null || s.latest_id > lastId.current) {
          if (soundRef.current) playChime();
        }
      }
      lastId.current = s.latest_id;
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    lastId.current = undefined;
    void check();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, check]);

  // The tab title shows the count, so it is visible from another tab.
  useEffect(() => {
    if (!enabled) return;
    const base = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = count > 0 ? `(${count}) ${base}` : base;
    return () => {
      document.title = base;
    };
  }, [enabled, count]);

  function setSound(on: boolean) {
    setSoundState(on);
    writeSoundPref(on);
    if (on) playChime(); // the tap that turns it on also unlocks audio
  }

  return { count, failed, sound, setSound, refresh: check };
}