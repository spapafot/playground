import { EMPTY_VALUE } from '../../../config';
import type { VectorIndex, VectorSearchInput } from '../dynamodb-types';

export const DEFAULT_TOP_K = 10;
export const MAX_TOP_K = 100;

export interface VectorSearchDraft {
  indexName: string;
  /** A JSON array of numbers, such as [0.1, 0.2, 0.3]. */
  vector: string;
  topK: string;
}

export interface VectorSearchErrors {
  vector?: string;
  topK?: string;
}

/** The numbers of the typed vector, or an error message. */
export function parseVector(text: string, dimensions: number): number[] | string {
  if (!text.trim()) {
    return 'Enter the search vector.';
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return 'Enter the vector as a JSON array of numbers, such as [0.1, 0.2, 0.3].';
  }
  if (
    !Array.isArray(parsed) ||
    !parsed.every((value) => typeof value === 'number' && Number.isFinite(value))
  ) {
    return 'Enter the vector as a JSON array of numbers, such as [0.1, 0.2, 0.3].';
  }
  return parsed.length === dimensions
    ? parsed
    : `The index has ${dimensions} dimensions. The vector has ${parsed.length} numbers.`;
}

function validateTopK(text: string): string | undefined {
  const trimmed = text.trim();
  const topK = Number(trimmed);
  return /^\d+$/.test(trimmed) && topK >= 1 && topK <= MAX_TOP_K
    ? undefined
    : `Enter a whole number from 1 to ${MAX_TOP_K}.`;
}

export function validateVectorSearch(
  draft: VectorSearchDraft,
  index: VectorIndex | undefined,
): VectorSearchErrors {
  const vector = index ? parseVector(draft.vector, index.dimensions) : undefined;
  return {
    vector: typeof vector === 'string' ? vector : undefined,
    topK: validateTopK(draft.topK),
  };
}

export function toVectorSearchInput(draft: VectorSearchDraft): VectorSearchInput {
  return {
    indexName: draft.indexName,
    vector: JSON.parse(draft.vector) as number[],
    topK: Number(draft.topK.trim()),
  };
}

// Four significant digits tell results apart without the float's noise (0.14142136361300808)
const SCORE_SIGNIFICANT_DIGITS = 4;

export function formatScore(score: number | null): string {
  return score === null ? EMPTY_VALUE : String(Number(score.toPrecision(SCORE_SIGNIFICANT_DIGITS)));
}
