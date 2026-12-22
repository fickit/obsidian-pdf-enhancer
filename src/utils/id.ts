const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/**
 * Generates a short, block-ID-safe highlight identifier like "hl-k8m2p9x1".
 * Compatible with Obsidian native block IDs (^hl-xxxxxxxx).
 */
export function generateHighlightId(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (let i = 0; i < length; i++) {
    suffix += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `hl-${suffix}`;
}
