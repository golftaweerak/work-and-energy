/**
 * Thin Work & Energy adapter over shared GGieSimulations/share/math-core.js
 * Re-exports offline textbook HTML math & Canvas math typography v2 (lining numerals + SI Unit Guard).
 */

import {
  renderOfflineTexToHtml as sharedTexToHtml,
  renderOfflineMixedHtml as sharedMixedHtml,
  renderOfflineStaticMath as sharedStaticMath,
  createCanvasMathTokenizer,
  makeCanvasMathOpts as sharedMakeCanvasMathOpts,
  getMathTokenFont,
  measureMathTokens,
  drawMathTokens
} from '../../share/math-core.js?v=13';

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
} from '../../share/math-core.js?v=13';

export const getWeMathFont = getMathTokenFont;
export const measureWeMathTokens = measureMathTokens;
export const drawWeMathTokens = drawMathTokens;

const SUB_MAP = {
  W_net: ['W', 'net'], Wnet: ['W', 'net'], W_out: ['W', 'out'], Wout: ['W', 'out'], W_F: ['W', 'F'], W_f: ['W', 'f'],
  E_total: ['E', 'total'], Etotal: ['E', 'total'], E_th: ['E', 'th'], Eth: ['E', 'th'], E_in: ['E', 'in'],
  E_k: ['E', 'k'], Ek: ['E', 'k'], E_p: ['E', 'p'], Ep: ['E', 'p'], E_s: ['E', 's'], Es: ['E', 's'],
  E_0: ['E', '0'], E0: ['E', '0'], Eรวม: ['E', 'รวม'],
  f_k: ['f', 'k'], fk: ['f', 'k'], f_s: ['f', 's'], fs: ['f', 's'],
  F_s: ['F', 's'], Fs: ['F', 's'], F_net: ['F', 'net'], F_x: ['F', 'x'], F_y: ['F', 'y'],
  mu_k: ['μ', 'k'], μk: ['μ', 'k'],
  θ_opt: ['θ', 'opt'], θopt: ['θ', 'opt'],
  N_top: ['N', 'top'], Ntop: ['N', 'top'], N_bot: ['N', 'bot'],
  v_top: ['v', 'top'], v_max: ['v', 'max'], vmax: ['v', 'max'],
  P_max: ['P', 'max'], Pmax: ['P', 'max'], P_in: ['P', 'in'], P_out: ['P', 'out'], Pout: ['P', 'out'],
  h_0: ['h', '0'], h0: ['h', '0'], h_min: ['h', 'min'], hmin: ['h', 'min'], h_max: ['h', 'max'], hmax: ['h', 'max'],
  s_max: ['s', 'max'], smax: ['s', 'max'], x_0: ['x', '0'], x0: ['x', '0']
};

export const tokenizeCanvasMath = createCanvasMathTokenizer({ subMap: SUB_MAP });

export function renderOfflineTexToHtml(tex, displayMode = false) {
  return sharedTexToHtml(tex, displayMode, { classPrefix: 'gg' });
}

export function renderOfflineMixedHtml(text) {
  return sharedMixedHtml(text, { classPrefix: 'gg' });
}

export function renderOfflineStaticMath(root) {
  return sharedStaticMath(root, { classPrefix: 'gg' });
}

export function makeCanvasMathOpts(extra = {}) {
  return sharedMakeCanvasMathOpts(tokenizeCanvasMath, extra);
}
