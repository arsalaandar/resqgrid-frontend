import { useEffect, useMemo, useRef, useState } from "react";
import { ErrorNote } from "./ui";

export const MAX_VOICE_SECONDS = 120;
export const MAX_VOICE_BYTES = 5 * 1024 * 1024;

// Chrome and Android record WebM, Safari and iPhone record MP4, Firefox records Ogg.
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

function pickType(): string | undefined {
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}

export function voiceExtension(blob: Blob): string {
  if (blob.type.includes("mp4")) return "m4a";
  if (blob.type.includes("ogg")) return "ogg";
  return "webm";
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function micMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone access is blocked. Allow it in your browser's site settings, or type the description instead.";
  if (name === "NotFoundError") return "No microphone was found on this device.";
  return "The recording could not start. Try again.";
}

export function VoiceRecorder({
  value,
  onChange,
  onRecordingChange,
  disabled,
}: {
  value: Blob | null;
  onChange: (b: Blob | null) => void;
  onRecordingChange?: (recording: boolean) => void;
  /** Blocks starting a recording, for example while dictation is running. */
  disabled?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const supported = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    onRecordingChange?.(recording);
  }, [recording, onRecordingChange]);

  const url = useMemo(() => (value ? URL.createObjectURL(value) : null), [value]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  function release() {
    window.clearInterval(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }

  function stop() {
    if (recorder.current && recorder.current.state === "recording") recorder.current.stop();
  }

  // Leaving the page mid-recording must switch the microphone off.
  useEffect(
    () => () => {
      const r = recorder.current;
      if (r) {
        r.onstop = null;
        if (r.state !== "inactive") r.stop();
      }
      release();
    },
    [],
  );

  useEffect(() => {
    if (recording && seconds >= MAX_VOICE_SECONDS) stop();
  }, [recording, seconds]);

  async function start() {
    setError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const type = pickType();
      const r = new MediaRecorder(s, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      r.onstop = () => {
        release();
        setRecording(false);
        const blob = new Blob(chunks, { type: r.mimeType || type || "audio/webm" });
        if (blob.size === 0) return setError("Nothing was recorded. Try again.");
        if (blob.size > MAX_VOICE_BYTES) return setError("That recording is too large. Record a shorter message.");
        onChange(blob);
      };
      recorder.current = r;
      r.start();
      setSeconds(0);
      setRecording(true);
      timer.current = window.setInterval(() => setSeconds((x) => x + 1), 1000);
    } catch (err) {
      release();
      setError(micMessage(err));
    }
  }

  if (!supported) {
    return (
      <p className="muted">
        This browser can't record audio here. Voice messages need a recent browser and a secure (https) connection.
      </p>
    );
  }

  return (
    <div className="recorder">
      {recording ? (
        <div className="row">
          <span className="rec-dot" aria-hidden="true" />
          <span role="status">
            Recording {clock(seconds)} of {clock(MAX_VOICE_SECONDS)}
          </span>
          <button type="button" className="btn btn-primary" onClick={stop}>
            Stop
          </button>
        </div>
      ) : value && url ? (
        <div className="stack">
          <audio controls src={url} />
          <div className="row">
            <button type="button" className="btn btn-quiet" disabled={disabled} onClick={start}>
              Record again
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => onChange(null)}>
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-quiet" disabled={disabled} onClick={start}>
          Record a voice message
        </button>
      )}
      <ErrorNote message={error} />
    </div>
  );
}