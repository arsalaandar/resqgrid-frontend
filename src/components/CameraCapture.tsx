import { useEffect, useRef, useState } from "react";

/* These mirror the server's limits, so the shutter explains itself before an upload is refused. */
export const MAX_GPS_ACCURACY_M = 50;
/* Must match the backend's INCIDENT_PHOTO_MAX_DISTANCE_METERS. */
export const MAX_DISTANCE_M = Number(import.meta.env.VITE_MAX_PHOTO_DISTANCE_M) || 100;
const MAX_FIX_AGE_MS = 20_000;
const MAX_SIDE_PX = 1920;

export interface CapturedPhoto {
  file: File;
  latitude: number;
  longitude: number;
  accuracy_m: number;
  captured_at: string;
}

export function cameraSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    "geolocation" in navigator
  );
}

function metersBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radius = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * radius * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function cameraMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera access was blocked. Allow the camera for this site in your browser settings, then open the camera again.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found on this device.";
  if (name === "NotReadableError") return "Another app is using the camera. Close it and try again.";
  return "The camera could not be started.";
}

/** Prints the stamp into the picture itself, on a dark bar along the bottom edge. */
function drawStamp(ctx: CanvasRenderingContext2D, width: number, height: number, lines: string[]) {
  const size = Math.max(14, Math.round(width / 38));
  const pad = Math.round(size * 0.6);
  const lineHeight = Math.round(size * 1.3);
  const barHeight = pad * 2 + lineHeight * lines.length;
  ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
  ctx.fillRect(0, height - barHeight, width, barHeight);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textBaseline = "top";
  lines.forEach((line, i) => ctx.fillText(line, pad, height - barHeight + pad + i * lineHeight, width - pad * 2));
}

interface Props {
  incident: { latitude: number; longitude: number };
  /** Printed on every photo, for example "Incident #12". */
  label: string;
  count: number;
  max: number;
  onCapture: (photo: CapturedPhoto) => void;
  disabled?: boolean;
}

export function CameraCapture({ incident, label, count, max, onCapture, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [gpsDenied, setGpsDenied] = useState(false);
  const [ready, setReady] = useState(false);
  const [fix, setFix] = useState<GeolocationPosition | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [shotError, setShotError] = useState<string | null>(null);
  const [justTook, setJustTook] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fixRef = useRef<GeolocationPosition | null>(null);

  // The camera and the GPS run only while the camera screen is open.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    let stream: MediaStream | null = null;
    setCamError(null);
    setGpsDenied(false);

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      .then((s) => {
        if (!alive) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const video = videoRef.current;
        if (video) {
          video.srcObject = s;
          void video.play().catch(() => undefined);
        }
      })
      .catch((err) => alive && setCamError(cameraMessage(err)));

    const watchId = navigator.geolocation.watchPosition(
      (p) => {
        if (!alive) return;
        fixRef.current = p;
        setFix(p);
      },
      (e) => {
        // A timeout is not fatal: the watch keeps looking. Only a refusal is.
        if (alive && e.code === e.PERMISSION_DENIED) setGpsDenied(true);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );

    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);

    return () => {
      alive = false;
      stream?.getTracks().forEach((t) => t.stop());
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(tick);
      document.removeEventListener("keydown", onKey);
      fixRef.current = null;
      setFix(null);
      setReady(false);
    };
  }, [open]);

  const accuracy = fix ? fix.coords.accuracy : null;
  const distance = fix ? metersBetween(incident.latitude, incident.longitude, fix.coords.latitude, fix.coords.longitude) : null;

  let problem: string | null = null;
  if (camError) problem = camError;
  else if (gpsDenied) problem = "Location access was blocked. Allow location for this site, then open the camera again.";
  else if (!ready) problem = "Starting the camera.";
  else if (!fix) problem = "Waiting for a GPS reading. Stay outdoors and hold still.";
  else if (now - fix.timestamp > MAX_FIX_AGE_MS) problem = "The GPS reading is out of date. Waiting for a new one.";
  else if (accuracy !== null && accuracy > MAX_GPS_ACCURACY_M) {
    problem = `GPS is accurate to only ${Math.round(accuracy)} m. Move outdoors and wait a few seconds.`;
  } else if (distance !== null && distance > MAX_DISTANCE_M) {
    problem = `You are ${Math.round(distance)} m from the incident. Photos must be taken within ${MAX_DISTANCE_M} m. Do not go closer to danger.`;
  } else if (count >= max) problem = `You have added the maximum of ${max} photos.`;

  async function shoot() {
    const video = videoRef.current;
    const position = fixRef.current;
    if (!video || !position || problem) return;
    setShotError(null);

    const sourceW = video.videoWidth;
    const sourceH = video.videoHeight;
    if (!sourceW || !sourceH) return setShotError("The camera is not ready yet.");

    const takenAt = new Date();
    const scale = Math.min(1, MAX_SIDE_PX / Math.max(sourceW, sourceH));
    const width = Math.round(sourceW * scale);
    const height = Math.round(sourceH * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return setShotError("This browser could not prepare the photo.");

    ctx.drawImage(video, 0, 0, width, height);
    const { latitude, longitude, accuracy: acc } = position.coords;
    drawStamp(ctx, width, height, [
      `${latitude.toFixed(6)}, ${longitude.toFixed(6)}  (accurate to ${Math.round(acc)} m)`,
      `${takenAt.toLocaleString("en-IN")}  ${label}`,
    ]);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) return setShotError("The photo could not be saved. Try again.");

    onCapture({
      file: new File([blob], `camera-${takenAt.getTime()}.jpg`, { type: "image/jpeg" }),
      latitude,
      longitude,
      accuracy_m: acc,
      captured_at: takenAt.toISOString(),
    });
    setJustTook(true);
    window.setTimeout(() => setJustTook(false), 1200);
  }

  return (
    <>
      <button
        type="button"
        className="btn btn-primary"
        disabled={disabled || count >= max}
        onClick={() => {
          setShotError(null);
          setOpen(true);
        }}
      >
        {count === 0 ? "Open camera" : "Take more photos"}
      </button>

      {open && (
        <div className="camera" role="dialog" aria-modal="true" aria-label="Take photos">
          <video ref={videoRef} className="camera-video" playsInline muted autoPlay onPlaying={() => setReady(true)} />
          <div className="camera-bar">
            <p className="camera-status" aria-live="polite">
              {problem ??
                `GPS ready, accurate to ${Math.round(accuracy ?? 0)} m, ${Math.round(distance ?? 0)} m from the incident.`}
            </p>
            {shotError && <p className="camera-status">{shotError}</p>}
            <div className="camera-actions">
              <button type="button" className="btn btn-inverse" onClick={() => setOpen(false)}>
                Done ({count} of {max})
              </button>
              <button type="button" className="camera-shutter" aria-label="Take photo" disabled={problem !== null} onClick={() => void shoot()} />
              <span className="camera-flash" aria-live="polite">
                {justTook ? "Photo added" : ""}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}