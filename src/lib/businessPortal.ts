export function normalizeSafeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/[\s<>"'`]/.test(trimmed)) return '';

  // Block dangerous schemes explicitly before prepending https://
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    if (!/^https?:\/\//i.test(trimmed)) {
      return '';
    }
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

export function extractDisplayDomain(raw: string): string {
  const normalized = normalizeSafeHttpUrl(raw);
  if (!normalized) {
    return raw
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .slice(0, 100);
  }
  try {
    const parsed = new URL(normalized);
    return parsed.hostname.replace(/^www\./i, '').slice(0, 100);
  } catch {
    return '';
  }
}

export function parseShowcaseHighlights(raw: string | string[] | undefined): string[] {
  if (!raw) return [];
  const list = Array.isArray(raw)
    ? raw
    : raw
        .split(/\r?\n|;/)
        .map((item) => item.replace(/^[-•*]\s*/, '').trim());
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    const clean = item.trim().slice(0, 140);
    if (clean.length >= 2 && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      result.push(clean);
      if (result.length >= 6) break;
    }
  }
  return result;
}

export function validatePortalLoginCredentials(input: {
  email: string;
  password: string;
  confirmPassword?: string;
}): { ok: true; email: string; password: string } | { ok: false; error: string } {
  const email = input.email.trim().toLowerCase().slice(0, 160);
  const password = input.password;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Enter a valid portal login email address.' };
  }
  if (!password || password.length < 8) {
    return { ok: false, error: 'Portal password must be at least 8 characters.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Portal password must be 128 characters or fewer.' };
  }
  if (typeof input.confirmPassword === 'string' && password !== input.confirmPassword) {
    return { ok: false, error: 'Portal passwords do not match.' };
  }
  return { ok: true, email, password };
}
