import type { DistributionSummary } from '../networking/networking-types';
import type { WebAddressSummary } from './web-addresses-types';

export const WEB_ADDRESS_DOMAIN = 'amazonlightsail.com';
const MAX_NAME_LENGTH = 39;
const PART_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
/** Internationalized names begin like this, and Lightsail doesn't take them. */
const RESERVED_PREFIX = 'xn--';

export const WEB_ADDRESS_NAME_RULES = `One or two labels. Maximum of ${MAX_NAME_LENGTH} characters. Each label can use lowercase letters, numbers, and hyphens. Use a dot (.) to separate labels (e.g. api.example).`;
export const CHILD_NAME_RULES = `One label with lowercase letters, numbers, and hyphens. Maximum of ${MAX_NAME_LENGTH} characters together with the parent.`;

export function toWebAddress(name: string): string {
  return `${name}.${WEB_ADDRESS_DOMAIN}`;
}

/** Null for a name that Lightsail takes: "mysite" or "blog.mysite". */
export function webAddressNameError(name: string): string | null {
  if (!name) return 'Enter a web address name.';
  if (name.length > MAX_NAME_LENGTH) {
    return `Use at most ${MAX_NAME_LENGTH} characters, with the period.`;
  }
  const parts = name.split('.');
  if (parts.length > 2) return 'Use at most one period, such as blog.mysite.';
  if (!parts.every((part) => PART_PATTERN.test(part))) {
    return 'Use lower-case letters, numbers and hyphens. Start and end each part with a letter or number.';
  }
  return parts.some((part) => part.startsWith(RESERVED_PREFIX))
    ? `A part of the name can't start with ${RESERVED_PREFIX}.`
    : null;
}

export interface NewWebAddressName {
  /** "mysite", or "blog.mysite" for a child. */
  name: string;
  error: string | null;
}

/** The name of a new web address: a child is typed without its parent. */
export function newWebAddressName(typedName: string, parentName?: string): NewWebAddressName {
  const ownName = typedName.trim();
  if (!parentName) return { name: ownName, error: webAddressNameError(ownName) };
  const name = ownName && `${ownName}.${parentName}`;
  return {
    name,
    error: ownName.includes('.')
      ? 'Leave out the period: a child has one part.'
      : webAddressNameError(name),
  };
}

/** Why a web address can't be attached to a distribution; null when it can. */
export function attachmentBlocker(distribution: DistributionSummary): string | null {
  if (distribution.webAddress) {
    return `It has the web address ${toWebAddress(distribution.webAddress.name)}.`;
  }
  if (distribution.certificateName) {
    return `It uses the custom domains of the certificate ${distribution.certificateName}.`;
  }
  return distribution.status === 'Deployed' ? null : 'It is not deployed yet.';
}

export interface WebAddressBlockers {
  attach: string | null;
  detach: string | null;
  transfer: string | null;
  delete: string | null;
}

/** Why an action is off for a web address; null when it can be used. */
export function webAddressBlockers({ state }: WebAddressSummary): WebAddressBlockers {
  const notAttached = state === 'ATTACHED' ? null : 'It is not attached to a resource.';
  return {
    attach: state === 'UNATTACHED' ? null : 'Only an unattached web address can be attached.',
    detach: notAttached,
    transfer: notAttached,
    delete:
      state === 'UNATTACHED' || state === 'CREATE_FAILED'
        ? null
        : 'Detach the web address before you delete it.',
  };
}
