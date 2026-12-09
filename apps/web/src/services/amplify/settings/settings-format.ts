const MISSING = '-';

/** "12/8/2026, 9:21:19 PM": the console's General settings dates, in local time. */
export function formatSettingsDate(value: string | null): string {
  if (!value) {
    return MISSING;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? MISSING : date.toLocaleString('en-US');
}

const APP_NAME_MAX_LENGTH = 255;
const HTTPS_URL = /^https:\/\/\S+$/;
const REPOSITORY_MAX_LENGTH = 1000;
/** A host label: what the API takes as a branch's URL prefix. */
const URL_PREFIX_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

export function appNameError(name: string): string | undefined {
  const trimmed = name.trim();
  if (trimmed === '') {
    return 'Required';
  }
  return trimmed.length > APP_NAME_MAX_LENGTH
    ? `Enter at most ${APP_NAME_MAX_LENGTH} characters.`
    : undefined;
}

export function repositoryError(url: string): string | undefined {
  const trimmed = url.trim();
  if (trimmed === '') {
    return 'Required';
  }
  if (trimmed.length > REPOSITORY_MAX_LENGTH || !HTTPS_URL.test(trimmed)) {
    return 'Enter an https:// repository URL.';
  }
  return undefined;
}

export function urlPrefixError(prefix: string): string | undefined {
  if (prefix === '') {
    return 'Required';
  }
  return URL_PREFIX_PATTERN.test(prefix)
    ? undefined
    : 'Use 1 to 63 letters, digits and hyphens, starting and ending with a letter or digit.';
}
