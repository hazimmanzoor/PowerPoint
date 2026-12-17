'use client';

import { useEffect, useRef, useState } from 'react';
import { Alert, Button } from './ui';
import { getErrorMessage } from '@/lib/errors';

/** Reads barcodes with the camera until it is closed. Each code is reported once while it is in view. */
export function BarcodeCamera({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [error, setError] = useState('');

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let active = true;
    let stop: (() => void) | undefined;
    // The decoder is large, so it is only downloaded when the camera is used.
    import('@/lib/barcode-scanner')
      .then(({ startBarcodeCameraScan }) => startBarcodeCameraScan(video, (code) => active && onCodeRef.current(code)))
      .then((stopScanner) => {
        if (active) stop = stopScanner;
        else stopScanner();
      })
      .catch((cause) => {
        if (!active) return;
        const denied = cause instanceof DOMException && cause.name === 'NotAllowedError';
        setError(denied ? 'Camera access is blocked. Allow the camera for this site in your browser settings, then try again.' : getErrorMessage(cause, 'The camera could not be started.'));
      });
    return () => {
      active = false;
      stop?.();
      video.srcObject = null;
    };
  }, []);

  if (error) {
    return (
      <Alert variant="warning" title="The camera did not start" onClose={onClose}>
        {error}
      </Alert>
    );
  }
  return (
    <div>
      <div className="barcode-camera-view">
        <video ref={videoRef} autoPlay muted playsInline aria-label="Camera view" className="scanner-camera-video" />
        <span className="scanner-target" aria-hidden="true" />
        <p className="scanner-camera-hint">Hold the barcode inside the frame</p>
      </div>
      <div className="mt-2 flex justify-center">
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close camera
        </Button>
      </div>
    </div>
  );
}
