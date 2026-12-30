import type { FunctionRuntime, FunctionSettings } from '../cloudfront-types';

const MAX_DESCRIPTION_LENGTH = 128;
const MAX_NAME_LENGTH = 64;
const NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

export const DEFAULT_RUNTIME: FunctionRuntime = 'cloudfront-js-2.0';
export const KEY_VALUE_STORE_RUNTIME: FunctionRuntime = 'cloudfront-js-2.0';

export const RUNTIMES: readonly { value: FunctionRuntime; description: string }[] = [
  {
    value: 'cloudfront-js-1.0',
    description: 'The legacy runtime version, which includes support for ECMAScript 5.1.',
  },
  {
    value: 'cloudfront-js-2.0',
    description:
      'This version supports JavaScript methods such as async/await. Note that if your function uses key value pairs, you must use this runtime version.',
  },
];

export interface FunctionErrors {
  name?: string;
  description?: string;
}

export function functionNameError(name: string): string | undefined {
  if (!name) return 'Enter a name for the function.';
  if (name.length > MAX_NAME_LENGTH || !NAME_PATTERN.test(name)) {
    return `Enter up to ${MAX_NAME_LENGTH} letters, numbers, hyphens and underscores.`;
  }
  return undefined;
}

export function descriptionError({ description }: FunctionSettings): string | undefined {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
    : undefined;
}
