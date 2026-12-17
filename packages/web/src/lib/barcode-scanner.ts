'use client';

import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType, NotFoundException } from '@zxing/library';

/** Starts a camera scanner that supports common 1D retail and 2D barcodes across modern browsers. */
export async function startBarcodeCameraScan(
  video: HTMLVideoElement,
  onDetected: (value: string) => void,
): Promise<() => void> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access is unavailable. Use HTTPS or localhost, or connect a USB barcode scanner.');
  }
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.ITF, BarcodeFormat.CODABAR, BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX]);
  const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 90, delayBetweenScanSuccess: 250 });
  let armed = true;
  let missedFrames = 0;
  const controls = await reader.decodeFromConstraints({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, aspectRatio: { ideal: 16 / 9 } } }, video, (result, error) => {
    const value = result?.getText()?.trim();
    if (value) {
      missedFrames = 0;
      if (armed) { armed = false; onDetected(value); }
    } else if (error instanceof NotFoundException) {
      missedFrames += 1;
      if (missedFrames >= 4) armed = true;
    } else if (error) {
      // Per-frame decode misses are normal; only camera setup errors are surfaced by the promise.
    }
  });
  const track = (video.srcObject as MediaStream | null)?.getVideoTracks()[0];
  if (track && typeof track.getCapabilities === 'function') {
    const capabilities = track.getCapabilities() as MediaTrackCapabilities & { focusMode?: string[]; zoom?: { min: number; max: number } };
    const advanced: Array<MediaTrackConstraintSet> = [];
    if (capabilities.focusMode?.includes('continuous')) advanced.push({ focusMode: 'continuous' } as MediaTrackConstraintSet);
    if (capabilities.zoom) advanced.push({ zoom: Math.min(capabilities.zoom.max, Math.max(capabilities.zoom.min, 1.5)) } as MediaTrackConstraintSet);
    if (advanced.length) void track.applyConstraints({ advanced }).catch(() => undefined);
  }
  return () => controls.stop();
}
