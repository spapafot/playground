import { alignCidr, CIDR_FORMAT_ERROR, formatIpv4Cidr, parseIpv4Cidr } from '../components/cidr';

export const MAX_STATIC_PREFIXES = 50;

/** EC2 clears the host bits, so 10.0.1.5/16 is saved as 10.0.0.0/16. */
function normalizePrefix(text: string): string | null {
  const cidr = parseIpv4Cidr(text);
  return cidr && formatIpv4Cidr(alignCidr(cidr));
}

export function validateStaticPrefixes(
  prefixes: readonly string[],
): ReadonlyArray<string | undefined> {
  const blocks = prefixes.map(normalizePrefix);
  return blocks.map((block, index) => {
    if (block === null) return CIDR_FORMAT_ERROR;
    return blocks.indexOf(block) < index ? 'This prefix is already in the list.' : undefined;
  });
}

/** Null while a prefix is invalid. */
export function toStaticRoutes(prefixes: readonly string[]): string[] | null {
  if (validateStaticPrefixes(prefixes).some(Boolean)) return null;
  return prefixes.map(normalizePrefix).filter((block) => block !== null);
}
