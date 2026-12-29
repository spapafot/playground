const PUBLIC_NAME_PREFIX = '/aws/';
const PUBLIC_SERVICE_ROOT = '/aws/service';

/**
 * The services that the emulator has public parameters of. Its API has no list of them, and the
 * live test compares this one with every public parameter.
 */
export const PUBLIC_PARAMETER_SERVICES = [
  'ami-amazon-linux-latest',
  'ami-windows-latest',
  'aws-cloudextensions',
  'aws-parameters-and-secrets-lambda-extension',
  'bottlerocket',
  'canonical',
  'debian',
  'ecs',
  'eks',
  'global-infrastructure',
  'pcs',
] as const;

export type PublicParameterService = (typeof PUBLIC_PARAMETER_SERVICES)[number];

export function publicServicePath(service: PublicParameterService): string {
  return `${PUBLIC_SERVICE_ROOT}/${service}`;
}

/** AWS owns these, and no name of a user's parameter can begin like them. */
export function isPublicParameter(name: string): boolean {
  return name.startsWith(PUBLIC_NAME_PREFIX);
}

/**
 * The name under which AWS stores a parameter: a single level loses its leading slash, so /key and
 * key are the same parameter.
 */
export function storedName(name: string): string {
  return name.lastIndexOf('/') === 0 ? name.slice(1) : name;
}
