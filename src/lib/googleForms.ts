export function normalizeGoogleFormsUrl(value: string): string | null {
  const trimmedValue = value.trim();
  if (!trimmedValue) return null;

  try {
    const url = new URL(trimmedValue);
    const isShortFormUrl = url.hostname === 'forms.gle';
    const isLongFormUrl = url.hostname === 'docs.google.com' && url.pathname.startsWith('/forms/');
    if (url.protocol !== 'https:' || (!isShortFormUrl && !isLongFormUrl)) return null;
    return url.toString();
  } catch {
    return null;
  }
}
