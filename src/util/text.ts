/** Rough average glyph width as a fraction of font size (Helvetica/Arial-ish). */
const CHAR_W = 0.53;

/** Greedy word-wrap for SVG text (SVG has no native wrapping). */
export function wrapText(text: string, width: number, fontSize: number, maxLines = Infinity): string[] {
  const maxChars = Math.max(1, Math.floor(width / (fontSize * CHAR_W)));
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = '';
    for (let word of words) {
      while (word.length > maxChars) {
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(word.slice(0, maxChars));
        word = word.slice(maxChars);
      }
      if (!line) line = word;
      else if ((line + ' ' + word).length <= maxChars) line += ' ' + word;
      else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  if (out.length > maxLines) {
    const cut = out.slice(0, maxLines);
    cut[maxLines - 1] = cut[maxLines - 1].replace(/.{0,1}$/, '…');
    return cut;
  }
  return out;
}

export function estimateTextWidth(text: string, fontSize: number) {
  return text.length * fontSize * CHAR_W;
}
