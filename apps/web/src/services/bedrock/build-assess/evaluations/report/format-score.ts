const SCORE_FORMAT = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });

/** Significant digits, because a toxicity score is often far below 0.01. */
export function formatScore(score: number | null): string {
  return score === null ? 'Not scored' : SCORE_FORMAT.format(score);
}
