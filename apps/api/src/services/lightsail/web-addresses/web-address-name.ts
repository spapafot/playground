import { z } from 'zod';

const MAX_WEB_ADDRESS_NAME_LENGTH = 39;
/** The API calls a web address a subdomain: "mysite" for mysite.amazonlightsail.com. */
const WEB_ADDRESS_DOMAIN = 'amazonlightsail.com';
const LABEL = '(?!xn--)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?';
const WEB_ADDRESS_NAME_PATTERN = new RegExp(`^${LABEL}(?:\\.${LABEL})?$`);

export function toWebAddress(name: string): string {
  return `${name}.${WEB_ADDRESS_DOMAIN}`;
}

/** One or two parts, such as mysite or blog.mysite, without amazonlightsail.com. */
export const webAddressNameSchema = z
  .string()
  .trim()
  .max(MAX_WEB_ADDRESS_NAME_LENGTH)
  .regex(
    WEB_ADDRESS_NAME_PATTERN,
    'Use one or two parts separated by a period, each with lower-case letters, numbers and hyphens',
  );
