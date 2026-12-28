const SMALL_SCORE_FORMAT = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });
/** What two decimals can still show. */
const SMALLEST_TWO_DECIMAL_SCORE = 0.01;

/** "0.25", and "0.000219" for a score that two decimals would show as zero, as toxicity often is. */
export function formatScore(score: number | null): string {
  if (score === null) return 'Not scored';
  return score !== 0 && Math.abs(score) < SMALLEST_TWO_DECIMAL_SCORE
    ? SMALL_SCORE_FORMAT.format(score)
    : score.toFixed(2);
}
