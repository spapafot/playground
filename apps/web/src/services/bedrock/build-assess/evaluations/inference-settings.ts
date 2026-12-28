export interface InferenceSettings {
  maxTokens?: number;
  stopSequences?: string[];
  temperature?: number;
  topP?: number;
}

const isNumber = (value: unknown) => typeof value === 'number';
const isTextList = (value: unknown) =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

const SETTING_CHECKS: Record<keyof InferenceSettings, (value: unknown) => boolean> = {
  maxTokens: isNumber,
  stopSequences: isTextList,
  temperature: isNumber,
  topP: isNumber,
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInferenceSettings(value: unknown): value is InferenceSettings {
  return (
    isObject(value) &&
    Object.entries(value).every(
      ([name, setting]) =>
        Object.hasOwn(SETTING_CHECKS, name) &&
        SETTING_CHECKS[name as keyof InferenceSettings](setting),
    )
  );
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Reads '{"inferenceConfig":{"maxTokens":512}}'. Null for anything else, because Bedrock takes any
 * JSON here: fields of one model's own, or settings under other names.
 */
export function parseInferenceSettings(inferenceParams: string): InferenceSettings | null {
  const params = parseJson(inferenceParams);
  if (!isObject(params) || Object.keys(params).length !== 1) return null;
  return isInferenceSettings(params.inferenceConfig) ? params.inferenceConfig : null;
}

/** The JSON with line breaks; a text that is no JSON stays as it is. */
export function formatInferenceParams(inferenceParams: string): string {
  const params = parseJson(inferenceParams);
  return params === undefined ? inferenceParams : JSON.stringify(params, null, 2);
}
