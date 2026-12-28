const FONT_STACK = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';

/** Smallest readable text in logical px; about 11 real px on a 375-wide screen. */
export const MIN_FONT_SIZE = 11.5;

// Punctuation that must not start a line
const NO_LINE_START = /^[，。、；：！？）】》」』%,.;:!?)\]]/;
// Opening brackets must not end one
const NO_LINE_END = /[（【《「『([]$/;
const WRAP_CACHE_LIMIT = 400;
const wrapCache = new Map<string, string[]>();

export function setFont(g: CanvasRenderingContext2D, size: number, weight: string): void {
  g.font = `${weight} ${Math.round(size * 10) / 10}px ${FONT_STACK}`;
}

const FIT_CACHE_LIMIT = 600;
const fitCache = new Map<string, number>();

/**
 * Shrinks single-line text to fit maxW, but never below minSize. Measuring is slow and most
 * labels stay the same from frame to frame, so the resulting size is remembered.
 */
export function fitFont(
  g: CanvasRenderingContext2D,
  text: string,
  size: number,
  maxW: number,
  weight = 'bold',
  minSize = MIN_FONT_SIZE,
): void {
  let s = Math.max(size, minSize);
  if (s > minSize) {
    const key = `${size}|${maxW}|${weight}|${minSize}|${text}`;
    const known = fitCache.get(key);
    if (known !== undefined) {
      setFont(g, known, weight);
      return;
    }
    setFont(g, s, weight);
    while (s > minSize && g.measureText(text).width > maxW) {
      s = Math.max(minSize, s - 0.8);
      setFont(g, s, weight);
    }
    if (fitCache.size >= FIT_CACHE_LIMIT) fitCache.clear();
    fitCache.set(key, s);
  } else {
    setFont(g, s, weight);
  }
}

/** Breaks text into lines no wider than maxW; keeps numbers and Latin words in one piece. */
export function wrapText(text: string, maxW: number, measure: (s: string) => number): string[] {
  const tokens = text.match(/[A-Za-z0-9.+\-%×/]+|[^]/gu) || [];
  const lines: string[] = [];
  let line: string[] = [];
  for (const token of tokens) {
    if (line.length === 0 || measure(line.join('') + token) <= maxW) {
      if (line.length > 0 || token !== ' ') line.push(token);
      continue;
    }
    // Take the previous token along so that closing punctuation never starts a line
    const carried: string[] = [];
    while (NO_LINE_START.test(carried[0] || token) && line.length > 1) carried.unshift(line.pop() as string);
    if (line.length > 1 && NO_LINE_END.test(line[line.length - 1])) carried.unshift(line.pop() as string);
    lines.push(line.join('').trimEnd());
    line = token === ' ' ? carried : [...carried, token];
  }
  if (line.length > 0) lines.push(line.join('').trimEnd());
  return lines;
}

export interface TextBlockOptions {
  size?: number;
  weight?: string;
  lineHeight?: number;
  /** 'top': y is the center of the first line. 'middle': y is the center of the block. */
  anchor?: 'top' | 'middle';
}

/** Sets the font and returns the lines drawTextBlock would draw, e.g. to size a card beforehand. */
export function layoutTextBlock(
  g: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  opts: TextBlockOptions = {},
): string[] {
  const size = Math.max(opts.size || MIN_FONT_SIZE, MIN_FONT_SIZE);
  setFont(g, size, opts.weight || 'normal');

  // Text is redrawn every frame, so the measured line breaks are cached
  const key = `${g.font}|${maxW}|${text}`;
  let lines = wrapCache.get(key);
  if (!lines) {
    const measure = (s: string) => g.measureText(s).width;
    lines = wrapText(text, maxW, measure);
    // Avoid one or two stray characters on the last line when narrower lines still fit
    if (lines.length > 1 && measure(lines[lines.length - 1]) < size * 2.5) {
      const balanced = wrapText(text, maxW * 0.86, measure);
      if (balanced.length === lines.length) lines = balanced;
    }
    if (wrapCache.size >= WRAP_CACHE_LIMIT) wrapCache.clear();
    wrapCache.set(key, lines);
  }
  return lines;
}

/** Draws wrapped text using the current fill style and alignment; returns the number of lines. */
export function drawTextBlock(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  opts: TextBlockOptions = {},
): number {
  const lines = layoutTextBlock(g, text, maxW, opts);
  const lineHeight = opts.lineHeight || Math.round(Math.max(opts.size || MIN_FONT_SIZE, MIN_FONT_SIZE) * 1.3);
  const firstY = opts.anchor === 'middle' ? y - ((lines.length - 1) * lineHeight) / 2 : y;
  lines.forEach((ln, i) => g.fillText(ln, x, firstY + i * lineHeight));
  return lines.length;
}
