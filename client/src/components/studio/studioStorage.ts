export interface SavedStudioEntry {
  slug: string;
  editToken: string;
  partner1Name: string;
  partner2Name: string;
  updatedAt: string;
}

const STORAGE_KEY = 'lumiere_recent_studios_v1';
const MAX_ENTRIES = 8;

export function getRecentStudios(): SavedStudioEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedStudioEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.slug === 'string' &&
        typeof item.editToken === 'string',
    );
  } catch {
    return [];
  }
}

export function saveRecentStudio(entry: SavedStudioEntry, previousSlug?: string): void {
  try {
    const existing = getRecentStudios().filter(
      (item) => item.slug !== entry.slug && (!previousSlug || item.slug !== previousSlug),
    );
    const next = [entry, ...existing].slice(0, MAX_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function removeRecentStudio(slug: string): void {
  try {
    const next = getRecentStudios().filter((item) => item.slug !== slug);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Parses either a full edit URL (e.g. https://.../studio/elena-marcus?token=abc)
 * or a relative path (/studio/elena-marcus?token=abc) into { slug, token }.
 */
export function parseStudioEditLink(input: string): { slug: string; token: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://placeholder.local${trimmed.startsWith('/') ? '' : '/'}${trimmed}`,
    );
    const match = url.pathname.match(/\/studio\/([^/?#]+)/i);
    const token = url.searchParams.get('token')?.trim() ?? '';
    if (match && match[1] && token) {
      return {
        slug: decodeURIComponent(match[1]).trim().toLowerCase(),
        token,
      };
    }
  } catch {
    return null;
  }

  return null;
}
