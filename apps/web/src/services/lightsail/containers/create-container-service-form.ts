import type { ContainerPower } from '../lightsail-types';
import { DEFAULT_POWER, isPowerName, sortPowers } from './containers-format';
import type { ContainerPowerName } from './containers-types';
import { DNS_LABEL_ERROR } from './deployment-form';

const MAX_SERVICE_NAME_LENGTH = 63;
const DNS_LABEL_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const DEFAULT_NAME_BASE = 'container-service-';

/** "container-service-1", or the first number not taken yet. */
export function nextServiceName(existingNames: readonly string[]): string {
  const taken = new Set(existingNames);
  let number = 1;
  while (taken.has(`${DEFAULT_NAME_BASE}${number}`)) number += 1;
  return `${DEFAULT_NAME_BASE}${number}`;
}

/** The captured default (Micro), or the smallest power when the catalog has no Micro. */
export function defaultPowerName(powers: readonly ContainerPower[]): ContainerPowerName {
  if (powers.some((power) => power.name === DEFAULT_POWER)) return DEFAULT_POWER;
  const smallest = sortPowers(powers).find((power) => isPowerName(power.name));
  return smallest && isPowerName(smallest.name) ? smallest.name : DEFAULT_POWER;
}

/** AWS's rule for service names; the emulator also takes upper case and underscores. */
export function serviceNameError(
  name: string,
  existingNames: readonly string[],
): string | undefined {
  if (!name) return 'Enter a name for your container service.';
  if (name.length > MAX_SERVICE_NAME_LENGTH) {
    return `Use 1 to ${MAX_SERVICE_NAME_LENGTH} characters.`;
  }
  if (!DNS_LABEL_PATTERN.test(name)) return DNS_LABEL_ERROR;
  if (existingNames.includes(name)) return `A container service named ${name} already exists.`;
  return undefined;
}
