interface CronField {
  label: string;
  min: number;
  max: number;
  /** The first name stands for min. */
  names?: readonly string[];
}

/** The five fields of a scheduled action, in the format of the Unix crontab. */
const CRON_FIELDS: readonly CronField[] = [
  { label: 'minute', min: 0, max: 59 },
  { label: 'hour', min: 0, max: 23 },
  { label: 'day of month', min: 1, max: 31 },
  {
    label: 'month',
    min: 1,
    max: 12,
    names: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
  },
  // Both 0 and 7 are Sunday
  {
    label: 'day of week',
    min: 0,
    max: 7,
    names: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
  },
];

const FIELD_COUNT_ERROR =
  'Enter five fields with spaces between them: minute, hour, day of month, month and day of week.';
/** "*", "?", a value or a range, each with an optional step. */
const ITEM_PATTERN = /^(?:[*?]|([A-Za-z0-9]+)(?:-([A-Za-z0-9]+))?)(?:\/(\d+))?$/;

function toFieldValue(text: string, { min, max, names }: CronField): number | null {
  const nameIndex = names?.indexOf(text.toUpperCase()) ?? -1;
  if (nameIndex >= 0) return min + nameIndex;
  const value = /^\d+$/.test(text) ? Number(text) : Number.NaN;
  return value >= min && value <= max ? value : null;
}

function isItemValid(item: string, field: CronField): boolean {
  const match = ITEM_PATTERN.exec(item);
  if (!match) return false;
  const [, first, last, step] = match;
  if (step !== undefined && (Number(step) < 1 || Number(step) > field.max)) return false;
  if (first === undefined) return true;
  const start = toFieldValue(first, field);
  const end = last === undefined ? start : toFieldValue(last, field);
  return start !== null && end !== null && start <= end;
}

/** What is wrong with a cron expression, or undefined when EC2 Auto Scaling accepts it. */
export function cronExpressionError(expression: string): string | undefined {
  const texts = expression.trim().split(/\s+/);
  if (texts.length !== CRON_FIELDS.length) return FIELD_COUNT_ERROR;
  for (const [index, field] of CRON_FIELDS.entries()) {
    const text = texts[index] ?? '';
    if (!text.split(',').every((item) => isItemValid(item, field))) {
      const names = field.names ? ` or ${field.names[0]}-${field.names.at(-1)}` : '';
      return `"${text}" is not a valid ${field.label}. Use ${field.min}-${field.max}${names}.`;
    }
  }
  return undefined;
}
