const NAME_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;

export const CONFIGURATION_NAME_CONSTRAINT =
  'Up to 64 characters. Valid characters are a-z, A-Z, 0-9, period (.), underscore (_) and ' +
  'hyphen (-).';

/** The name rule of Intelligent-Tiering, metrics, analytics and inventory configurations. */
export function getConfigurationNameError(name: string, takenNames: string[]): string | undefined {
  if (!name) return 'Enter a name.';
  if (!NAME_PATTERN.test(name))
    return 'The name has characters that are not valid, or is too long.';
  return takenNames.includes(name) ? `A configuration named "${name}" already exists.` : undefined;
}
