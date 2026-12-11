/**
 * Default system profile avatar (classic WhatsApp-style neutral human silhouette)
 * Used whenever an employee has not uploaded their own profile photo.
 * Zero AI generation, zero external image requests, works offline & online.
 */

const DEFAULT_AVATAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="Foto Profil Default"><rect width="128" height="128" fill="#DFE5E7"/><circle cx="64" cy="45" r="22" fill="#FFFFFF"/><path d="M22 128c0-23.2 18.8-42 42-42s42 18.8 42 42H22z" fill="#FFFFFF"/></svg>`;

export const DEFAULT_PROFILE_AVATAR = `data:image/svg+xml;utf8,${encodeURIComponent(DEFAULT_AVATAR_SVG)}`;

/**
 * Checks if a stored photo URL is empty, already the default SVG, or a legacy random template photo.
 */
export function normalizeProfilePhoto(foto?: string | null): string {
  if (!foto) return '';
  const trimmed = foto.trim();
  if (!trimmed) return '';
  if (trimmed === DEFAULT_PROFILE_AVATAR) return '';
  // Strip legacy random Unsplash template avatars so every account without a custom photo uses the system default
  if (trimmed.startsWith('https://images.unsplash.com/')) return '';
  return trimmed;
}

/**
 * Returns the user's uploaded profile photo or falls back to the classic system default avatar.
 */
export function getProfileAvatar(foto?: string | null): string {
  const normalized = normalizeProfilePhoto(foto);
  return normalized || DEFAULT_PROFILE_AVATAR;
}

/**
 * Returns true if the user has a custom uploaded profile photo (not the default silhouette).
 */
export function hasCustomProfilePhoto(foto?: string | null): boolean {
  return Boolean(normalizeProfilePhoto(foto));
}
