// Authentic Commodore 64 (Colodore) 16-color palette
export const C64 = {
  BLACK: '#000000',
  WHITE: '#FFFFFF',
  RED: '#883932',
  CYAN: '#67B6BD',
  PURPLE: '#8B3F96',
  GREEN: '#55A049',
  BLUE: '#40318D',
  YELLOW: '#BFCE72',
  ORANGE: '#8B5429',
  BROWN: '#574200',
  LIGHT_RED: '#B86962',
  DARK_GREY: '#505050',
  GREY: '#787878',
  LIGHT_GREEN: '#94E089',
  LIGHT_BLUE: '#7869C4',
  LIGHT_GREY: '#9F9F9F',
};

// Compact 5x7 C64-style bitmap font (each row is 5 bits, 7 rows per glyph)
const FONT_5X7 = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  ':': [0, 4, 4, 0, 4, 4, 0],
  '-': [0, 0, 0, 14, 0, 0, 0],
  '!': [4, 4, 4, 4, 4, 0, 4],
  '.': [0, 0, 0, 0, 0, 0, 4],
  ',': [0, 0, 0, 0, 0, 4, 8],
  '/': [1, 2, 2, 4, 8, 8, 16],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '%': [25, 26, 2, 4, 8, 11, 19],
  '<': [2, 4, 8, 16, 8, 4, 2],
  '>': [8, 4, 2, 1, 2, 4, 8],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  '?': [14, 17, 1, 2, 4, 0, 4],
};

/**
 * Draw crisp C64 pixel text onto a 2D canvas context.
 */
export function drawPixelText(ctx, text, x, y, color = C64.WHITE, scale = 1, align = 'left', shadowColor = null) {
  const str = String(text).toUpperCase();
  const charW = 6 * scale;
  const totalW = str.length * charW - scale;

  let startX = Math.round(x);
  if (align === 'center') startX = Math.round(x - totalW / 2);
  else if (align === 'right') startX = Math.round(x - totalW);

  const startY = Math.round(y);

  const renderPass = (ox, oy, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < str.length; i++) {
      const glyph = FONT_5X7[str[i]] || FONT_5X7[' '];
      const gx = startX + i * charW + ox;
      for (let r = 0; r < 7; r++) {
        const rowBits = glyph[r];
        if (!rowBits) continue;
        for (let c = 0; c < 5; c++) {
          if (rowBits & (16 >> c)) {
            ctx.rect(gx + c * scale, startY + r * scale + oy, scale, scale);
          }
        }
      }
    }
    ctx.fill();
  };

  if (shadowColor) {
    renderPass(scale, scale, shadowColor);
  }
  renderPass(0, 0, color);
}
