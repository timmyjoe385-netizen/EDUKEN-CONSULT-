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

type ActionState = { hasActionLink: boolean };
const safeActionUrl = (raw: string) => {
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const url = new URL(raw);
    return ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
};
const actionLabel = (url: string, supplied = '') => {
  const lower = url.toLowerCase();
  if (lower.startsWith('mailto:')) return 'SEND EMAIL';
  if (/docs\\.google\\.com\\/forms|forms\\.gle|typeform|jotform/.test(lower)) return 'CLICK HERE TO APPLY';
  if (/whatsapp\\.com\\/channel/.test(lower)) return 'JOIN WHATSAPP CHANNEL';
  if (/wa\\.me\\//.test(lower)) return 'CHAT WITH EDUKEN';
  if (/\\.pdf(?:[?#]|$)/.test(lower)) return 'DOWNLOAD DOCUMENT';
  const label = supplied.trim();
  if (label && !/^(click here|here|link|apply|apply here|read more|view source|source|website|visit|download|learn more)$/i.test(label)) return label.toUpperCase();
  if (lower.startsWith('/')) return 'EXPLORE EDUKEN';
  return 'VISIT OFFICIAL WEBSITE';
};
const actionStyle: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  gap: 8, padding: '11px 16px', margin: '8px 8px 8px 0',
  borderRadius: 9, background: '#14532d', color: '#ffffff',
  fontWeight: 750, fontSize: '0.9em', lineHeight: 1.25,
  textDecoration: 'none', border: '1px solid #14532d',
};

function inline(value: string, keyPrefix: string, state: ActionState) {
  const pattern = /(\[[^\]]+\]\((?:https?:\/\/|mailto:|\/)[^)]+\)|(?:https?:\/\/|mailto:)[^\s<>]+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi;
  const output: React.ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value))) {
    if (match.index > cursor) output.push(...inlineFormatting(value.slice(cursor, match.index), keyPrefix + 't' + cursor));
    const raw = match[0];
    const markdown = raw.match(/^\[([^\]]+)\]\((.+)\)$/);
    let urlText = markdown ? markdown[2] : raw;
    if (!markdown && /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(urlText)) urlText = 'mailto:' + urlText;
    let trailing = '';
    if (!markdown) {
      const suffix = urlText.match(/[.,!?;:]+$/);
      if (suffix) { trailing = suffix[0]; urlText = urlText.slice(0, -trailing.length); }
    }
    const href = safeActionUrl(urlText);
    if (href) {
      state.hasActionLink = true;
      output.push(<a key={keyPrefix + 'action' + match.index} className="rich-content__cta" style={actionStyle} href={href} target={href.startsWith('mailto:') ? undefined : '_blank'} rel={href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}>{actionLabel(href, markdown?.[1])}<span aria-hidden="true">↗</span></a>);
    } else output.push(raw);
    if (trailing) output.push(trailing);
    cursor = match.index + raw.length;
  }
  if (cursor < value.length) output.push(...inlineFormatting(value.slice(cursor), keyPrefix + 't' + cursor));
  return output;
}

function inlineFormatting(value: string, keyPrefix: string) {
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

/** Safe renderer for EDUKEN-authored content. External destinations are rendered as prominent labelled action buttons. */
export default function RichContent({ text = '', className, title = '' }: Props) {
  const normalized = cleanArticleText(text, title);
  const lines = normalized.split('\n');
  const blocks: React.ReactNode[] = [];
  const actionState: ActionState = { hasActionLink: false };
  let list: string[] = [];
  let listKind: 'unordered' | 'ordered' = 'unordered';

  const flushList = () => {
    if (!list.length) return;
    const items = list.map((item, index) => <li key={index}>{inline(item, 'li-' + index + '-', actionState)}</li>);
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
      const content = inline(heading[2], 'heading-' + index + '-', actionState);
      if (level === 1) blocks.push(<h2 key={'heading-' + index}>{content}</h2>);
      else if (level === 2) blocks.push(<h3 key={'heading-' + index}>{content}</h3>);
      else blocks.push(<h4 key={'heading-' + index}>{content}</h4>);
      return;
    }
    const letters = line.replace(/[^A-Za-z]/g, '');
    const isCapsHeading = letters.length >= 3 && letters.length <= 72 && line.length <= 88 &&
      line.split(/\s+/).length <= 12 && letters === letters.toUpperCase() &&
      !/[.!?]$/.test(line) && !/^\d/.test(line);
    if (isCapsHeading) {
      flushList();
      blocks.push(<h3 key={'caps-heading-' + index}>{inline(line, 'caps-' + index + '-', actionState)}</h3>);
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
    blocks.push(<p key={'paragraph-' + index}>{inline(line, 'p-' + index + '-', actionState)}</p>);
  });
  flushList();
  if (!actionState.hasActionLink) {
    const needsStatusCheck = /deadline|closed|expired|registration|balloting|orientation|matriculation|application|closing|resumption/i.test(title + ' ' + normalized);
    const fallbackLabel = needsStatusCheck ? 'CHECK CURRENT STATUS WITH EDUKEN' : 'CONTACT EDUKEN FOR GUIDANCE';
    blocks.push(<div className="rich-content__actions" key="eduken-default-action"><a className="rich-content__cta" style={actionStyle} href="https://wa.me/2348129811733" target="_blank" rel="noopener noreferrer">{fallbackLabel} <span aria-hidden="true">↗</span></a></div>);
  }
  return <div className={className || 'rich-content'} data-copyable="true">{blocks}</div>;
}
