type ImageCriteria = Record<string, unknown>[];

type ParsedCriteria =
  { imageCriteria: ImageCriteria; error: null } | { imageCriteria: null; error: string };

const SHAPE_ERROR = 'Enter an object with an ImageCriteria list, as in the example.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The JSON that EC2 documents for the criteria: an object with the list in ImageCriteria. */
export function formatImageCriteria(imageCriteria: ImageCriteria): string {
  return JSON.stringify({ ImageCriteria: imageCriteria }, null, 2);
}

/** Checks the outer shape; the API names what is wrong inside a criterion. */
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
  return criteria.every(isRecord)
    ? { imageCriteria: criteria, error: null }
    : { imageCriteria: null, error: SHAPE_ERROR };
}
