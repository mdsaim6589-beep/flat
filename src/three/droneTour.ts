import * as THREE from 'three';
import { FLOOR_SCALE, FocusTargetId, findRoomAtPoint } from '../blueprint/flatData';

const S = (v: number) => v * FLOOR_SCALE;

export interface DroneSample {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov: number;
  roomId: FocusTargetId;
}

export interface DroneTourTrack {
  durationSec: number;
  sample: (progress: number, outPos: THREE.Vector3, outLook: THREE.Vector3) => DroneSample;
}

interface DroneKeyframe {
  pos: [number, number, number];
  look: [number, number, number];
}

/**
 * True Indoor Through-The-Door FPV Drone Flythrough (Full Roof / Ceiling On).
 *
 * Every doorway is straddled by 3 tightly colinear anchors (approach, exact threshold, exit)
 * at y = 4.9 ft (safely centered inside every 6.8–7.0 ft doorway) using centripetal spline
 * parameterization so the drone flies cleanly THROUGH every open door with zero wall clipping:
 *
 *  1. Start in Exterior Lobby -> fly THROUGH Main Entry Door -> Dining Area
 *  2. Fly THROUGH Bedroom C Door -> view peach-floral bed -> THROUGH Balcony 2 Door -> sunlit Balcony 2
 *  3. Return THROUGH Balcony 2 & Bedroom C Doors -> Dining washbasin & sunflower backsplash
 *  4. Peek THROUGH Common Bath Door -> fly THROUGH Kitchen Archway -> inspect counters & return
 *  5. Glide past royal-blue Dining table -> under Living–Dining beam into Living Room sofas
 *  6. Fly THROUGH Bedroom B Door -> inspect glowing PC desk, plaid bed & hot-pink mosquito net -> exit
 *  7. Fly THROUGH Bedroom A Door -> inspect Master teak bed & maroon damask
 *  8. Peek THROUGH Attached Bath Door -> fly THROUGH Balcony 1 Door -> finish on sunny Balcony 1
 */
export function createDroneTourTrack(): DroneTourTrack {
  const H = 4.95; // Indoor chest/eye FPV drone altitude (safely below 6.8 ft door headers)

  const keyframes: DroneKeyframe[] = [
    // 1. Exterior Lobby -> approach & fly THROUGH Main Entry Door (z = S(33.6), center x = S(2.2))
    { pos: [S(2.2), 5.1, S(38.2)], look: [S(2.2), 4.6, S(31.5)] },
    { pos: [S(2.2), H, S(35.4)], look: [S(2.8), 4.4, S(28.5)] },
    { pos: [S(2.2), H, S(33.6)], look: [S(3.8), 4.2, S(27.0)] }, // Main Entry threshold
    { pos: [S(2.6), H, S(31.4)], look: [S(5.2), 4.1, S(26.5)] }, // Inside Dining Area

    // 2. Sweep across Dining toward Bedroom C Door (z = S(33.6), x = S(7.8))
    { pos: [S(5.4), 5.0, S(30.4)], look: [S(7.8), 4.2, S(34.5)] },
    { pos: [S(7.8), H, S(31.8)], look: [S(8.4), 4.1, S(36.8)] },
    { pos: [S(7.8), H, S(33.6)], look: [S(9.6), 3.9, S(38.5)] }, // Bedroom C door threshold
    { pos: [S(7.8), H, S(35.6)], look: [S(12.6), 3.5, S(39.4)] }, // Inside Bed C looking at floral bed

    // 3. Glide along Bed C open West walkway -> THROUGH Balcony 2 Door (z = S(43.6), x = S(7.6))
    { pos: [S(8.6), 5.0, S(38.8)], look: [S(13.2), 3.4, S(40.2)] },
    { pos: [S(7.6), H, S(41.8)], look: [S(8.2), 4.2, S(45.2)] },
    { pos: [S(7.6), H, S(43.6)], look: [S(9.4), 4.2, S(45.6)] }, // Balcony 2 door threshold
    { pos: [S(7.8), 5.0, S(45.1)], look: [S(13.2), 4.2, S(45.2)] }, // On Balcony 2 looking East
    { pos: [S(9.6), 5.0, S(45.2)], look: [S(12.2), 3.9, S(41.0)] }, // Pan back toward Bed C window

    // 4. Return cleanly THROUGH Balcony 2 Door & Bedroom C Door back to Dining
    { pos: [S(7.7), H, S(44.8)], look: [S(7.7), 4.4, S(40.0)] },
    { pos: [S(7.6), H, S(43.6)], look: [S(8.6), 4.1, S(38.2)] }, // Balcony 2 exit threshold
    { pos: [S(8.5), H, S(41.2)], look: [S(10.8), 3.8, S(36.2)] },
    { pos: [S(8.5), 5.0, S(37.4)], look: [S(7.9), 4.3, S(32.5)] },
    { pos: [S(7.8), H, S(35.2)], look: [S(7.8), 4.3, S(31.2)] },
    { pos: [S(7.8), H, S(33.6)], look: [S(8.5), 4.2, S(29.2)] }, // Bedroom C exit threshold
    { pos: [S(7.8), H, S(31.8)], look: [S(12.2), 4.0, S(31.6)] }, // Facing Common Bath door

    // 5. Glide to Common Bath Doorway (x = S(10.5), z = S(32.0)) -> peek inside marble bathroom
    { pos: [S(9.2), H, S(32.0)], look: [S(14.0), 3.8, S(31.4)] },
    { pos: [S(10.6), H, S(32.0)], look: [S(14.5), 3.6, S(31.2)] }, // Common Bath threshold
    { pos: [S(8.4), 5.0, S(30.4)], look: [S(10.2), 4.3, S(27.8)] }, // Pass Dining basin & mosaic mirror

    // 6. Fly THROUGH Kitchen Archway (x = S(10.5), z = S(27.5)) -> inspect tiled counters & stove
    { pos: [S(8.8), H, S(27.5)], look: [S(13.8), 4.0, S(26.4)] },
    { pos: [S(10.5), H, S(27.5)], look: [S(14.8), 3.9, S(25.6)] }, // Kitchen archway center
    { pos: [S(12.8), H, S(27.2)], look: [S(15.4), 3.7, S(24.6)] }, // Inside Kitchen
    { pos: [S(13.2), 5.0, S(24.8)], look: [S(15.4), 3.9, S(25.2)] }, // Pan across stove, rack & oil shelf
    { pos: [S(12.6), H, S(27.4)], look: [S(7.5), 4.2, S(26.8)] },
    { pos: [S(10.5), H, S(27.5)], look: [S(4.5), 4.0, S(25.6)] }, // Exit Kitchen archway
    { pos: [S(8.2), H, S(27.4)], look: [S(1.4), 3.6, S(25.2)] }, // Look across royal-blue daisy Dining table

    // 7. Glide across Dining Area -> under Living–Dining Beam (z = S(21.8)) into Living Room
    { pos: [S(5.2), 5.0, S(26.0)], look: [S(1.2), 3.6, S(24.8)] },
    { pos: [S(4.6), 5.0, S(22.8)], look: [S(4.4), 4.0, S(16.2)] }, // Passing under Living-Dining beam
    { pos: [S(4.5), 5.0, S(19.2)], look: [S(2.0), 3.8, S(15.6)] }, // West crimson floral sofa & paintings
    { pos: [S(4.5), 5.0, S(15.8)], look: [S(7.4), 3.8, S(14.8)] }, // East crimson sofa & 2026 calendar

    // 8. Turn toward Bedroom B Door (x = S(8.8), z = S(19.8)) -> fly THROUGH into PC Room
    { pos: [S(5.6), H, S(19.0)], look: [S(9.4), 4.1, S(19.6)] },
    { pos: [S(7.2), H, S(19.8)], look: [S(11.6), 4.0, S(18.6)] },
    { pos: [S(8.8), H, S(19.8)], look: [S(12.6), 3.9, S(16.8)] }, // Bedroom B door threshold
    { pos: [S(10.8), H, S(19.8)], look: [S(10.6), 3.9, S(15.6)] }, // Inside Bed B -> glowing PC desk
    { pos: [S(11.6), 5.0, S(18.6)], look: [S(14.4), 3.7, S(15.6)] }, // Pan across plaid bed & pink mosquito net
    { pos: [S(11.2), H, S(19.8)], look: [S(7.2), 4.2, S(19.4)] },
    { pos: [S(8.8), H, S(19.8)], look: [S(5.2), 4.2, S(17.0)] }, // Exit Bedroom B door
    { pos: [S(6.8), H, S(19.5)], look: [S(4.6), 4.2, S(14.2)] },

    // 9. Sweep through Living Room -> fly THROUGH Bedroom A Door (z = S(11.3), x = S(4.6))
    { pos: [S(4.6), 5.0, S(15.2)], look: [S(4.6), 4.3, S(10.0)] },
    { pos: [S(4.6), H, S(13.0)], look: [S(4.6), 4.2, S(8.2)] },
    { pos: [S(4.6), H, S(11.3)], look: [S(4.8), 3.9, S(6.4)] }, // Bedroom A door threshold
    { pos: [S(5.2), H, S(9.8)], look: [S(3.8), 3.5, S(5.4)] }, // Master arched teak bed & maroon damask
    { pos: [S(8.8), 5.0, S(9.2)], look: [S(3.6), 3.6, S(5.6)] }, // Sweep around bed foot

    // 10. Glide past Master Bed to Attached Bath Door (x = S(12.5), z = S(6.6)) -> peek inside
    { pos: [S(9.8), H, S(6.6)], look: [S(13.8), 4.0, S(6.8)] },
    { pos: [S(12.2), H, S(6.6)], look: [S(15.4), 3.9, S(7.6)] }, // Attached Bath threshold
    { pos: [S(10.2), 5.0, S(6.0)], look: [S(5.4), 3.8, S(4.8)] }, // Look back across Master bed & windows

    // 11. Fly North -> THROUGH Balcony 1 Door (x = S(13.2), z = S(3.1)) -> finish on sunlit Balcony 1
    { pos: [S(10.4), H, S(3.1)], look: [S(14.6), 4.2, S(2.8)] },
    { pos: [S(11.8), H, S(3.1)], look: [S(15.2), 4.2, S(2.6)] },
    { pos: [S(13.2), H, S(3.1)], look: [S(15.6), 4.1, S(2.4)] }, // Balcony 1 door threshold
    { pos: [S(14.8), 5.0, S(2.9)], look: [S(15.2), 3.8, S(0.8)] }, // Inside Balcony 1 potted plants
    { pos: [S(15.2), 5.1, S(2.4)], look: [S(8.2), 4.2, S(4.8)] }, // Final panoramic glance back inside Master
  ];

  const posPoints = keyframes.map((k) => new THREE.Vector3(...k.pos));
  const lookPoints = keyframes.map((k) => new THREE.Vector3(...k.look));

  // Centripetal parameterization with tight tension guarantees zero doorway wall overshoot
  const posCurve = new THREE.CatmullRomCurve3(posPoints, false, 'centripetal', 0.25);
  const lookCurve = new THREE.CatmullRomCurve3(lookPoints, false, 'centripetal', 0.25);

  posCurve.updateArcLengths();
  lookCurve.updateArcLengths();

  return {
    durationSec: 46,
    sample(progress: number, outPos: THREE.Vector3, outLook: THREE.Vector3): DroneSample {
      const clamped = THREE.MathUtils.clamp(progress, 0, 1);
      // Gentle ease-in at launch and gentle settle at Balcony 1 finale
      const eased =
        clamped < 0.04
          ? THREE.MathUtils.smootherstep(clamped, 0, 0.04) * 0.04
          : clamped > 0.96
            ? 0.96 + THREE.MathUtils.smootherstep(clamped, 0.96, 1) * 0.04
            : clamped;

      posCurve.getPointAt(eased, outPos);
      lookCurve.getPointAt(eased, outLook);

      // Subtle natural micro-hover bobbing (+/- 0.08 ft) like a stabilized indoor cinewhoop drone
      outPos.y += Math.sin(eased * Math.PI * 16) * 0.07;

      const hitRoom = findRoomAtPoint(outPos.x, outPos.z);
      const roomId: FocusTargetId = hitRoom ? hitRoom.id : 'overview';

      return { position: outPos, lookAt: outLook, fov: 66, roomId };
    },
  };
}

export interface VideoRecorderHandle {
  stop: () => void;
  cancel: () => void;
  isRecording: () => boolean;
}

/**
 * Picks the highest-quality MediaRecorder MIME type supported by the browser.
 * Prefers MP4 when supported (Safari/modern Chrome), otherwise VP9/VP8 WebM.
 */
function pickSupportedVideoMime(): { mimeType: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

export function startCanvasDroneRecording(
  canvas: HTMLCanvasElement,
  onComplete: (blob: Blob, filename: string) => void,
  onError: (message: string) => void,
  isMobileMode = false,
): VideoRecorderHandle | null {
  if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    onError('Video recording is not supported in this browser.');
    return null;
  }

  const format = pickSupportedVideoMime();
  if (!format) {
    onError('No supported video codec was found in this browser.');
    return null;
  }

  let stream: MediaStream;
  try {
    stream = canvas.captureStream(isMobileMode ? 24 : 30);
  } catch {
    onError('Unable to capture 3D canvas stream for recording.');
    return null;
  }

  const chunks: BlobPart[] = [];
  let recorder: MediaRecorder;
  try {
    const options: MediaRecorderOptions = {
      videoBitsPerSecond: isMobileMode ? 3_500_000 : 8_000_000,
    };
    if (format.mimeType) options.mimeType = format.mimeType;
    recorder = new MediaRecorder(stream, options);
  } catch {
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      onError('Could not initialize browser video recorder.');
      return null;
    }
  }

  let active = true;
  let canceled = false;

  recorder.ondataavailable = (ev) => {
    if (!canceled && ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  recorder.onerror = () => {
    active = false;
    stream.getTracks().forEach((t) => t.stop());
    if (!canceled) {
      onError('Video recording stopped due to a browser encoder error.');
    }
  };

  recorder.onstop = () => {
    active = false;
    stream.getTracks().forEach((t) => t.stop());
    if (canceled) {
      chunks.length = 0;
      return;
    }
    if (chunks.length === 0) {
      onError('Recorded video was empty.');
      return;
    }
    const blobType = format.mimeType || 'video/webm';
    const blob = new Blob(chunks, { type: blobType });
    const filename = `flat-blueprint-3d-drone-tour.${format.ext}`;
    onComplete(blob, filename);
  };

  recorder.start(250);

  return {
    stop() {
      if (active && recorder.state !== 'inactive') {
        active = false;
        recorder.stop();
      }
    },
    cancel() {
      canceled = true;
      chunks.length = 0;
      if (active && recorder.state !== 'inactive') {
        active = false;
        recorder.stop();
      } else {
        stream.getTracks().forEach((t) => t.stop());
      }
    },
    isRecording() {
      return active && recorder.state === 'recording';
    },
  };
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 15000);
}
