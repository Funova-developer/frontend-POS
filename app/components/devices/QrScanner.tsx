"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { FaCamera } from "react-icons/fa";
import Button from "../ui/Button";

/** Opens the camera, looks for a QR code and hands its text to `onText`. Nothing is recorded or uploaded; the camera stops when this closes. */
export default function QrScanner({ onText, onCancel }: { onText: (text: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let done = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    const tick = () => {
      const v = video.current;
      if (done || !v || !ctx) return;
      if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        ctx.drawImage(v, 0, 0);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        if (hit?.data) {
          done = true;
          onText(hit.data);
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("This browser cannot use the camera here. Type the code instead.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (done) { stream.getTracks().forEach((t) => t.stop()); return; }
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play().catch(() => undefined);
        }
        raf = requestAnimationFrame(tick);
      } catch {
        setError("The camera is blocked or missing. Allow it in the browser, or type the code instead.");
      }
    })();

    return () => {
      done = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onText]);

  return (
    <div className="d-flex flex-column gap-2 align-items-center">
      {error ? (
        <div className="fv-error text-center" role="alert">{error}</div>
      ) : (
        <div className="fv-scan-frame">
          <video ref={video} muted playsInline aria-label="Camera" />
          <span className="fv-scan-corners" aria-hidden />
        </div>
      )}
      <div className="small text-secondary d-flex align-items-center gap-2"><FaCamera size={11} /> Point the camera at the QR code on the device.</div>
      <Button variant="ghost" size="sm" onClick={onCancel}>Type the code instead</Button>
    </div>
  );
}
