import { useEffect, useRef, useState } from "react";

interface ResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface EventLike {
  resultIndex: number;
  results: ArrayLike<ResultLike>;
}
interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: EventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => RecognitionLike;

function getRecognition(): RecognitionCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const dictationSupported = () => !!getRecognition();

const MESSAGES: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it in your browser's site settings, or type the description.",
  "service-not-allowed": "Speech recognition is blocked in this browser. Type the description instead.",
  network: "Speech recognition needs an internet connection. Check your connection or type the description.",
  "audio-capture": "The microphone is busy or missing. Stop any recording and try again.",
  "language-not-supported": "Your browser can't recognise this language. Pick another or type the description.",
};

/** Joins the recognised phrases, dropping words that some Android versions repeat. */
function joinResults(results: ArrayLike<ResultLike>): string {
  const parts: string[] = [];
  for (let i = 0; i < results.length; i++) {
    const t = results[i][0].transcript.trim();
    if (!t) continue;
    const last = parts[parts.length - 1];
    if (last && t.toLowerCase().startsWith(last.toLowerCase())) parts[parts.length - 1] = t;
    else parts.push(t);
  }
  return parts.join(" ");
}

export function DictateButton({
  lang,
  disabled,
  onStart,
  onText,
  onActiveChange,
}: {
  /** Spoken language, for example "en-IN" or "hi-IN". */
  lang: string;
  disabled?: boolean;
  /** Called when dictation begins. */
  onStart?: () => void;
  /** Gets everything dictated so far, including words still being recognised. */
  onText: (text: string) => void;
  onActiveChange?: (active: boolean) => void;
}) {
  const [active, setActive] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const rec = useRef<RecognitionLike | null>(null);
  const wanted = useRef(false);
  const committed = useRef("");
  const session = useRef("");

  useEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);

  // Leaving the page must switch the microphone off.
  useEffect(
    () => () => {
      wanted.current = false;
      const r = rec.current;
      rec.current = null;
      if (r) {
        r.onresult = null;
        r.onerror = null;
        r.onend = null;
        try {
          r.stop();
        } catch {
          /* already stopped */
        }
      }
    },
    [],
  );

  if (!getRecognition()) return null;

  const emit = () => onText([committed.current, session.current].filter(Boolean).join(" "));

  function stop() {
    wanted.current = false;
    const r = rec.current;
    rec.current = null;
    setActive(false);
    if (r) {
      try {
        r.stop(); // a last result may still arrive and is passed on
      } catch {
        /* already stopped */
      }
    }
  }

  function start() {
    const Ctor = getRecognition();
    if (!Ctor) return;
    setNote(null);
    try {
      const r = new Ctor();
      r.lang = lang;
      r.continuous = true;
      r.interimResults = true;
      committed.current = "";
      session.current = "";

      r.onresult = (e) => {
        session.current = joinResults(e.results);
        emit();
      };
      r.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return;
        wanted.current = false;
        rec.current = null;
        setActive(false);
        setNote(MESSAGES[e.error] ?? `Dictation stopped (${e.error}). Type the description instead.`);
      };
      // Browsers end recognition after a pause. Carry on while the person is still dictating.
      r.onend = () => {
        if (wanted.current && rec.current === r) {
          committed.current = [committed.current, session.current].filter(Boolean).join(" ");
          session.current = "";
          try {
            r.start();
          } catch {
            stop();
          }
        } else {
          setActive(false);
        }
      };

      rec.current = r;
      wanted.current = true;
      onStart?.();
      r.start();
      setActive(true);
    } catch {
      wanted.current = false;
      rec.current = null;
      setNote("Dictation could not start here. Type the description instead.");
    }
  }

  return (
    <div className="stack">
      {active ? (
        <div className="row">
          <span className="rec-dot" aria-hidden="true" />
          <span role="status">Listening. Speak now.</span>
          <button type="button" className="btn btn-primary" onClick={stop}>
            Stop dictating
          </button>
        </div>
      ) : (
        <div>
          <button type="button" className="btn btn-quiet" disabled={disabled} onClick={start}>
            Speak instead of typing
          </button>
        </div>
      )}
      {note && <p className="muted">{note}</p>}
    </div>
  );
}