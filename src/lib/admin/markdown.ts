// Keep owner-authored Markdown as text and render only these known elements in Astro.
export interface MarkdownBlock {
  type: 'paragraph' | 'heading' | 'list' | 'code';
  lines: string[];
}

export function markdownBlocks(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let continuing = false;
  for (const line of source.replaceAll('\r\n', '\n').split('\n')) {
    const current: MarkdownBlock | undefined = continuing ? blocks.at(-1) : undefined;
    if (line.startsWith('```')) {
      continuing = current?.type !== 'code';
      if (continuing) blocks.push({ type: 'code', lines: [] });
    } else if (current?.type === 'code') {
      current.lines.push(line);
    } else if (!line.trim()) {
      continuing = false;
    } else if (/^#{1,6}\s/.test(line)) {
      blocks.push({ type: 'heading', lines: [line.replace(/^#{1,6}\s+/, '')] });
      continuing = false;
    } else {
      const bullet = /^[-*+]\s+/.exec(line);
      const type = bullet ? 'list' : 'paragraph';
      const text = bullet ? line.slice(bullet[0].length) : line;
      if (current?.type === type) current.lines.push(text);
      else blocks.push({ type, lines: [text] });
      continuing = true;
    }
  }
  return blocks;
}

export interface MarkdownSpan {
  type: 'text' | 'strong' | 'em' | 'code' | 'link';
  text: string;
  href?: string;
}

export function markdownSpans(line: string): MarkdownSpan[] {
  const spans: MarkdownSpan[] = [];
  let start = 0;
  const pattern = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`|\[([^[\]\n]+)\]\(([^()\s]+)\)/g;
  for (const match of line.matchAll(pattern)) {
    if (start < match.index) spans.push({ type: 'text', text: line.slice(start, match.index) });
    if (match[1]) spans.push({ type: 'strong', text: match[1] });
    else if (match[2]) spans.push({ type: 'em', text: match[2] });
    else if (match[3]) spans.push({ type: 'code', text: match[3] });
    else {
      const target = match[5] && URL.canParse(match[5]) ? new URL(match[5]) : null;
      if (match[4] && target?.protocol === 'https:' && !target.username && !target.password) {
        spans.push({ type: 'link', href: target.href, text: match[4] });
      } else spans.push({ type: 'text', text: match[0] });
    }
    start = match.index + match[0].length;
  }
  if (start < line.length) spans.push({ type: 'text', text: line.slice(start) });
  return spans;
}
