type ImageCriteria = Record<string, unknown>[];

type ParsedCriteria =
  { imageCriteria: ImageCriteria; error: null } | { imageCriteria: null; error: string };

const SHAPE_ERROR = 'Enter an object with an ImageCriteria list, as in the example.';

const CONDITION_NAMES = [
  'ImageProviders',
  'MarketplaceProductCodes',
  'ImageNames',
  'CreationDateCondition',
  'DeprecationTimeCondition',
  'ImageWatermarks',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The JSON that EC2 documents for the criteria: an object with the list in ImageCriteria. */
export function formatImageCriteria(imageCriteria: ImageCriteria): string {
  return JSON.stringify({ ImageCriteria: imageCriteria }, null, 2);
}

function isEmpty(value: unknown): boolean {
  if (Array.isArray(value)) return value.length === 0 || value.some(isEmpty);
  return isRecord(value) && Object.keys(value).length === 0;
}

/** The mistakes that EC2 would accept with success, without storing what was meant. */
function criterionError(criterion: Record<string, unknown>, index: number): string | null {
  const label = `Criterion ${index + 1}`;
  const names = Object.keys(criterion);
  if (names.length === 0) return `${label} has no conditions.`;
  const unknownName = names.find((name) => !CONDITION_NAMES.includes(name));
  if (unknownName !== undefined) {
    return `${label}: EC2 has no condition "${unknownName}". The conditions are ${CONDITION_NAMES.join(', ')}.`;
  }
  const emptyName = names.find((name) => isEmpty(criterion[name]));
  if (emptyName !== undefined) {
    return `${label}: ${emptyName} is empty. Enter at least one value, or leave the condition out.`;
  }
  return null;
}

/** Checks the shape and the conditions; the API names what is wrong with a value. */
export function parseImageCriteria(text: string): ParsedCriteria {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { imageCriteria: null, error: `Invalid JSON: ${reason}` };
  }
  if (!isRecord(value) || !Array.isArray(value.ImageCriteria)) {
    return { imageCriteria: null, error: SHAPE_ERROR };
  }
  const criteria: unknown[] = value.ImageCriteria;
  if (!criteria.every(isRecord)) return { imageCriteria: null, error: SHAPE_ERROR };
  const error = criteria.map(criterionError).find((message) => message !== null);
  return error ? { imageCriteria: null, error } : { imageCriteria: criteria, error: null };
}
