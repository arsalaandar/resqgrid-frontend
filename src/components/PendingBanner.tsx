import { useEffect, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { dismissPendingNotices, flushPending, getPendingState, subscribePending } from "../lib/pending";

const RETRY_EVERY_MS = 30_000;

export function PendingBanner({ userId }: { userId: number }) {
  const p = useSyncExternalStore(subscribePending, getPendingState);

  // Look for saved reports when the app opens, when the browser says it is back
  // online, and every 30 seconds, since a weak connection may never say so.
  useEffect(() => {
    const run = () => void flushPending(userId);
    run();
    window.addEventListener("online", run);
    const timer = window.setInterval(run, RETRY_EVERY_MS);
    return () => {
      window.removeEventListener("online", run);
      window.clearInterval(timer);
    };
  }, [userId]);

  if (p.waiting === 0 && p.sent.length === 0 && p.refused.length === 0) return null;

  return (
    <div className="slowbar" role="status">
      {p.waiting > 0 && (
        <p>
          {p.waiting} report{p.waiting > 1 ? "s" : ""} saved on this phone, waiting to send.{" "}
          <button type="button" className="btn btn-quiet" disabled={p.sending} onClick={() => void flushPending(userId)}>
            {p.sending ? "Sending" : "Send now"}
          </button>
        </p>
      )}
      {p.sent.map((s) => (
        <p key={s.incidentId}>
          Your saved report was sent as incident #{s.incidentId}.{" "}
          <Link to={`/report/${s.incidentId}/photos`}>Add its photos</Link> so officials can see it.
          {s.voiceFailed && " The voice message could not be attached."}
        </p>
      ))}
      {p.refused.map((m, i) => (
        <p key={i}>A saved report was refused and removed: {m}</p>
      ))}
      {(p.sent.length > 0 || p.refused.length > 0) && (
        <button type="button" className="btn btn-quiet" onClick={dismissPendingNotices}>
          Dismiss
        </button>
      )}
    </div>
  );
}