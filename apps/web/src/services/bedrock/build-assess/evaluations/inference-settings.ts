export interface InferenceSettings {
  maxTokens?: number;
  stopSequences?: string[];
  temperature?: number;
  topP?: number;
}

/**
 * Reads '{"inferenceConfig":{"maxTokens":512}}'. Null for the parameters of one model's own format,
 * which have other names.
 */
export function parseInferenceSettings(inferenceParams: string): InferenceSettings | null {
  try {
    const params = JSON.parse(inferenceParams) as { inferenceConfig?: InferenceSettings } | null;
    return params?.inferenceConfig ?? null;
  } catch {
    return null;
  }
}
