const STORAGE_KEY = 'playground.ec2.recentImages';
const MAX_RECENT_IMAGES = 8;

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

/** The AMIs of the last launches, newest first. Storage can be blocked or hold stale data. */
export function readRecentImageIds(): string[] {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return isStringArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Called after a successful launch, which is what the console's Recents tab lists. */
export function recordRecentImage(imageId: string): void {
  const others = readRecentImageIds().filter((id) => id !== imageId);
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([imageId, ...others].slice(0, MAX_RECENT_IMAGES)),
    );
  } catch {
    // Recents is a convenience; the form works without storage.
  }
}
