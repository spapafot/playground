const NAME_PATTERN = /^[\w-]{1,128}$/;
const METRIC_NAME_PATTERN = /^[\w#:./-]{1,255}$/;
/** WAF takes no other characters, and no text shorter than this. */
const DESCRIPTION_PATTERN = /^[\w+=:#@/\-,.][\w+=:#@/\-,.\s]+[\w+=:#@/\-,.]$/;
const DESCRIPTION_LENGTH_MAX = 256;

export function findNameError(name: string): string | undefined {
  return NAME_PATTERN.test(name)
    ? undefined
    : 'Enter 1-128 characters. Valid characters are letters, numbers, hyphens (-) and underscores (_).';
}

export function findMetricNameError(metricName: string): string | undefined {
  return METRIC_NAME_PATTERN.test(metricName)
    ? undefined
    : 'Enter 1-255 characters. Valid characters are letters, numbers and # : . / - _';
}

export function findDescriptionError(description: string): string | undefined {
  const text = description.trim();
  if (text.length > DESCRIPTION_LENGTH_MAX) {
    return `The description can have up to ${DESCRIPTION_LENGTH_MAX} characters.`;
  }
  if (!text || DESCRIPTION_PATTERN.test(text)) return undefined;
  return 'Enter at least 3 characters. Valid characters are A-Z, a-z, 0-9, spaces and + = : # @ / - , . _';
}
