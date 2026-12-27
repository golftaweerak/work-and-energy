/**
 * 100% Offline-First Textbook Math Engine & Canvas Math Typography Adapter (v2)
 * for Work & Energy 3D Lab.
 * ZERO external CDNs. Re-exports shared helpers from ../../share/math-core.js?v=10.
 *
 * v2 Upgrades:
 *   - True lining numerals ("Times New Roman", "Cambria Math", serif) so subscripts
 *     like h_0, E_0, x_0 render as crisp '0' instead of Georgia lowercase 'o'.
 *   - Greek variable commands (\theta, \alpha, \mu, \eta, \rho, \phi) render italic <var>.
 *   - Trig operators (\sin, \cos, \tan) render upright Roman with operator margin.
 *   - Canvas SI Unit Guard: keeps units (N, J, W, m, s, kg, m/s, N/m, kN, kW, hp) upright!
 *   - Optional noHalo: true / haloWidth: 0 for razor-sharp white-sheet PNG export.
 */

import {
  escapeHtml,
  parseMathSegments
} from '../../share/math-core.js?v=10';

export {
  escapeHtml,
  parseMathSegments,
  isKaTeXReady,
  plainFallbackFromTex,
  texToHtml,
  renderMixedHtml,
  renderStaticMath,
  getMathTokenFont,
  measureMathTokens,
  drawMathTokens
} from '../../share/math-core.js?v=10';

function readBraced(str, startIdx) {
  if (str[startIdx] !== '{') return null;
  let depth = 0;
  for (let i = startIdx; i < str.length; i += 1) {
    if (str[i] === '{') depth += 1;
    else if (str[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return { content: str.slice(startIdx + 1, i), end: i + 1 };
      }
    }
  }
  return null;
}

const GREEK_VAR_CMDS = {
  theta: 'θ',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  lambda: 'λ',
  sigma: 'σ',
  mu: 'μ',
  eta: 'η',
  rho: 'ρ',
  phi: 'φ'
};

const TRIG_OPS = new Set(['sin', 'cos', 'tan']);

const SYM_MAP = {
  Delta: 'Δ',
  Sigma: 'Σ',
  Omega: 'Ω',
  pi: 'π',
  circ: '°',
  cdot: '·',
  times: '×',
  pm: '±',
  ge: '≥',
  le: '≤',
  approx: '≈',
  implies: '⇒',
  to: '→',
  sum: '∑',
  int: '∫',
  max: 'max',
  min: 'min',
  quad: ' ',
  qquad: '  '
};

function parseTexNodes(src) {
  let out = '';
  let i = 0;
  const s = String(src == null ? '' : src);

  while (i < s.length) {
    const ch = s[i];

    if (s.startsWith('\\left', i)) { i += 5; continue; }
    if (s.startsWith('\\right', i)) { i += 6; continue; }

    if (s.startsWith('\\int', i)) {
      i += 4;
      let lower = '';
      let upper = '';
      while (i < s.length && (s[i] === '_' || s[i] === '^')) {
        const isSub = s[i] === '_';
        i += 1;
        let val = '';
        if (s[i] === '{') {
          const b = readBraced(s, i);
          if (b) { val = parseTexNodes(b.content); i = b.end; }
        } else if (i < s.length) {
          val = escapeHtml(s[i]);
          i += 1;
        }
        if (isSub) lower = val; else upper = val;
      }
      if (lower || upper) {
        out += `<span class="we-int"><span class="we-int-sym">∫</span><span class="we-limits"><span class="we-lim-hi">${upper}</span><span class="we-lim-lo">${lower}</span></span></span>`;
      } else {
        out += '<span class="we-int-sym">∫</span>';
      }
      continue;
    }

    if (s.startsWith('\\frac', i)) {
      i += 5;
      while (s[i] === ' ') i += 1;
      const num = readBraced(s, i);
      if (num) {
        i = num.end;
        while (s[i] === ' ') i += 1;
        const den = readBraced(s, i);
        if (den) {
          i = den.end;
          out += `<span class="we-frac"><span class="we-num">${parseTexNodes(num.content)}</span><span class="we-den">${parseTexNodes(den.content)}</span></span>`;
          continue;
        }
      }
    }

    if (s.startsWith('\\sqrt', i)) {
      i += 5;
      while (s[i] === ' ') i += 1;
      const rad = readBraced(s, i);
      if (rad) {
        i = rad.end;
        out += `<span class="we-sqrt"><span class="we-rad">√</span><span class="we-radicand">${parseTexNodes(rad.content)}</span></span>`;
        continue;
      }
    }

    if (s.startsWith('\\vec', i)) {
      i += 4;
      while (s[i] === ' ') i += 1;
      const v = readBraced(s, i);
      if (v) {
        i = v.end;
        out += `<span class="we-vec">${parseTexNodes(v.content)}</span>`;
        continue;
      }
    }

    const textCmd = s.slice(i).match(/^\\(text|mathrm|mathbf)\{/);
    if (textCmd) {
      const b = readBraced(s, i + textCmd[0].length - 1);
      if (b) {
        i = b.end;
        out += `<span class="we-rm">${escapeHtml(b.content)}</span>`;
        continue;
      }
    }

    if (ch === '\\' && i + 1 < s.length && ',;:! '.includes(s[i + 1])) {
      out += s[i + 1] === '!' ? '' : ' ';
      i += 2;
      continue;
    }

    if (ch === '\\') {
      const m = s.slice(i + 1).match(/^[A-Za-z]+/);
      if (m) {
        const cmd = m[0];
        i += 1 + cmd.length;
        if (Object.prototype.hasOwnProperty.call(GREEK_VAR_CMDS, cmd)) {
          out += `<var>${GREEK_VAR_CMDS[cmd]}</var>`;
        } else if (TRIG_OPS.has(cmd)) {
          out += `<span class="we-rm we-op">${cmd}</span>`;
        } else if (Object.prototype.hasOwnProperty.call(SYM_MAP, cmd)) {
          const glyph = SYM_MAP[cmd];
          out += /^[a-z]+$/.test(cmd) && glyph.length > 1 ? `<span class="we-rm">${glyph}</span>` : glyph;
        } else {
          out += `<span class="we-rm">${escapeHtml(cmd)}</span>`;
        }
        continue;
      }
      if (i + 1 < s.length) {
        out += escapeHtml(s[i + 1]);
        i += 2;
        continue;
      }
    }

    if (ch === '_' || ch === '^') {
      const tag = ch === '_' ? 'sub' : 'sup';
      i += 1;
      let inner = '';
      if (s[i] === '{') {
        const b = readBraced(s, i);
        if (b) { inner = parseTexNodes(b.content); i = b.end; }
      } else if (s[i] === '\\') {
        const m = s.slice(i + 1).match(/^[A-Za-z]+/);
        if (m) {
          const cmd = m[0];
          i += 1 + cmd.length;
          if (cmd === 'circ' && tag === 'sup') {
            out += '°';
            continue;
          }
          if (Object.prototype.hasOwnProperty.call(GREEK_VAR_CMDS, cmd)) {
            inner = `<var>${GREEK_VAR_CMDS[cmd]}</var>`;
          } else {
            inner = Object.prototype.hasOwnProperty.call(SYM_MAP, cmd)
              ? SYM_MAP[cmd]
              : escapeHtml(cmd);
          }
        } else {
          i += 1;
        }
      } else if (i < s.length) {
        inner = parseTexNodes(s[i]);
        i += 1;
      }
      out += `<${tag}>${inner}</${tag}>`;
      continue;
    }

    if (ch === '-') {
      out += '−';
      i += 1;
      continue;
    }

    if (/[A-Za-z]/.test(ch)) {
      out += `<var>${ch}</var>`;
      i += 1;
      continue;
    }

    out += escapeHtml(ch);
    i += 1;
  }

  return out;
}

export function renderOfflineTexToHtml(tex, displayMode = false) {
  const inner = parseTexNodes(String(tex == null ? '' : tex));
  return displayMode
    ? `<span class="we-math we-math-display">${inner}</span>`
    : `<span class="we-math">${inner}</span>`;
}

export function renderOfflineMixedHtml(text) {
  const segments = parseMathSegments(text);
  return segments
    .map((seg) => (seg.type === 'math' ? renderOfflineTexToHtml(seg.value, false) : escapeHtml(seg.value)))
    .join('');
}

export function renderOfflineStaticMath(root = (typeof document !== 'undefined' ? document : null)) {
  if (!root || typeof root.querySelectorAll !== 'function') return 0;
  let count = 0;
  root.querySelectorAll('[data-latex]').forEach((el) => {
    const tex = el.getAttribute('data-latex') || '';
    if (!tex) return;
    const displayMode = el.getAttribute('data-latex-display') === 'true';
    el.innerHTML = renderOfflineTexToHtml(tex, displayMode);
    el.classList.add('has-offline-math');
    count += 1;
  });
  return count;
}

// =========================================================================
// CANVAS MATH TYPOGRAPHY v2 (LINING NUMERALS + SI UNIT GUARD + OPTIONAL NO-HALO)
// =========================================================================

const SUB_MAP = {
  W_net: ['W', 'net'],
  Wnet: ['W', 'net'],
  W_out: ['W', 'out'],
  W_F: ['W', 'F'],
  W_f: ['W', 'f'],
  E_total: ['E', 'total'],
  E_th: ['E', 'th'],
  Eth: ['E', 'th'],
  E_in: ['E', 'in'],
  E_k: ['E', 'k'],
  Ek: ['E', 'k'],
  E_p: ['E', 'p'],
  Ep: ['E', 'p'],
  E_s: ['E', 's'],
  Es: ['E', 's'],
  E_0: ['E', '0'],
  E0: ['E', '0'],
  f_k: ['f', 'k'],
  fk: ['f', 'k'],
  f_s: ['f', 's'],
  fs: ['f', 's'],
  F_s: ['F', 's'],
  Fs: ['F', 's'],
  F_net: ['F', 'net'],
  F_x: ['F', 'x'],
  F_y: ['F', 'y'],
  mu_k: ['μ', 'k'],
  μk: ['μ', 'k'],
  N_top: ['N', 'top'],
  Ntop: ['N', 'top'],
  N_bot: ['N', 'bot'],
  v_top: ['v', 'top'],
  v_max: ['v', 'max'],
  vmax: ['v', 'max'],
  P_max: ['P', 'max'],
  Pmax: ['P', 'max'],
  P_in: ['P', 'in'],
  P_out: ['P', 'out'],
  h_0: ['h', '0'],
  h0: ['h', '0'],
  h_min: ['h', 'min'],
  hmin: ['h', 'min'],
  h_max: ['h', 'max'],
  hmax: ['h', 'max'],
  s_max: ['s', 'max'],
  smax: ['s', 'max'],
  x_0: ['x', '0'],
  x0: ['x', '0']
};

// Order matters: SI units after numbers/parens & trig words matched FIRST as upright 'text'!
const CANVAS_MATH_V2_RE = /((?<=\d[ \u2009\u00a0]*)(?:m\/s²|m\/s|N\/m|kN·s|kN|kW|hp|kg|cm|mm|N|J|W|m|s|g)(?![A-Za-z])|(?<=\()(?:m\/s²|m\/s|N\/m|kN·s|kN|kW|hp|kg|cm|mm|N|J|W|m|s|g)(?=\))|\b(?:sin|cos|tan)\b)|((?<![A-Za-z])(?:W_net|Wnet|W_out|W_F|W_f|E_total|E_th|Eth|E_in|E_k|Ek|E_p|Ep|E_s|Es|E_0|E0|f_k|fk|f_s|fs|F_s|Fs|F_net|F_x|F_y|mu_k|μk|N_top|Ntop|N_bot|v_top|v_max|vmax|P_max|Pmax|P_in|P_out|h_0|h0|h_min|hmin|h_max|hmax|s_max|smax|x_0|x0|mg|dx|dt)(?![A-Za-z]))|([θαμφη])|((?<![A-Za-z·/])([NTWFvumgkRPsxht])(?=\s*[=·(+\-−×→]|$|\s)(?!\s*(?:\/s|\/m)))/g;

export function tokenizeCanvasMath(input) {
  const src = String(input == null ? '' : input);
  const tokens = [];
  let lastIdx = 0;

  for (const m of src.matchAll(CANVAS_MATH_V2_RE)) {
    const idx = m.index ?? 0;
    if (idx > lastIdx) {
      tokens.push({ kind: 'text', value: src.slice(lastIdx, idx) });
    }
    if (m[1]) {
      // SI unit or trig operator -> strictly upright Roman text!
      tokens.push({ kind: 'text', value: m[1] });
    } else if (m[2]) {
      const sym = m[2];
      if (sym === 'mg') {
        tokens.push({ kind: 'var', value: 'm' }, { kind: 'var', value: 'g' });
      } else if (sym === 'dx' || sym === 'dt') {
        tokens.push({ kind: 'text', value: 'd' }, { kind: 'var', value: sym[1] });
      } else if (Object.prototype.hasOwnProperty.call(SUB_MAP, sym)) {
        const [base, sub] = SUB_MAP[sym];
        tokens.push({ kind: 'var', value: base }, { kind: 'sub', value: sub });
      } else {
        tokens.push({ kind: 'text', value: sym });
      }
    } else if (m[3]) {
      tokens.push({ kind: 'var', value: m[3] });
    } else if (m[5]) {
      tokens.push({ kind: 'var', value: m[5] });
    }
    lastIdx = idx + m[0].length;
  }

  if (lastIdx < src.length) {
    tokens.push({ kind: 'text', value: src.slice(lastIdx) });
  }
  return tokens;
}

export function getWeMathFont(kind, basePx = 11, baseWeight = '600', baseFamily = 'Sarabun, sans-serif') {
  if (kind === 'var') {
    return `italic 600 ${basePx}px "Times New Roman", "Cambria Math", serif`;
  }
  if (kind === 'sub') {
    const subPx = Math.max(7.5, Math.round(basePx * 0.72 * 10) / 10);
    return `600 ${subPx}px "Times New Roman", "Cambria Math", serif`;
  }
  return `${baseWeight} ${basePx}px ${baseFamily}`;
}

export function measureWeMathTokens(ctx, tokens, basePx = 11, baseWeight = '600', baseFamily = 'Sarabun, sans-serif') {
  let width = 0;
  for (const tok of tokens) {
    ctx.font = getWeMathFont(tok.kind, basePx, baseWeight, baseFamily);
    width += ctx.measureText(tok.value).width;
  }
  return width;
}

export function drawWeMathTokens(
  ctx,
  tokens,
  cx,
  cy,
  color,
  basePx = 11,
  baseWeight = '600',
  baseFamily = 'Sarabun, sans-serif',
  align = 'center',
  haloOpts = null
) {
  ctx.save();
  const totalW = measureWeMathTokens(ctx, tokens, basePx, baseWeight, baseFamily);
  const startX = align === 'left' ? cx : (align === 'right' ? cx - totalW : cx - totalW / 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  if (haloOpts && haloOpts.color && haloOpts.width > 0 && typeof ctx.strokeText === 'function') {
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = haloOpts.width;
    ctx.strokeStyle = haloOpts.color;
    let x = startX;
    for (const tok of tokens) {
      ctx.font = getWeMathFont(tok.kind, basePx, baseWeight, baseFamily);
      const dy = tok.kind === 'sub' ? basePx * 0.28 : 0;
      ctx.strokeText(tok.value, x, cy + dy);
      x += ctx.measureText(tok.value).width;
    }
  }

  ctx.fillStyle = color;
  let x = startX;
  for (const tok of tokens) {
    ctx.font = getWeMathFont(tok.kind, basePx, baseWeight, baseFamily);
    const dy = tok.kind === 'sub' ? basePx * 0.28 : 0;
    ctx.fillText(tok.value, x, cy + dy);
    x += ctx.measureText(tok.value).width;
  }
  ctx.restore();
}

export function makeCanvasMathOpts(extra = {}) {
  const noHalo = Boolean(extra.noHalo || extra.haloWidth === 0);
  return {
    ...extra,
    measureTextWidth(ctx, text, fontSize, weight, family) {
      const tokens = tokenizeCanvasMath(text);
      return measureWeMathTokens(ctx, tokens, fontSize, weight, family);
    },
    drawText(ctx, text, cx, cy, { fillColor, haloColor, haloWidth, fontSize, weight, family, align }) {
      const tokens = tokenizeCanvasMath(text);
      const effHalo = !noHalo && haloColor && haloWidth > 0 ? { color: haloColor, width: haloWidth } : null;
      drawWeMathTokens(ctx, tokens, cx, cy, fillColor, fontSize, weight, family, align, effHalo);
    }
  };
}
