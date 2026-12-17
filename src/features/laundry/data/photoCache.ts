// Photos fetched from GET /api/orders/:id/photo, kept in memory for this app run.
// A photo never changes after the order is created, so a cached copy is always current.
// Only the most recent few are kept: each one can be several hundred kB.
const MAX_PHOTOS = 12;
const cache = new Map<string, string>();

export function cachedPhoto(orderId: string): string | undefined {
  const uri = cache.get(orderId);
  if (uri !== undefined) { cache.delete(orderId); cache.set(orderId, uri); } // most recently used last
  return uri;
}

export function rememberPhoto(orderId: string, uri: string) {
  cache.delete(orderId);
  cache.set(orderId, uri);
  while (cache.size > MAX_PHOTOS) cache.delete(cache.keys().next().value!);
}

export function clearPhotoCache() { cache.clear(); }
