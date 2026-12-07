(() => {
  'use strict';

  // DOM Elements
  const appEl = document.getElementById('app');
  const cameraVideo = document.getElementById('cameraVideo');
  const gridOverlay = document.getElementById('gridOverlay');
  const stage = document.getElementById('stage');
  const imageTransformLayer = document.getElementById('imageTransformLayer');
  const traceImage = document.getElementById('traceImage');
  const emptyState = document.getElementById('emptyState');
  const cameraNotice = document.getElementById('cameraNotice');
  const cameraNoticeTitle = document.getElementById('cameraNoticeTitle');
  const cameraNoticeDesc = document.getElementById('cameraNoticeDesc');
  const toastEl = document.getElementById('toast');

  // Controls
  const fileInput = document.getElementById('fileInput');
  const emptyPickBtn = document.getElementById('emptyPickBtn');
  const pickImageBtn = document.getElementById('pickImageBtn');
  const switchCameraBtn = document.getElementById('switchCameraBtn');
  const torchBtn = document.getElementById('torchBtn');
  const bgModeBtn = document.getElementById('bgModeBtn');
  const retryCameraBtn = document.getElementById('retryCameraBtn');
  const lightboardToggleBtn = document.getElementById('lightboardToggleBtn');

  const lockToggleBtn = document.getElementById('lockToggleBtn');
  const lockLabel = document.getElementById('lockLabel');
  const lockProgress = document.getElementById('lockProgress');
  const dockLockBtn = document.getElementById('dockLockBtn');

  const opacitySlider = document.getElementById('opacitySlider');
  const opacityValue = document.getElementById('opacityValue');
  const toolsToggleBtn = document.getElementById('toolsToggleBtn');
  const toolsDrawer = document.getElementById('toolsDrawer');

  const filterButtons = Array.from(document.querySelectorAll('.seg-btn[data-filter]'));
  const sampleButtons = Array.from(document.querySelectorAll('.sample-chip[data-sample]'));
  const rotate90Btn = document.getElementById('rotate90Btn');
  const flipHBtn = document.getElementById('flipHBtn');
  const gridBtn = document.getElementById('gridBtn');
  const resetTransformBtn = document.getElementById('resetTransformBtn');

  // App State
  const state = {
    hasImage: false,
    locked: false,
    lightboard: false,
    grid: false,
    toolsOpen: false,
    facingMode: 'environment',
    torchOn: false,
    opacity: 0.55,
    filter: 'none', // 'none' | 'bw' | 'sketch' | 'invert'
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    flipX: false,
    originalSrc: null,
    sketchSrc: null,
    objectUrl: null,
  };

  let currentStream = null;
  let wakeLock = null;
  let toastTimer = null;

  // Built-in Sample Sketches (crisp SVG line art)
  const SAMPLES = {
    cat: `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
        <g fill="none" stroke="#111827" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M110 170 L95 75 L165 120 Q200 110 235 120 L305 75 L290 170 Q320 215 305 265 Q285 325 200 325 Q115 325 95 265 Q80 215 110 170 Z"/>
          <path d="M122 145 L112 98 L152 126"/>
          <path d="M278 145 L288 98 L248 126"/>
          <circle cx="155" cy="205" r="14"/>
          <circle cx="245" cy="205" r="14"/>
          <path d="M190 235 L210 235 L200 248 Z"/>
          <path d="M200 248 Q185 268 168 258"/>
          <path d="M200 248 Q215 268 232 258"/>
          <path d="M60 220 L125 230 M55 245 L122 245 M65 270 L126 260"/>
          <path d="M340 220 L275 230 M345 245 L278 245 M335 270 L274 260"/>
        </g>
      </svg>
    `)}`,
    flower: `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
        <g fill="none" stroke="#111827" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="200" cy="145" r="28"/>
          <path d="M200 117 C175 65, 225 65, 200 117"/>
          <path d="M225 130 C275 100, 290 155, 228 152"/>
          <path d="M220 165 C270 195, 235 240, 204 173"/>
          <path d="M180 165 C130 195, 165 240, 196 173"/>
          <path d="M175 130 C125 100, 110 155, 172 152"/>
          <path d="M200 175 Q205 255 196 345"/>
          <path d="M200 255 Q255 225 275 255 Q245 285 200 265"/>
          <path d="M199 285 Q145 255 125 285 Q155 315 199 295"/>
        </g>
      </svg>
    `)}`,
    butterfly: `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
        <g fill="none" stroke="#111827" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
          <ellipse cx="200" cy="215" rx="12" ry="68"/>
          <circle cx="200" cy="135" r="14"/>
          <path d="M194 123 Q175 85 150 80"/>
          <path d="M206 123 Q225 85 250 80"/>
          <path d="M188 175 C110 95, 45 145, 75 215 C95 255, 155 235, 188 210"/>
          <path d="M212 175 C290 95, 355 145, 325 215 C305 255, 245 235, 212 210"/>
          <path d="M188 215 C120 235, 95 305, 145 315 C175 320, 188 275, 190 245"/>
          <path d="M212 215 C280 235, 305 305, 255 315 C225 320, 212 275, 210 245"/>
          <circle cx="122" cy="175" r="16"/>
          <circle cx="278" cy="175" r="16"/>
          <circle cx="148" cy="272" r="11"/>
          <circle cx="252" cy="272" r="11"/>
        </g>
      </svg>
    `)}`,
  };

  // Helpers
  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function normalizeAngleDelta(deg) {
    let d = deg;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return d;
  }

  function showToast(message, duration = 2200) {
    toastEl.textContent = message;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('visible');
    }, duration);
  }

  // Wake Lock to keep phone screen awake while drawing
  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      if (wakeLock) return;
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } catch {
      // Ignore if battery saver or permission blocks wake lock
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      requestWakeLock();
    }
  });

  // Camera Management
  function stopCamera() {
    if (currentStream) {
      currentStream.getTracks().forEach((track) => track.stop());
      currentStream = null;
    }
    cameraVideo.srcObject = null;
    state.torchOn = false;
    torchBtn.classList.remove('active');
    torchBtn.classList.add('hidden');
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showCameraFallback(
        '카메라를 사용할 수 없습니다',
        'HTTPS 환경(GitHub Pages)에서 접속하면 후면 카메라가 켜집니다.'
      );
      return;
    }

    stopCamera();
    cameraNotice.classList.add('hidden');

    const constraints = {
      audio: false,
      video: {
        facingMode: { ideal: state.facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    };

    try {
      currentStream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch {
      // Fallback to generic video constraint (e.g. desktop webcam)
      try {
        currentStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } catch (err) {
        const denied = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
        showCameraFallback(
          denied ? '카메라 권한이 거부되었습니다' : '카메라를 연결할 수 없습니다',
          denied
            ? '브라우저 주소창의 권한 설정에서 카메라를 허용한 뒤 다시 시도하세요.'
            : '기기에 카메라가 없거나 다른 앱에서 사용 중일 수 있습니다.'
        );
        return;
      }
    }

    cameraVideo.srcObject = currentStream;
    cameraVideo.classList.toggle('mirrored', state.facingMode === 'user');

    // Check torch capability
    const [videoTrack] = currentStream.getVideoTracks();
    if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
      try {
        const caps = videoTrack.getCapabilities();
        if (caps && caps.torch) {
          torchBtn.classList.remove('hidden');
        }
      } catch {
        // Torch capability unavailable
      }
    }
  }

  function showCameraFallback(title, desc) {
    cameraNoticeTitle.textContent = title;
    cameraNoticeDesc.textContent = desc;
    cameraNotice.classList.remove('hidden');
  }

  async function toggleTorch() {
    if (!currentStream) return;
    const [videoTrack] = currentStream.getVideoTracks();
    if (!videoTrack) return;

    const next = !state.torchOn;
    try {
      await videoTrack.applyConstraints({ advanced: [{ torch: next }] });
      state.torchOn = next;
      torchBtn.classList.toggle('active', next);
    } catch {
      showToast('이 기기에서는 손전등 제어가 지원되지 않습니다');
    }
  }

  function setLightboardMode(enabled) {
    state.lightboard = enabled;
    appEl.classList.toggle('lightboard', enabled);
    bgModeBtn.classList.toggle('active', enabled);
    if (enabled) {
      cameraNotice.classList.add('hidden');
      showToast('라이트보드(흰 배경) 모드');
    } else {
      showToast('카메라 AR 모드');
      if (!currentStream) startCamera();
    }
  }

  // Transform & Filter Rendering
  function applyTransform() {
    imageTransformLayer.style.transform =
      `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) rotate(${state.rotation.toFixed(2)}deg) scale(${state.scale.toFixed(4)})`;
    traceImage.style.transform = state.flipX ? 'scaleX(-1)' : 'none';
  }

  function applyOpacity(percent) {
    const clamped = clamp(Number(percent) || 55, 5, 100);
    state.opacity = clamped / 100;
    traceImage.style.opacity = String(state.opacity);
    opacitySlider.value = String(clamped);
    opacityValue.textContent = `${clamped}%`;
  }

  function resetTransform() {
    state.x = 0;
    state.y = 0;
    state.scale = 1;
    state.rotation = 0;
    state.flipX = false;
    flipHBtn.classList.remove('active');
    applyTransform();
  }

  function setImageSource(src, { isObjectUrl = false } = {}) {
    if (state.objectUrl && state.objectUrl !== src) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = null;
    }
    if (isObjectUrl) {
      state.objectUrl = src;
    }

    state.originalSrc = src;
    state.sketchSrc = null;
    state.hasImage = true;

    resetTransform();
    setFilter('none');

    traceImage.src = src;
    imageTransformLayer.classList.remove('hidden');
    emptyState.classList.add('hidden');
  }

  function generateSketchDataUrl(imgElement) {
    const maxDim = 960;
    const natW = imgElement.naturalWidth || 400;
    const natH = imgElement.naturalHeight || 400;
    const ratio = Math.min(1, maxDim / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * ratio));
    const h = Math.max(1, Math.round(natH * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(imgElement, 0, 0, w, h);

    const srcData = ctx.getImageData(0, 0, w, h);
    const pixels = srcData.data;
    const gray = new Float32Array(w * h);

    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      gray[i] = 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
    }

    const outData = ctx.createImageData(w, h);
    const out = outData.data;

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const tl = gray[idx - w - 1];
        const tc = gray[idx - w];
        const tr = gray[idx - w + 1];
        const ml = gray[idx - 1];
        const mr = gray[idx + 1];
        const bl = gray[idx + w - 1];
        const bc = gray[idx + w];
        const br = gray[idx + w + 1];

        const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        const mag = Math.sqrt(gx * gx + gy * gy);

        const p = idx * 4;
        // Threshold low noise so background turns transparent for clean AR tracing
        const alpha = mag > 42 ? clamp(Math.round((mag - 42) * 1.45), 0, 255) : 0;
        out[p] = 15;
        out[p + 1] = 23;
        out[p + 2] = 42;
        out[p + 3] = alpha;
      }
    }

    ctx.putImageData(outData, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function setFilter(filterName) {
    state.filter = filterName;
    filterButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === filterName);
    });

    traceImage.classList.remove('filter-bw', 'filter-invert');

    if (!state.originalSrc) return;

    if (filterName === 'sketch') {
      if (!state.sketchSrc) {
        try {
          if (traceImage.complete && traceImage.naturalWidth > 0) {
            state.sketchSrc = generateSketchDataUrl(traceImage);
          }
        } catch {
          // Fallback to high-contrast grayscale if canvas readback fails
          traceImage.classList.add('filter-bw');
          return;
        }
      }
      if (state.sketchSrc) {
        traceImage.src = state.sketchSrc;
      }
      return;
    }

    if (traceImage.src !== state.originalSrc) {
      traceImage.src = state.originalSrc;
    }
    if (filterName === 'bw') traceImage.classList.add('filter-bw');
    if (filterName === 'invert') traceImage.classList.add('filter-invert');
  }

  // Lock & Long-Press Unlock
  const UNLOCK_HOLD_MS = 450;
  let holdRaf = null;
  let holdStartTime = 0;
  let holdingUnlock = false;

  function setLocked(locked) {
    if (locked && !state.hasImage) {
      showToast('먼저 그릴 사진을 불러와주세요');
      return;
    }

    state.locked = locked;
    appEl.classList.toggle('locked', locked);
    lockToggleBtn.setAttribute('aria-pressed', String(locked));
    lockProgress.style.width = '0%';

    if (locked) {
      lockLabel.textContent = '잠금 중 · 길게 눌러 해제';
      if (state.toolsOpen) toggleToolsDrawer(false);
      pointers.clear();
      lastGesture = null;
      showToast('그림 위치가 잠겼습니다');
    } else {
      lockLabel.textContent = '잠금';
      showToast('잠금이 해제되었습니다');
    }
  }

  function cancelUnlockHold(showHint = false) {
    if (!holdingUnlock) return;
    holdingUnlock = false;
    cancelAnimationFrame(holdRaf);
    lockProgress.style.width = '0%';
    if (showHint && state.locked) {
      showToast('실수 방지를 위해 잠금 버튼을 길게 눌러주세요', 1800);
    }
  }

  function updateUnlockHold() {
    if (!holdingUnlock || !state.locked) return;
    const elapsed = performance.now() - holdStartTime;
    const progress = clamp(elapsed / UNLOCK_HOLD_MS, 0, 1);
    lockProgress.style.width = `${(progress * 100).toFixed(1)}%`;

    if (progress >= 1) {
      holdingUnlock = false;
      navigator.vibrate?.(25);
      setLocked(false);
      return;
    }
    holdRaf = requestAnimationFrame(updateUnlockHold);
  }

  lockToggleBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!state.locked) {
      setLocked(true);
      return;
    }
    holdingUnlock = true;
    holdStartTime = performance.now();
    try {
      lockToggleBtn.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure
    }
    holdRaf = requestAnimationFrame(updateUnlockHold);
  });

  lockToggleBtn.addEventListener('pointerup', () => cancelUnlockHold(true));
  lockToggleBtn.addEventListener('pointercancel', () => cancelUnlockHold(false));

  dockLockBtn.addEventListener('click', () => {
    setLocked(true);
  });

  // Pointer Gesture Engine (1-finger pan, 2-finger pinch zoom & rotate)
  const pointers = new Map();
  let lastGesture = null;

  function getTwoPointerMetrics() {
    const pts = Array.from(pointers.values());
    const [p1, p2] = pts;
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180 / Math.PI);
    return { midX, midY, dist, angle };
  }

  stage.addEventListener('pointerdown', (e) => {
    if (state.locked || !state.hasImage) return;
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      lastGesture = getTwoPointerMetrics();
    } else {
      lastGesture = null;
    }
  });

  stage.addEventListener('pointermove', (e) => {
    if (state.locked || !state.hasImage || !pointers.has(e.pointerId)) return;

    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      state.x += e.clientX - prev.x;
      state.y += e.clientY - prev.y;
      applyTransform();
    } else if (pointers.size === 2) {
      const curr = getTwoPointerMetrics();
      if (lastGesture) {
        const rect = stage.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;

        const factor = lastGesture.dist > 6 ? curr.dist / lastGesture.dist : 1;
        const newScale = clamp(state.scale * factor, 0.15, 8);
        const effFactor = newScale / state.scale;

        const dAngle = normalizeAngleDelta(curr.angle - lastGesture.angle);
        const rad = (dAngle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        const vx = state.x - (lastGesture.midX - cx);
        const vy = state.y - (lastGesture.midY - cy);
        const rx = vx * cos - vy * sin;
        const ry = vx * sin + vy * cos;

        state.x = curr.midX - cx + effFactor * rx;
        state.y = curr.midY - cy + effFactor * ry;
        state.scale = newScale;
        state.rotation += dAngle;

        applyTransform();
      }
      lastGesture = curr;
    }
  });

  function handlePointerEnd(e) {
    pointers.delete(e.pointerId);
    if (pointers.size === 2) {
      lastGesture = getTwoPointerMetrics();
    } else {
      lastGesture = null;
    }
  }

  stage.addEventListener('pointerup', handlePointerEnd);
  stage.addEventListener('pointercancel', handlePointerEnd);

  // Desktop mouse wheel zoom support
  stage.addEventListener(
    'wheel',
    (e) => {
      if (state.locked || !state.hasImage) return;
      e.preventDefault();

      const rect = stage.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const px = e.clientX - cx;
      const py = e.clientY - cy;

      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      const newScale = clamp(state.scale * factor, 0.15, 8);
      const effFactor = newScale / state.scale;

      state.x = px + effFactor * (state.x - px);
      state.y = py + effFactor * (state.y - py);
      state.scale = newScale;
      applyTransform();
    },
    { passive: false }
  );

  // UI Event Bindings
  function openFilePicker() {
    fileInput.value = '';
    fileInput.click();
  }

  emptyPickBtn.addEventListener('click', openFilePicker);
  pickImageBtn.addEventListener('click', openFilePicker);

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setImageSource(url, { isObjectUrl: true });
    showToast('손가락으로 이동·확대 후 잠금을 눌러보세요');
  });

  sampleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sample;
      if (SAMPLES[key]) {
        setImageSource(SAMPLES[key]);
        showToast('샘플 도안을 불러왔습니다');
      }
    });
  });

  opacitySlider.addEventListener('input', (e) => {
    applyOpacity(e.target.value);
  });

  function toggleToolsDrawer(forceState) {
    state.toolsOpen = typeof forceState === 'boolean' ? forceState : !state.toolsOpen;
    toolsDrawer.classList.toggle('hidden', !state.toolsOpen);
    toolsToggleBtn.classList.toggle('active', state.toolsOpen);
    toolsToggleBtn.setAttribute('aria-expanded', String(state.toolsOpen));
  }

  toolsToggleBtn.addEventListener('click', () => toggleToolsDrawer());

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.hasImage) {
        showToast('먼저 사진을 불러와주세요');
        return;
      }
      setFilter(btn.dataset.filter);
    });
  });

  rotate90Btn.addEventListener('click', () => {
    if (!state.hasImage) return;
    state.rotation = (state.rotation + 90) % 360;
    applyTransform();
  });

  flipHBtn.addEventListener('click', () => {
    if (!state.hasImage) return;
    state.flipX = !state.flipX;
    flipHBtn.classList.toggle('active', state.flipX);
    applyTransform();
  });

  gridBtn.addEventListener('click', () => {
    state.grid = !state.grid;
    gridOverlay.classList.toggle('hidden', !state.grid);
    gridBtn.classList.toggle('active', state.grid);
  });

  resetTransformBtn.addEventListener('click', () => {
    if (!state.hasImage) return;
    resetTransform();
    showToast('위치와 크기를 초기화했습니다');
  });

  switchCameraBtn.addEventListener('click', () => {
    state.facingMode = state.facingMode === 'environment' ? 'user' : 'environment';
    if (state.lightboard) {
      setLightboardMode(false);
    } else {
      startCamera();
    }
    showToast(state.facingMode === 'environment' ? '후면 카메라' : '전면 카메라');
  });

  torchBtn.addEventListener('click', toggleTorch);
  bgModeBtn.addEventListener('click', () => setLightboardMode(!state.lightboard));
  retryCameraBtn.addEventListener('click', () => startCamera());
  lightboardToggleBtn.addEventListener('click', () => setLightboardMode(true));

  // Initialize
  applyOpacity(55);
  startCamera();
  requestWakeLock();
})();
