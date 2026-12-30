export function safeExternalUrl(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw || /\s/.test(raw)) return '';
  if (/^mailto:/i.test(raw)) {\n    const email = raw.slice(7);\n    return /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email) ? 'mailto:' + email : '';\n  }\n  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  const candidate = /^https?:\/\//i.test(raw)
    ? raw
    : /^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(raw)
      ? 'https://' + raw
      : '';
  if (!candidate) return '';
  try {
    const url = new URL(candidate);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname.includes('.')) return '';
    return url.href;
  } catch {
    return '';
  }
}

function nigeriaDay(value: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value);
  const part = (type: string) => parts.find(item => item.type === type)?.value || '';
  return part('year') + '-' + part('month') + '-' + part('day');
}

export function isDeadlinePassed(value: unknown, now: Date = new Date()): boolean {
  const raw = String(value ?? '').trim();
  if (!raw) return false;
  const parsed = new Date(raw);
  if (!Number.isFinite(parsed.getTime())) return false;
  const hasTime = /[T ]\d{1,2}:\d{2}/.test(raw);
  if (hasTime) return parsed.getTime() < now.getTime();
  return nigeriaDay(parsed) < nigeriaDay(now);
}

export function formatPublicDate(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const parsed = new Date(raw);
  if (!Number.isFinite(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat('en-NG', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos',
  }).format(parsed);
}

export function opportunityKind(item: Record<string, unknown>): 'scholarship' | 'grant' | 'job' | 'internship' | 'fellowship' | 'remote' | 'competition' | null {
  const category = String(item.category ?? '').trim().toLowerCase();
  const title = String(item.title ?? '').trim().toLowerCase();
  const source = category || title;
  if (/\b(scholarships?|bursaries|bursary|funding)\b/.test(source)) return 'scholarship';
  if (/\b(grants?)\b/.test(source)) return 'grant';
  if (/\b(internships?|industrial training|siwes)\b/.test(source)) return 'internship';
  if (/\b(fellowships?)\b/.test(source)) return 'fellowship';
  if (/\b(competitions?|contests?)\b/.test(source)) return 'competition';
  if (/\b(remote jobs?|remote work)\b/.test(source) || (/\bremote\b/.test(title) && /\b(job|role|position|work)\b/.test(title))) return 'remote';
  if (/\b(jobs?|careers?|vacancies|vacancy|employment|recruitment)\b/.test(source)) return 'job';
  return null;
}

export function matchesUpdateCategory(item: Record<string, unknown>, filter: string): boolean {
  if (filter === 'All updates') return true;
  const category = String(item.category ?? '').trim().toLowerCase();
  const title = String(item.title ?? '').trim().toLowerCase();
  const source = category + ' ' + title;
  const isGenericCategory = !category || /^(update|general update)$/.test(category);
  if (filter === 'JAMB & Examinations') return /jamb|utme|examination|\bexam\b|post[- ]?utme|waec|neco|nabteb/.test(source);
  if (filter === 'Admissions') return /admission|screening|matriculation|acceptance/.test(source);
  if (filter === 'Scholarships') return /scholarship|grant|fellowship|bursary|funding/.test(source);
  if (filter === 'Universities & Institutions') return /universit|institution|polytechnic|college|school|campus|unilorin|fuoye|unilag|oou|esut|lasu|uniabuja|unical/.test(source);
  if (filter === 'Jobs & Internships') return /job|internship|career|vacanc|employment|trainee/.test(source);
  if (filter === 'Educational News') {
    if (/jamb|utme|post[- ]?utme/.test(title)) return false;
    if (/school updates|admission updates|scholarship|grant|fellowship|bursary|jobs|internship/.test(category)) return false;
    return /education|announcement|update|news|learning|student/.test(category) ||
      (isGenericCategory && /education|announcement|update|news|learning|student/.test(title));
  }
  return false;
}
