/**
 * Cached Offscreen Studio Backdrop & Responsive Default Layer Visibility
 */

let cachedBackdrop = null;
let cachedKey = '';

export function getDefaultLayerVisibility(width = 1280, height = 800) {
  const isCompact = width <= 640 || height <= 500;
  return {
    showVelocityVec: true,
    showForceVec: true,
    showSecondaryLabels: !isCompact,
    showMechBar: width >= 1100 && height > 540
  };
}

export function drawStaticBackdrop(ctx, width, height, isDark = true) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const key = `${w}x${h}:${isDark ? 'd' : 'l'}`;

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    if (!cachedBackdrop || cachedKey !== key) {
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const octx = off.getContext('2d');
      paintBackdrop(octx, w, h, isDark);
      cachedBackdrop = off;
      cachedKey = key;
    }
    ctx.drawImage(cachedBackdrop, 0, 0, w, h);
    return;
  }

  paintBackdrop(ctx, w, h, isDark);
}

function paintBackdrop(ctx, w, h, isDark) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (isDark) {
    bg.addColorStop(0, '#070d1f');
    bg.addColorStop(0.58, '#0c1630');
    bg.addColorStop(1, '#080f22');
  } else {
    bg.addColorStop(0, '#eef2f9');
    bg.addColorStop(0.6, '#e2e8f2');
    bg.addColorStop(1, '#d8e0ec');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.36, 10, w * 0.5, h * 0.36, Math.max(w, h) * 0.65);
  if (isDark) {
    glow.addColorStop(0, 'rgba(99, 102, 241, 0.14)');
    glow.addColorStop(0.55, 'rgba(14, 165, 233, 0.06)');
    glow.addColorStop(1, 'rgba(6, 11, 25, 0)');
  } else {
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    glow.addColorStop(0.6, 'rgba(99, 102, 241, 0.05)');
    glow.addColorStop(1, 'rgba(203, 213, 225, 0)');
  }
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}
