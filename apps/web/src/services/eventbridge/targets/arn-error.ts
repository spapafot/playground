const ARN_START = 'arn:';

/** The form error of a required ARN field, or undefined when the value can be sent. */
export function arnError(value: string, emptyText: string): string | undefined {
  const arn = value.trim();
  if (!arn) return emptyText;
  return arn.startsWith(ARN_START) ? undefined : 'Enter an ARN that starts with "arn:".';
}
