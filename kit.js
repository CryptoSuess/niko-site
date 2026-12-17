(function initKit() {
  const SIZE = 1024;
  const MASCOT_SRC = '/assets/coin.png';
  const LOGO_SRC = '/assets/logo.png';
  const FRAME_LABELS = {
    halo: 'Base Blue Halo',
    diamonds: 'Diamond Paws Ring',
    gold: 'Alpha Gold Crest',
    neon: 'Neon Guardian Frame',
    minimal: 'Minimal Wolf Corner Badge',
  };
  const BADGES = {
    none: '',
    niko: '$NIKO',
    paws: 'DIAMOND PAWS',
    pack: 'WOLF PACK',
    guardian: 'GUARDIAN OF BASE',
  };

  const pfpCanvas = document.getElementById('pfp-canvas');
  const stage = document.getElementById('pfp-stage');
  const statusEl = document.getElementById('pfp-status');
  const photoInput = document.getElementById('photo');
  const zoomInput = document.getElementById('zoom');
  const panXInput = document.getElementById('pan-x');
  const panYInput = document.getElementById('pan-y');
  const downloadBtn = document.getElementById('pfp-download');
  const memeCanvas = document.getElementById('meme-canvas');
  const memeTop = document.getElementById('meme-top');
  const memeBottom = document.getElementById('meme-bottom');

  if (!pfpCanvas || !memeCanvas) return;

  const state = {
    image: null,
    coin: null,
    logo: null,
    frame: 'halo',
    badge: 'niko',
    shape: 'square',
    zoom: 1,
    panX: 0,
    panY: 0,
  };
  let photoUrl = '';
  let drag = null;

  function setStatus(message) {
    if (statusEl) statusEl.textContent = message;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(src));
      image.src = src;
    });
  }

  function isLightBackground(r, g, b) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return min >= 206 && max - min <= 36;
  }

  function knockOutLightBackground(source) {
    const width = source.naturalWidth || source.width;
    const height = source.naturalHeight || source.height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0);
    const image = ctx.getImageData(0, 0, width, height);
    const data = image.data;
    const seen = new Uint8Array(width * height);
    const stack = [];

    function push(x, y) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const index = y * width + x;
      if (seen[index]) return;
      const offset = index * 4;
      if (!isLightBackground(data[offset], data[offset + 1], data[offset + 2])) return;
      seen[index] = 1;
      stack.push(index);
    }

    for (let x = 0; x < width; x += 1) {
      push(x, 0);
      push(x, height - 1);
    }
    for (let y = 0; y < height; y += 1) {
      push(0, y);
      push(width - 1, y);
    }

    while (stack.length) {
      const index = stack.pop();
      data[index * 4 + 3] = 0;
      const x = index % width;
      const y = (index - x) / width;
      push(x + 1, y);
      push(x - 1, y);
      push(x, y + 1);
      push(x, y - 1);
    }

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        const offset = index * 4;
        if (data[offset + 3] === 0) continue;
        if (Math.min(data[offset], data[offset + 1], data[offset + 2]) < 230) continue;
        const touchesHole = x === 0 || y === 0 || x === width - 1 || y === height - 1
          || data[(index - 1) * 4 + 3] === 0
          || data[(index + 1) * 4 + 3] === 0
          || data[(index - width) * 4 + 3] === 0
          || data[(index + width) * 4 + 3] === 0;
        if (touchesHole) data[offset + 3] = 0;
      }
    }

    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  function traceRoundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function coverPlacement(image) {
    const iw = image.naturalWidth || image.width;
    const ih = image.naturalHeight || image.height;
    const cover = Math.max(SIZE / iw, SIZE / ih);
    const scale = cover * state.zoom;
    const dw = iw * scale;
    const dh = ih * scale;
    const extraX = Math.max(0, dw - SIZE);
    const extraY = Math.max(0, dh - SIZE);
    return {
      iw,
      ih,
      dw,
      dh,
      extraX,
      extraY,
      dx: (SIZE - dw) / 2 + state.panX * (extraX / 2),
      dy: (SIZE - dh) / 2 + state.panY * (extraY / 2),
    };
  }

  function drawPhoto(ctx, image) {
    const place = coverPlacement(image);
    ctx.save();
    ctx.beginPath();
    if (state.shape === 'circle') {
      ctx.arc(SIZE / 2, SIZE / 2, 456, 0, Math.PI * 2);
    } else {
      ctx.rect(0, 0, SIZE, SIZE);
    }
    ctx.clip();
    ctx.drawImage(image, place.dx, place.dy, place.dw, place.dh);
    ctx.restore();
    return place;
  }

  function strokeRing(ctx, radius, width, style) {
    ctx.beginPath();
    ctx.arc(SIZE / 2, SIZE / 2, radius, 0, Math.PI * 2);
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.stroke();
  }

  function drawHalo(ctx, shape) {
    const gradient = ctx.createLinearGradient(80, 80, 940, 940);
    gradient.addColorStop(0, '#67e8f9');
    gradient.addColorStop(0.55, '#2563eb');
    gradient.addColorStop(1, '#a78bfa');
    ctx.save();
    ctx.shadowColor = 'rgba(37, 99, 235, 0.9)';
    ctx.shadowBlur = 36;
    if (shape === 'circle') {
      strokeRing(ctx, 478, 42, gradient);
      ctx.shadowBlur = 0;
      strokeRing(ctx, 448, 8, 'rgba(232, 238, 252, 0.9)');
    } else {
      traceRoundRect(ctx, 22, 22, SIZE - 44, SIZE - 44, 72);
      ctx.lineWidth = 28;
      ctx.strokeStyle = gradient;
      ctx.stroke();
      ctx.shadowBlur = 0;
      traceRoundRect(ctx, 48, 48, SIZE - 96, SIZE - 96, 58);
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(232, 238, 252, 0.85)';
      ctx.stroke();
    }
    ctx.restore();
  }

  function fillDiamond(ctx, x, y, radius) {
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x + radius * 0.72, y);
    ctx.lineTo(x, y + radius);
    ctx.lineTo(x - radius * 0.72, y);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(x, y - radius, x, y + radius);
    gradient.addColorStop(0, '#f7fbff');
    gradient.addColorStop(0.45, '#67e8f9');
    gradient.addColorStop(1, '#2563eb');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#e8eefc';
    ctx.stroke();
  }

  function drawDiamonds(ctx, shape) {
    ctx.save();
    ctx.shadowColor = 'rgba(103, 232, 249, 0.7)';
    ctx.shadowBlur = 18;
    if (shape === 'circle') {
      strokeRing(ctx, 482, 18, '#e8eefc');
      strokeRing(ctx, 458, 8, '#67e8f9');
      const gems = [
        [512, 54],
        [970, 512],
        [512, 970],
        [54, 512],
      ];
      gems.forEach(([x, y]) => fillDiamond(ctx, x, y, 28));
    } else {
      traceRoundRect(ctx, 28, 28, SIZE - 56, SIZE - 56, 48);
      ctx.lineWidth = 16;
      ctx.strokeStyle = '#e8eefc';
      ctx.stroke();
      traceRoundRect(ctx, 52, 52, SIZE - 104, SIZE - 104, 36);
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#67e8f9';
      ctx.stroke();
      [[512, 36], [988, 512], [512, 988], [36, 512]].forEach(([x, y]) => fillDiamond(ctx, x, y, 26));
    }
    ctx.restore();
  }

  function drawCrest(ctx, x, y) {
    ctx.beginPath();
    ctx.moveTo(x - 62, y + 26);
    ctx.lineTo(x - 62, y - 4);
    ctx.lineTo(x - 34, y + 14);
    ctx.lineTo(x, y - 36);
    ctx.lineTo(x + 34, y + 14);
    ctx.lineTo(x + 62, y - 4);
    ctx.lineTo(x + 62, y + 26);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(x, y - 36, x, y + 26);
    gradient.addColorStop(0, '#ffe08a');
    gradient.addColorStop(0.5, '#e2b340');
    gradient.addColorStop(1, '#9a6b12');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fff6d8';
    ctx.stroke();
  }

  function drawGold(ctx, shape) {
    const gradient = ctx.createLinearGradient(160, 80, 860, 960);
    gradient.addColorStop(0, '#fff1c2');
    gradient.addColorStop(0.4, '#e2b340');
    gradient.addColorStop(1, '#8a5a10');
    ctx.save();
    ctx.shadowColor = 'rgba(226, 179, 64, 0.55)';
    ctx.shadowBlur = 22;
    if (shape === 'circle') {
      strokeRing(ctx, 476, 34, gradient);
      ctx.shadowBlur = 0;
      strokeRing(ctx, 446, 6, '#fff6d8');
      drawCrest(ctx, 512, 78);
    } else {
      traceRoundRect(ctx, 26, 26, SIZE - 52, SIZE - 52, 36);
      ctx.lineWidth = 26;
      ctx.strokeStyle = gradient;
      ctx.stroke();
      ctx.shadowBlur = 0;
      drawCrest(ctx, 512, 70);
    }
    ctx.restore();
  }

  function drawBracket(ctx, x, y, dx, dy, length) {
    ctx.beginPath();
    ctx.moveTo(x, y + dy * length);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * length, y);
    ctx.stroke();
  }

  function drawNeon(ctx, shape) {
    ctx.save();
    ctx.strokeStyle = '#67e8f9';
    ctx.shadowColor = 'rgba(103, 232, 249, 0.95)';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 14;
    ctx.lineCap = 'square';
    if (shape === 'circle') {
      const radius = 470;
      for (let i = 0; i < 4; i += 1) {
        const start = i * (Math.PI / 2) + 0.18;
        ctx.beginPath();
        ctx.arc(SIZE / 2, SIZE / 2, radius, start, start + Math.PI / 2 - 0.36);
        ctx.stroke();
      }
    } else {
      const inset = 36;
      const length = 150;
      drawBracket(ctx, inset, inset, 1, 1, length);
      drawBracket(ctx, SIZE - inset, inset, -1, 1, length);
      drawBracket(ctx, inset, SIZE - inset, 1, -1, length);
      drawBracket(ctx, SIZE - inset, SIZE - inset, -1, -1, length);
      ctx.shadowBlur = 0;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#2563eb';
      traceRoundRect(ctx, 58, 58, SIZE - 116, SIZE - 116, 28);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMarks(ctx, x, y, scale) {
    ctx.save();
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 10 * scale;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(103, 232, 249, 0.8)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(x, y + 46 * scale);
    ctx.lineTo(x + 10 * scale, y);
    ctx.moveTo(x + 28 * scale, y + 50 * scale);
    ctx.lineTo(x + 28 * scale, y - 8 * scale);
    ctx.moveTo(x + 56 * scale, y + 46 * scale);
    ctx.lineTo(x + 46 * scale, y);
    ctx.stroke();
    ctx.restore();
  }

  function drawMinimal(ctx, shape) {
    ctx.save();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.95)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'square';
    const inset = shape === 'circle' ? 64 : 28;
    const length = 72;
    drawBracket(ctx, inset, inset, 1, 1, length);
    drawBracket(ctx, SIZE - inset, inset, -1, 1, length);
    drawBracket(ctx, inset, SIZE - inset, 1, -1, length);
    drawBracket(ctx, SIZE - inset, SIZE - inset, -1, -1, length);
    ctx.restore();
    drawMarks(ctx, shape === 'circle' ? 210 : 58, shape === 'circle' ? 128 : 64, shape === 'circle' ? 1.8 : 1.85);
  }

  const FRAME_DRAW = {
    halo: drawHalo,
    diamonds: drawDiamonds,
    gold: drawGold,
    neon: drawNeon,
    minimal: drawMinimal,
  };

  function drawFrame(ctx) {
    const draw = FRAME_DRAW[state.frame] || FRAME_DRAW.halo;
    draw(ctx, state.shape);
  }

  function drawBadge(ctx, label) {
    ctx.save();
    ctx.font = '700 46px Inter, system-ui, sans-serif';
    const padX = 28;
    const width = Math.min(ctx.measureText(label).width + padX * 2, 760);
    const height = 78;
    let x = SIZE - 52 - width;
    let y = SIZE - 52 - height;
    if (state.shape === 'circle') {
      const limit = 430;
      for (let step = 0; step < 40; step += 1) {
        const corners = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]];
        const inside = corners.every(([cx, cy]) => {
          const dx = cx - SIZE / 2;
          const dy = cy - SIZE / 2;
          return dx * dx + dy * dy <= limit * limit;
        });
        if (inside) break;
        x -= 14;
        y -= 10;
      }
    }
    traceRoundRect(ctx, x, y, width, height, height / 2);
    ctx.fillStyle = 'rgba(11, 16, 32, 0.9)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#67e8f9';
    ctx.stroke();
    ctx.fillStyle = '#e8eefc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + width / 2, y + height / 2 + 1);
    ctx.restore();
  }

  function describePreview() {
    const badge = BADGES[state.badge] || 'no badge';
    pfpCanvas.setAttribute(
      'aria-label',
      `Wolf Pack PFP preview, ${FRAME_LABELS[state.frame] || 'frame'}, ${state.shape}, ${badge}. Arrow keys reposition the photo when zoomed.`
    );
  }

  function drawPfp() {
    const ctx = pfpCanvas.getContext('2d');
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (state.shape === 'square') {
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, SIZE, SIZE);
    }
    if (state.image) drawPhoto(ctx, state.image);
    drawFrame(ctx);
    const label = BADGES[state.badge];
    if (label) drawBadge(ctx, label);
    describePreview();
  }

  function syncOutputs() {
    const zoomOut = document.getElementById('zoom-out');
    const panXOut = document.getElementById('pan-x-out');
    const panYOut = document.getElementById('pan-y-out');
    if (zoomOut) zoomOut.textContent = `${state.zoom.toFixed(2)}×`;
    if (panXOut) panXOut.textContent = String(Math.round(state.panX * 100));
    if (panYOut) panYOut.textContent = String(Math.round(state.panY * 100));
    if (zoomInput) zoomInput.value = String(state.zoom);
    if (panXInput) panXInput.value = String(Math.round(state.panX * 100));
    if (panYInput) panYInput.value = String(Math.round(state.panY * 100));
  }

  function resetCrop() {
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    syncOutputs();
    drawPfp();
  }

  function useImage(image, message) {
    state.image = image;
    resetCrop();
    if (downloadBtn) downloadBtn.disabled = false;
    setStatus(message);
  }

  function useMascot() {
    if (!state.coin) {
      setStatus('The Niko mascot is still loading.');
      return;
    }
    if (photoUrl) {
      URL.revokeObjectURL(photoUrl);
      photoUrl = '';
    }
    if (photoInput) photoInput.value = '';
    useImage(state.coin, 'Niko mascot loaded. Drag the preview to reposition, then download.');
  }

  function useFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      setStatus('Choose an image file.');
      return;
    }
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => useImage(image, 'Photo loaded. Nothing was uploaded. Drag to crop, then download.');
    image.onerror = () => setStatus('That file could not be read as an image.');
    image.src = photoUrl;
  }

  function downloadCanvas(canvas, filename) {
    canvas.toBlob((blob) => {
      if (!blob) {
        setStatus('The PNG could not be created.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    }, 'image/png');
  }

  function onPointerDown(event) {
    if (!state.image) return;
    drag = { x: event.clientX, y: event.clientY };
    pfpCanvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event) {
    if (!drag || !state.image) return;
    const rect = pfpCanvas.getBoundingClientRect();
    const scale = SIZE / rect.width;
    const dx = (event.clientX - drag.x) * scale;
    const dy = (event.clientY - drag.y) * scale;
    drag.x = event.clientX;
    drag.y = event.clientY;
    const place = coverPlacement(state.image);
    if (place.extraX > 1) state.panX = clamp(state.panX + (dx * 2) / place.extraX, -1, 1);
    if (place.extraY > 1) state.panY = clamp(state.panY + (dy * 2) / place.extraY, -1, 1);
    syncOutputs();
    drawPfp();
  }

  function onPointerUp() {
    drag = null;
  }

  function nudge(dx, dy) {
    state.panX = clamp(state.panX + dx, -1, 1);
    state.panY = clamp(state.panY + dy, -1, 1);
    syncOutputs();
    drawPfp();
  }

  function paintStars(ctx, width, height, count, seed) {
    let value = seed || 1;
    const next = () => {
      value = (value * 16807) % 2147483647;
      return (value - 1) / 2147483646;
    };
    for (let i = 0; i < count; i += 1) {
      ctx.beginPath();
      ctx.arc(next() * width, next() * height, next() * 1.5 + 0.4, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(207, 227, 255, ${0.25 + next() * 0.6})`;
      ctx.fill();
    }
  }

  function paintLine(ctx, text, x, y, font, color, align) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function drawCoinDisc(ctx, cx, cy, radius) {
    if (!state.coin) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    const iw = state.coin.naturalWidth || state.coin.width;
    const ih = state.coin.naturalHeight || state.coin.height;
    const scale = Math.max((radius * 2) / iw, (radius * 2) / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(state.coin, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 8, 0, Math.PI * 2);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#67e8f9';
    ctx.stroke();
  }

  function drawLogo(ctx, x, y, height) {
    if (!state.logo) return;
    const sourceW = state.logo.width;
    const sourceH = state.logo.height;
    const width = height * (sourceW / sourceH);
    ctx.drawImage(state.logo, x, y, width, height);
  }

  function bannerBase(ctx, width, height, seed) {
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#0b1020');
    bg.addColorStop(1, '#10244d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width * 0.8, height * 0.45, 30, width * 0.8, height * 0.5, 460);
    glow.addColorStop(0, 'rgba(37, 99, 235, 0.55)');
    glow.addColorStop(1, 'rgba(37, 99, 235, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    paintStars(ctx, width, height, 80, seed);
  }

  function drawWolfBanner(ctx) {
    const width = 1500;
    const height = 500;
    bannerBase(ctx, width, height, 11);
    drawCoinDisc(ctx, 1220, 250, 168);
    paintLine(ctx, 'LOYALTY IS OUR VALUE', 78, 150, '700 22px Inter, system-ui, sans-serif', '#67e8f9', 'left');
    paintLine(ctx, 'NIKO', 78, 236, '800 118px Inter, system-ui, sans-serif', '#e8eefc', 'left');
    paintLine(ctx, 'The Wolf of Base', 80, 320, '600 40px Inter, system-ui, sans-serif', '#cfe3ff', 'left');
    paintLine(ctx, 'thewolfofbase.xyz', 80, 420, '600 20px Inter, system-ui, sans-serif', '#9ab3ff', 'left');
  }

  function drawPawsBanner(ctx) {
    const width = 1500;
    const height = 500;
    bannerBase(ctx, width, height, 29);
    drawLogo(ctx, 1088, 16, 468);
    paintLine(ctx, 'THE ORIGIN', 78, 150, '700 22px Inter, system-ui, sans-serif', '#67e8f9', 'left');
    paintLine(ctx, 'DIAMOND PAWS', 78, 230, '800 68px Inter, system-ui, sans-serif', '#e8eefc', 'left');
    paintLine(ctx, 'Guardian of DeFi', 80, 300, '600 36px Inter, system-ui, sans-serif', '#cfe3ff', 'left');
    paintLine(ctx, 'thewolfofbase.xyz', 80, 420, '600 20px Inter, system-ui, sans-serif', '#9ab3ff', 'left');
  }

  function drawPackBanner(ctx) {
    const width = 1500;
    const height = 500;
    bannerBase(ctx, width, height, 47);
    drawLogo(ctx, 1120, 28, 444);
    drawMarks(ctx, 80, 130, 1.2);
    paintLine(ctx, 'WOLF PACK', 176, 210, '800 84px Inter, system-ui, sans-serif', '#e8eefc', 'left');
    paintLine(ctx, 'Born on Base', 178, 286, '600 36px Inter, system-ui, sans-serif', '#cfe3ff', 'left');
    paintLine(ctx, 'thewolfofbase.xyz', 178, 420, '600 20px Inter, system-ui, sans-serif', '#9ab3ff', 'left');
  }

  const BANNERS = {
    wolf: drawWolfBanner,
    paws: drawPawsBanner,
    pack: drawPackBanner,
  };

  function drawBanners() {
    document.querySelectorAll('canvas[data-banner]').forEach((canvas) => {
      const draw = BANNERS[canvas.dataset.banner];
      if (!draw) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      draw(ctx);
    });
  }

  function fitSize(ctx, text, maxWidth, start) {
    let size = start;
    while (size > 28) {
      ctx.font = `800 ${size}px Inter, system-ui, sans-serif`;
      if (ctx.measureText(text).width <= maxWidth) return size;
      size -= 2;
    }
    return size;
  }

  function paintMemeLine(ctx, text, y) {
    const line = text.trim().toUpperCase();
    if (!line) return;
    const size = fitSize(ctx, line, 960, 78);
    ctx.font = `800 ${size}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = Math.max(10, size / 6);
    ctx.strokeStyle = '#041018';
    ctx.strokeText(line, 540, y);
    ctx.fillStyle = '#f7fbff';
    ctx.fillText(line, 540, y);
  }

  function drawMeme() {
    const ctx = memeCanvas.getContext('2d');
    const width = memeCanvas.width;
    const height = memeCanvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#0b1020');
    bg.addColorStop(1, '#10244d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(540, 560, 40, 540, 560, 420);
    glow.addColorStop(0, 'rgba(37, 99, 235, 0.45)');
    glow.addColorStop(1, 'rgba(37, 99, 235, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    paintStars(ctx, width, height, 60, 13);
    if (state.logo) {
      const logoH = 690;
      const logoW = logoH * (state.logo.width / state.logo.height);
      ctx.drawImage(state.logo, (width - logoW) / 2, 180, logoW, logoH);
    }
    paintMemeLine(ctx, memeTop ? memeTop.value : '', 96);
    paintMemeLine(ctx, memeBottom ? memeBottom.value : '', 990);
    const top = (memeTop && memeTop.value.trim()) || 'Meme';
    memeCanvas.setAttribute('aria-label', `Meme preview. Top: ${top}.`);
  }

  function drawAll() {
    drawPfp();
    drawBanners();
    drawMeme();
  }

  function selected(name) {
    const input = document.querySelector(`input[name="${name}"]:checked`);
    return input ? input.value : '';
  }

  document.querySelectorAll('input[name="frame"]').forEach((input) => {
    input.addEventListener('change', () => {
      state.frame = selected('frame') || 'halo';
      drawPfp();
    });
  });
  document.querySelectorAll('input[name="badge"]').forEach((input) => {
    input.addEventListener('change', () => {
      state.badge = selected('badge') || 'none';
      drawPfp();
    });
  });

  document.querySelectorAll('[data-shape]').forEach((button) => {
    button.addEventListener('click', () => {
      state.shape = button.dataset.shape === 'circle' ? 'circle' : 'square';
      document.querySelectorAll('[data-shape]').forEach((item) => {
        item.setAttribute('aria-pressed', String(item === button));
      });
      drawPfp();
    });
  });

  if (zoomInput) {
    zoomInput.addEventListener('input', () => {
      state.zoom = Number(zoomInput.value) || 1;
      syncOutputs();
      drawPfp();
    });
  }
  if (panXInput) {
    panXInput.addEventListener('input', () => {
      state.panX = clamp(Number(panXInput.value) / 100, -1, 1);
      syncOutputs();
      drawPfp();
    });
  }
  if (panYInput) {
    panYInput.addEventListener('input', () => {
      state.panY = clamp(Number(panYInput.value) / 100, -1, 1);
      syncOutputs();
      drawPfp();
    });
  }

  document.getElementById('use-mascot')?.addEventListener('click', useMascot);
  document.getElementById('pfp-reset')?.addEventListener('click', resetCrop);
  downloadBtn?.addEventListener('click', () => {
    drawPfp();
    downloadCanvas(pfpCanvas, 'niko-wolf-pack-pfp.png');
  });
  photoInput?.addEventListener('change', () => {
    const file = photoInput.files && photoInput.files[0];
    if (file) useFile(file);
  });

  if (stage) {
    ['dragenter', 'dragover'].forEach((type) => {
      stage.addEventListener(type, (event) => {
        event.preventDefault();
        stage.classList.add('is-dragover');
      });
    });
    stage.addEventListener('dragleave', () => stage.classList.remove('is-dragover'));
    stage.addEventListener('drop', (event) => {
      event.preventDefault();
      stage.classList.remove('is-dragover');
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) useFile(file);
    });
  }

  pfpCanvas.addEventListener('pointerdown', onPointerDown);
  pfpCanvas.addEventListener('pointermove', onPointerMove);
  pfpCanvas.addEventListener('pointerup', onPointerUp);
  pfpCanvas.addEventListener('pointercancel', onPointerUp);
  pfpCanvas.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 0.12 : 0.05;
    if (event.key === 'ArrowLeft') nudge(-step, 0);
    else if (event.key === 'ArrowRight') nudge(step, 0);
    else if (event.key === 'ArrowUp') nudge(0, -step);
    else if (event.key === 'ArrowDown') nudge(0, step);
    else if (event.key === '+' || event.key === '=') {
      state.zoom = clamp(state.zoom + 0.08, 1, 3);
      syncOutputs();
      drawPfp();
    } else if (event.key === '-' || event.key === '_') {
      state.zoom = clamp(state.zoom - 0.08, 1, 3);
      syncOutputs();
      drawPfp();
    } else {
      return;
    }
    event.preventDefault();
  });

  document.querySelectorAll('.banner-download').forEach((button) => {
    button.addEventListener('click', () => {
      const canvas = document.getElementById(button.dataset.canvas);
      if (!canvas) return;
      drawBanners();
      downloadCanvas(canvas, button.dataset.filename || 'niko-banner.png');
    });
  });

  document.querySelectorAll('.meme-template').forEach((button) => {
    button.addEventListener('click', () => {
      if (memeTop) memeTop.value = button.dataset.top || '';
      if (memeBottom) memeBottom.value = button.dataset.bottom || '';
      document.querySelectorAll('.meme-template').forEach((item) => item.classList.toggle('is-active', item === button));
      drawMeme();
    });
  });
  document.querySelector('.meme-template')?.classList.add('is-active');
  memeTop?.addEventListener('input', drawMeme);
  memeBottom?.addEventListener('input', drawMeme);
  document.getElementById('meme-download')?.addEventListener('click', () => {
    drawMeme();
    downloadCanvas(memeCanvas, 'niko-meme.png');
  });

  const form = document.getElementById('pfp-form');
  form?.addEventListener('submit', (event) => event.preventDefault());
  document.getElementById('meme-form')?.addEventListener('submit', (event) => event.preventDefault());

  drawAll();
  const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([loadImage(MASCOT_SRC), loadImage(LOGO_SRC), ready])
    .then(([coin, logo]) => {
      state.coin = coin;
      state.logo = knockOutLightBackground(logo);
      if (!photoUrl) state.image = coin;
      if (downloadBtn) downloadBtn.disabled = !state.image;
      drawAll();
      if (!photoUrl) setStatus('Niko mascot loaded. Drag the preview to reposition, then download.');
    })
    .catch(() => {
      setStatus('The mascot art could not be loaded. You can still upload a photo.');
    });
})();
