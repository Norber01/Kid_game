/**
 * Learners' own photos on their web pages: small JPEG/PNG/WebP data URLs,
 * shrunk in the browser. Never links to other websites.
 */
export const MAX_SITE_PHOTOS = 3;
export const MAX_SITE_PHOTO_CHARS = 60_000;

const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export function isSitePhoto(v: unknown): v is string {
  return typeof v === 'string' && v.length <= MAX_SITE_PHOTO_CHARS && PHOTO.test(v);
}

/** Returns an error message, or null when every photo on the page is allowed. */
export function checkSitePhotos(data: unknown): string | null {
  const sections = (data as { sections?: unknown } | null)?.sections;
  if (!Array.isArray(sections)) return null;
  let n = 0;
  for (const s of sections) {
    const photo = (s as { photo?: unknown } | null)?.photo;
    if (photo === undefined || photo === null) continue;
    if (!isSitePhoto(photo)) return 'Photos must be small pictures from your gallery.';
    n++;
  }
  return n > MAX_SITE_PHOTOS ? `Up to ${MAX_SITE_PHOTOS} photos per page.` : null;
}
