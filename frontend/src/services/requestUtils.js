/** Helpers shared by the services to build query params and request bodies. */

/** Drops empty values so the URL only carries the filters that are set. */
export function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params)
      .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])
      .filter(([, value]) => value !== undefined && value !== null && value !== ''),
  );
}

/** True for a file chosen in an <input type="file"> (File extends Blob). */
export function isFile(value) {
  return typeof Blob !== 'undefined' && value instanceof Blob;
}

/**
 * Returns FormData when the payload carries a file (multipart upload) and a
 * plain object otherwise (sent as JSON). Undefined and null values are skipped;
 * a non-file "image" (for example the current image URL) is never sent back.
 */
export function toRequestBody(payload, fileField = 'image') {
  const entries = Object.entries(payload).filter(([key, value]) => {
    if (value === undefined || value === null) return false;
    return key !== fileField || isFile(value);
  });

  if (!entries.some(([, value]) => isFile(value))) {
    return Object.fromEntries(entries);
  }

  const formData = new FormData();
  for (const [key, value] of entries) {
    formData.append(key, isFile(value) ? value : String(value));
  }
  return formData;
}
