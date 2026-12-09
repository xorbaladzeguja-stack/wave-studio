import type {
  GlobalEffects,
  Layer,
  LyricFontFamily,
  LyricLine,
  LyricsConfig,
  LyricWord,
} from '../types/visualizer';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);

let lyricUid = 1;
export function nextLyricId(): string {
  lyricUid += 1;
  return `lyr_${Date.now().toString(36)}_${lyricUid}`;
}

export function createDefaultLyricsConfig(): LyricsConfig {
  return {
    lines: [
      { id: nextLyricId(), startTime: 0.5, endTime: 4.5, text: 'სიმღერის ტექსტი · დააჭირე სინქრონს' },
      { id: nextLyricId(), startTime: 4.8, endTime: 9.0, text: 'ქართული და ლათინური შრიფტების მხარდაჭერა' },
      { id: nextLyricId(), startTime: 9.3, endTime: 13.5, text: 'ჩასვი ტექსტი ან ატვირთე .LRC / .SRT ფაილი' },
    ],
    animation: 'karaoke',
    fontFamily: 'Noto Sans Georgian',
    align: 'center',
    strokeColor: '#08080f',
    strokeWidth: 3,
    shadowBlur: 12,
    showContextLines: true,
    contextOpacity: 0.36,
    highlightColor: '#00f0ff',
  };
}

export function formatLrcTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function formatSrtTime(sec: number): string {
  const s = Math.max(0, sec);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000) % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function parseTimestampToken(raw: string): number | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?$/);
  if (!m) return null;
  const mins = parseInt(m[1], 10);
  const secs = parseInt(m[2], 10);
  const fracRaw = m[3] || '0';
  const frac =
    fracRaw.length === 3
      ? parseInt(fracRaw, 10) / 1000
      : fracRaw.length === 2
        ? parseInt(fracRaw, 10) / 100
        : parseInt(fracRaw, 10) / 10;
  return mins * 60 + secs + frac;
}

function parseSrtTimestamp(raw: string): number | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return null;
  const hrs = parseInt(m[1], 10);
  const mins = parseInt(m[2], 10);
  const secs = parseInt(m[3], 10);
  const ms = parseInt(m[4].padEnd(3, '0').slice(0, 3), 10);
  return hrs * 3600 + mins * 60 + secs + ms / 1000;
}

/**
 * Parses standard .lrc and enhanced word-timed <mm:ss.xx> .lrc files.
 */
export function parseLrc(content: string): LyricLine[] {
  const rawEntries: { startTime: number; text: string; words?: LyricWord[] }[] = [];
  const lines = content.replace(/\r\n/g, '\n').split('\n');

  for (const rawLine of lines) {
    const tagMatches = [...rawLine.matchAll(/\[(\d{1,2}:\d{2}(?:[.:]\d{1,3})?)\]/g)];
    if (tagMatches.length === 0) continue;

    let body = rawLine.replace(/\[(\d{1,2}:\d{2}(?:[.:]\d{1,3})?)\]/g, '').trim();
    if (!body) continue;

    // Check enhanced LRC inline word timestamps: <mm:ss.xx>word
    const inlineTags = [...body.matchAll(/<(\d{1,2}:\d{2}(?:[.:]\d{1,3})?)>([^<]*)/g)];
    let parsedWords: LyricWord[] | undefined;
    let cleanText = body;

    if (inlineTags.length > 0) {
      const words: LyricWord[] = [];
      for (let i = 0; i < inlineTags.length; i++) {
        const wt = parseTimestampToken(inlineTags[i][1]);
        const seg = inlineTags[i][2].trim();
        if (wt !== null && seg) {
          words.push({ text: seg, startTime: wt, endTime: wt + 0.5 });
        }
      }
      for (let i = 0; i < words.length - 1; i++) {
        words[i].endTime = Math.max(words[i].startTime + 0.08, words[i + 1].startTime);
      }
      if (words.length > 0) {
        parsedWords = words;
        cleanText = words.map((w) => w.text).join(' ');
      }
    }

    for (const tag of tagMatches) {
      const ts = parseTimestampToken(tag[1]);
      if (ts !== null) {
        rawEntries.push({
          startTime: ts,
          text: cleanText,
          words: parsedWords,
        });
      }
    }
  }

  rawEntries.sort((a, b) => a.startTime - b.startTime);

  return rawEntries.map((entry, i) => {
    const nextStart = i < rawEntries.length - 1 ? rawEntries[i + 1].startTime : entry.startTime + 4;
    const endTime = Math.max(entry.startTime + 0.35, nextStart - 0.06);
    const words = entry.words?.map((w, wi, arr) =>
      wi === arr.length - 1 ? { ...w, endTime: Math.max(w.startTime + 0.15, endTime) } : w
    );
    return {
      id: nextLyricId(),
      startTime: Number(entry.startTime.toFixed(2)),
      endTime: Number(endTime.toFixed(2)),
      text: entry.text,
      words,
    };
  });
}

/**
 * Parses .srt subtitle files cleanly into LyricLine entries.
 */
export function parseSrt(content: string): LyricLine[] {
  const blocks = content.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
  const out: LyricLine[] = [];

  for (const block of blocks) {
    const blockLines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (blockLines.length < 2) continue;

    const arrowIdx = blockLines.findIndex((l) => l.includes('-->'));
    if (arrowIdx < 0) continue;

    const parts = blockLines[arrowIdx].split('-->');
    if (parts.length < 2) continue;

    const start = parseSrtTimestamp(parts[0]);
    const end = parseSrtTimestamp(parts[1].split(' ')[0]);
    const text = blockLines
      .slice(arrowIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();

    if (start !== null && end !== null && text) {
      out.push({
        id: nextLyricId(),
        startTime: Number(start.toFixed(2)),
        endTime: Number(Math.max(start + 0.25, end).toFixed(2)),
        text,
      });
    }
  }

  out.sort((a, b) => a.startTime - b.startTime);
  return out;
}

export function exportLrc(lines: LyricLine[]): string {
  const sorted = [...lines].sort((a, b) => a.startTime - b.startTime);
  return sorted.map((l) => `[${formatLrcTime(l.startTime)}]${l.text}`).join('\n');
}

export function exportSrt(lines: LyricLine[]): string {
  const sorted = [...lines].sort((a, b) => a.startTime - b.startTime);
  return sorted
    .map((l, idx) => {
      const end = Math.max(l.startTime + 0.3, l.endTime);
      return `${idx + 1}\n${formatSrtTime(l.startTime)} --> ${formatSrtTime(end)}\n${l.text}`;
    })
    .join('\n\n');
}

/**
 * Converts plain multi-line lyrics text into evenly spaced LyricLines.
 */
export function buildLinesFromPlainText(rawText: string, totalDuration: number): LyricLine[] {
  const rows = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  if (rows.length === 0) return [];
  const span = totalDuration > 4 ? totalDuration - 1 : rows.length * 4;
  const step = Math.max(1.5, span / rows.length);

  return rows.map((text, idx) => {
    const startTime = Number((0.5 + idx * step).toFixed(2));
    const endTime = Number((startTime + Math.max(1.2, step - 0.15)).toFixed(2));
    return {
      id: nextLyricId(),
      startTime,
      endTime,
      text,
    };
  });
}

export function getFontCssStack(fontFamily: LyricFontFamily): string {
  switch (fontFamily) {
    case 'Noto Serif Georgian':
      return '"Noto Serif Georgian", "Cormorant Garamond", "Sylfaen", Georgia, serif';
    case 'Sylfaen':
      return '"Sylfaen", "Noto Serif Georgian", Georgia, serif';
    case 'Plus Jakarta Sans':
      return '"Plus Jakarta Sans", "Noto Sans Georgian", system-ui, sans-serif';
    case 'JetBrains Mono':
      return '"JetBrains Mono", "Noto Sans Georgian", monospace';
    case 'Noto Sans Georgian':
    default:
      return '"Noto Sans Georgian", "Plus Jakarta Sans", system-ui, sans-serif';
  }
}

interface WordToken {
  text: string;
  startTime: number;
  endTime: number;
}

function getLineWords(line: LyricLine): WordToken[] {
  if (line.words && line.words.length > 0) {
    return line.words;
  }
  const rawWords = line.text.trim().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];
  const dur = Math.max(0.2, line.endTime - line.startTime);
  const totalWeight = rawWords.reduce((acc, w) => acc + Math.max(2, Array.from(w).length), 0);
  let cursor = line.startTime;
  return rawWords.map((w, idx) => {
    const weight = Math.max(2, Array.from(w).length);
    const slice = (weight / totalWeight) * dur;
    const startTime = cursor;
    const endTime = idx === rawWords.length - 1 ? line.endTime : cursor + slice;
    cursor = endTime;
    return { text: w, startTime, endTime };
  });
}

function wrapTextRows(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const rows: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      rows.push(current);
      current = words[i];
    }
  }
  rows.push(current);
  return rows;
}

function wrapWordTokens(
  ctx: CanvasRenderingContext2D,
  tokens: WordToken[],
  maxWidth: number
): WordToken[][] {
  if (tokens.length === 0) return [];
  const rows: WordToken[][] = [];
  let currentRow: WordToken[] = [tokens[0]];
  const spaceW = ctx.measureText(' ').width;
  let currentWidth = ctx.measureText(tokens[0].text).width;

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];
    const tokenW = ctx.measureText(token.text).width;
    if (currentWidth + spaceW + tokenW <= maxWidth) {
      currentRow.push(token);
      currentWidth += spaceW + tokenW;
    } else {
      rows.push(currentRow);
      currentRow = [token];
      currentWidth = tokenW;
    }
  }
  rows.push(currentRow);
  return rows;
}

function drawStyledString(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fillStyle: string,
  strokeColor: string,
  strokeWidth: number
) {
  if (strokeWidth > 0.25) {
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = strokeColor;
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fillStyle;
  ctx.fillText(text, x, y);
}

/**
 * Renders the synchronized lyrics layer onto the Canvas 2D context.
 */
export function drawLyricsLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  t: number,
  bass: number,
  w: number,
  h: number,
  W: number,
  H: number,
  fx: GlobalEffects,
  baseOpacity: number
): void {
  const cfg = layer.lyrics;
  if (!cfg || cfg.lines.length === 0) return;

  const lines = cfg.lines;
  const minDim = Math.min(W, H);
  const resScale = minDim / 720;
  const maxBoxWidth = Math.max(minDim * 0.4, w * 0.94);

  let activeIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (t >= lines[i].startTime && t <= lines[i].endTime) {
      activeIdx = i;
      break;
    }
  }

  // Soft preview when approaching upcoming line within 0.65s
  let approachingIdx = -1;
  if (activeIdx === -1) {
    for (let i = 0; i < lines.length; i++) {
      const dt = lines[i].startTime - t;
      if (dt > 0 && dt <= 0.65) {
        approachingIdx = i;
        break;
      }
    }
  }

  const anchorIdx = activeIdx >= 0 ? activeIdx : approachingIdx;
  if (anchorIdx < 0) return;

  const align = cfg.align || 'center';
  const anchorX = align === 'left' ? -maxBoxWidth / 2 : align === 'right' ? maxBoxWidth / 2 : 0;
  const fontStack = getFontCssStack(cfg.fontFamily || 'Noto Sans Georgian');
  const baseFontSize = Math.max(14, (layer.size || 48) * resScale);
  const strokeWidth = (cfg.strokeWidth ?? 3) * resScale;
  const shadowBlur = (cfg.shadowBlur ?? 12) * resScale + (layer.glow ?? 0.65) * 26 * resScale + (fx.glow || 0) * 14 * resScale;
  const strokeColor = cfg.strokeColor || '#08080f';
  const baseColor = layer.color || '#ffffff';
  const highlightColor = cfg.highlightColor || layer.color2 || '#00f0ff';

  const prevLine = anchorIdx > 0 ? lines[anchorIdx - 1] : null;
  const currLine = lines[anchorIdx];
  const nextLine = anchorIdx < lines.length - 1 ? lines[anchorIdx + 1] : null;

  // Helper to draw softly faded context lines (previous above, next below)
  const drawContextLine = (ctxLine: LyricLine | null, yOffset: number, opacityFactor: number) => {
    if (!ctxLine || !cfg.showContextLines) return;
    const ctxSize = baseFontSize * 0.64;
    ctx.save();
    ctx.font = `600 ${ctxSize}px ${fontStack}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = baseOpacity * (cfg.contextOpacity ?? 0.36) * opacityFactor;
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 8 * resScale;
    const rows = wrapTextRows(ctx, ctxLine.text, maxBoxWidth);
    const displayRow = rows.length > 0 ? (yOffset < 0 ? rows[rows.length - 1] : rows[0]) : '';
    if (displayRow) {
      drawStyledString(ctx, displayRow, anchorX, yOffset, baseColor, strokeColor, strokeWidth * 0.65);
    }
    ctx.restore();
  };

  if (activeIdx === -1 && approachingIdx >= 0) {
    // Only approaching preview softly fades in
    const dt = currLine.startTime - t;
    const previewAlpha = clamp01(1 - dt / 0.65);
    drawContextLine(currLine, 0, previewAlpha * 1.15);
    return;
  }

  const lineDur = Math.max(0.25, currLine.endTime - currLine.startTime);
  const elapsed = t - currLine.startTime;
  const remaining = currLine.endTime - t;
  const progress = clamp01(elapsed / lineDur);

  const fadeIn = clamp01(elapsed / Math.min(0.28, lineDur * 0.35));
  const fadeOut = clamp01(remaining / Math.min(0.22, lineDur * 0.25));
  const envelopeAlpha = Math.min(fadeIn, fadeOut);

  const anim = cfg.animation || 'karaoke';
  const beatBoost =
    anim === 'beat-pop'
      ? 1 + bass * 0.24 * ((layer.beatPulse ?? 0.5) + 0.5) * layer.sens
      : 1 + bass * 0.09 * (layer.beatPulse ?? 0.35) * layer.sens;

  let slideOffsetY = 0;
  if (anim === 'slide-up') {
    const e = easeOutCubic(clamp01(elapsed / 0.36));
    slideOffsetY = (1 - e) * baseFontSize * 0.7;
  }

  ctx.save();
  ctx.font = `800 ${baseFontSize}px ${fontStack}`;
  ctx.textBaseline = 'middle';

  const lineHeight = baseFontSize * 1.24;

  if (anim === 'karaoke') {
    const tokens = getLineWords(currLine);
    const wrappedRows = wrapWordTokens(ctx, tokens, maxBoxWidth);
    const totalHeight = wrappedRows.length * lineHeight;
    const startY = -((wrappedRows.length - 1) * lineHeight) / 2 + slideOffsetY;
    const spaceW = ctx.measureText(' ').width;

    // Context lines positioned cleanly above & below active block
    const contextMargin = Math.max(lineHeight * 1.05, totalHeight / 2 + baseFontSize * 0.85);
    drawContextLine(prevLine, -contextMargin, 1);
    drawContextLine(nextLine, contextMargin, 1);

    ctx.globalAlpha = baseOpacity * envelopeAlpha;
    ctx.textAlign = 'left';

    wrappedRows.forEach((row, rIdx) => {
      const ly = startY + rIdx * lineHeight;
      const rowWidth =
        row.reduce((acc, wTok) => acc + ctx.measureText(wTok.text).width, 0) +
        Math.max(0, row.length - 1) * spaceW;

      let cursorX =
        align === 'left'
          ? -maxBoxWidth / 2
          : align === 'right'
            ? maxBoxWidth / 2 - rowWidth
            : -rowWidth / 2;

      for (const tok of row) {
        const wordW = ctx.measureText(tok.text).width;
        const wordDur = Math.max(0.08, tok.endTime - tok.startTime);
        const wordProg = clamp01((t - tok.startTime) / wordDur);
        const isCurrent = t >= tok.startTime && t <= tok.endTime;
        const isPast = t > tok.endTime;
        const wordScale = isCurrent ? 1 + 0.07 * Math.sin(wordProg * Math.PI) * beatBoost : 1;

        ctx.save();
        ctx.translate(cursorX + wordW / 2, ly);
        ctx.scale(wordScale, wordScale);
        ctx.translate(-(cursorX + wordW / 2), -ly);

        // Unsung / base word pass
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur = Math.max(4, shadowBlur * 0.45);
        drawStyledString(ctx, tok.text, cursorX, ly, baseColor, strokeColor, strokeWidth);

        // Sung / active progressive sweep fill
        if (isPast || isCurrent) {
          const fillRatio = isPast ? 1 : wordProg;
          ctx.save();
          ctx.beginPath();
          ctx.rect(cursorX - 6, ly - baseFontSize * 0.8, (wordW + 12) * fillRatio, baseFontSize * 1.6);
          ctx.clip();
          ctx.shadowColor = highlightColor;
          ctx.shadowBlur = shadowBlur;
          drawStyledString(ctx, tok.text, cursorX, ly, highlightColor, strokeColor, strokeWidth);
          ctx.restore();
        }

        ctx.restore();
        cursorX += wordW + spaceW;
      }
    });
  } else {
    let textToDraw = currLine.text;
    if (anim === 'typewriter') {
      const chars = Array.from(currLine.text);
      const count = Math.max(1, Math.floor(chars.length * clamp01(progress / 0.82)));
      textToDraw = chars.slice(0, count).join('');
    }

    const rows = wrapTextRows(ctx, textToDraw, maxBoxWidth);
    const totalHeight = Math.max(lineHeight, rows.length * lineHeight);
    const startY = -((rows.length - 1) * lineHeight) / 2 + slideOffsetY;
    const contextMargin = Math.max(lineHeight * 1.05, totalHeight / 2 + baseFontSize * 0.85);

    drawContextLine(prevLine, -contextMargin, 1);
    drawContextLine(nextLine, contextMargin, 1);

    ctx.globalAlpha = baseOpacity * (anim === 'fade' || anim === 'slide-up' ? envelopeAlpha : Math.min(1, fadeOut * 1.2));
    ctx.textAlign = align;
    ctx.scale(beatBoost, beatBoost);
    ctx.shadowColor = highlightColor;
    ctx.shadowBlur = shadowBlur;

    rows.forEach((row, idx) => {
      const ly = startY + idx * lineHeight;
      drawStyledString(ctx, row, anchorX, ly, baseColor, strokeColor, strokeWidth);
    });
  }

  ctx.restore();
}
