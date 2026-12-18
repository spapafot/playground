import type { TransformerProcessor } from './log-settings-types';

/** The parsers a transformer can start with, as the service lists them. */
export const FIRST_PROCESSORS = [
  'parseJSON',
  'grok',
  'csv',
  'parseKeyValue',
  'parseCloudfront',
  'parseCloudfrontOCSF',
  'parseLambda',
  'parsePostgres',
  'parseRDS',
  'parseRoute53',
  'parseSyslog',
  'parseVPC',
  'parseWAF',
  'parseToOCSF',
] as const;

export const MAX_PROCESSORS = 20;
export const STARTER_PROCESSORS = '[\n  { "parseJSON": {} }\n]';

export type ParsedProcessors =
  | { processors: TransformerProcessor[]; error?: undefined }
  | { processors?: undefined; error: string };

function isProcessor(value: unknown): value is TransformerProcessor {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1
  );
}

/** The editor's text as processors, or the reason it can't be. */
export function parseProcessors(text: string): ParsedProcessors {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: 'Enter valid JSON: an array of processors.' };
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { error: 'Enter an array with at least one processor.' };
  }
  if (parsed.length > MAX_PROCESSORS) {
    return { error: `A transformer can have up to ${MAX_PROCESSORS} processors.` };
  }
  if (!parsed.every(isProcessor)) {
    return {
      error: 'Each processor is an object with one key, its name, such as { "parseJSON": {} }.',
    };
  }
  return { processors: parsed };
}

export function processorName(processor: TransformerProcessor): string {
  return Object.keys(processor)[0] ?? '';
}

export function processorSettings(processor: TransformerProcessor): string {
  const settings = processor[processorName(processor)];
  const text = JSON.stringify(settings ?? {});
  return text === '{}' ? '-' : text;
}
