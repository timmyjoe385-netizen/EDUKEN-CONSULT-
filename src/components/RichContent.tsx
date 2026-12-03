import React from 'react';

type Props = { text?: string | null; className?: string; title?: string };

const decodeCodePoint = (raw: string, radix: number) => {
  const codePoint = parseInt(raw, radix);
  return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
    ? String.fromCodePoint(codePoint)
    : '';
};

const decodeEntities = (value: string) => value
  .replace(/&#x([\da-f]{1,6});?/gi, (match, hex) => decodeCodePoint(hex, 16) || match)
  .replace(/&#(\d{1,7});?/g, (match, number) => decodeCodePoint(number, 10) || match)
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&apos;|&#39;/gi, "'")
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>');

export function cleanArticleText(value: unknown, title = '') {
  let text = decodeEntities(String(value ?? '').replace(/\\([*_#])/g, '$1'))
    .replace(/\\r/g, '')
    .trim();
  const lines = text.split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  if (title && lines.length) {
    const first = lines[0].trim().replace(/^#{1,3}\s+/, '').replace(/^\*\*(.*)\*\*$/, '$1').trim();
    if (first.toLocaleLowerCase() === title.trim().toLocaleLowerCase()) lines.shift();
  }
  return lines.join('\n').trim();
}

function inline(value: string, keyPrefix: string) {
  const parts = value.split(/(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*)/g);
  return parts.map((part, index) => {
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) {
      return <strong key={keyPrefix + index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={keyPrefix + index}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={keyPrefix + index}>{part}</React.Fragment>;
  });
}

/** Safe renderer for EDUKEN-authored Markdown-like article content. */
export default function RichContent({ text = '', className, title = '' }: Props) {
  const normalized = cleanArticleText(text, title);
  const lines = normalized.split('\n');
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  let listKind: 'unordered' | 'ordered' = 'unordered';

  const flushList = () => {
    if (!list.length) return;
    const items = list.map((item, index) => <li key={index}>{inline(item, 'li-' + index + '-')}</li>);
    blocks.push(listKind === 'ordered'
      ? <ol key={'list-' + blocks.length}>{items}</ol>
      : <ul key={'list-' + blocks.length}>{items}</ul>);
    list = [];
  };

  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) { flushList(); return; }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushList();
      const level = heading[1].length;
      const content = inline(heading[2], 'heading-' + index + '-');
      if (level === 1) blocks.push(<h2 key={'heading-' + index}>{content}</h2>);
      else if (level === 2) blocks.push(<h3 key={'heading-' + index}>{content}</h3>);
      else blocks.push(<h4 key={'heading-' + index}>{content}</h4>);
      return;
    }

    // Preserve the existing convention for short, standalone ALL-CAPS labels.
    const letters = line.replace(/[^A-Za-z]/g, '');
    const isCapsHeading =
      letters.length >= 3 &&
      letters.length <= 72 &&
      line.length <= 88 &&
      line.split(/\s+/).length <= 12 &&
      letters === letters.toUpperCase() &&
      !/[.!?]$/.test(line) &&
      !/^\d/.test(line);

    if (isCapsHeading) {
      flushList();
      blocks.push(<h3 key={'caps-heading-' + index}>{inline(line, 'caps-' + index + '-')}</h3>);
      return;
    }

    const bullet = line.match(/^[-*•]\s+(.+)$/);
    const numbered = line.match(/^\d{1,3}[.)]\s+(.+)$/);
    if (bullet || numbered) {
      const nextKind = numbered ? 'ordered' : 'unordered';
      if (list.length && listKind !== nextKind) flushList();
      listKind = nextKind;
      list.push((bullet || numbered)![1]);
      return;
    }

    flushList();
    blocks.push(<p key={'paragraph-' + index}>{inline(line, 'p-' + index + '-')}</p>);
  });

  flushList();
  return <div className={className || 'rich-content'} data-copyable="true">{blocks}</div>;
}
