/** ACM's own limits for the names of a request. */
export const MAX_DOMAIN_NAMES = 100;
const MAX_COMMON_NAME_LENGTH = 64;
const MAX_DOMAIN_NAME_LENGTH = 253;
/** At least two labels, and "*" only as the whole first one. */
const DOMAIN_NAME_PATTERN =
  /^(\*\.)?(((?!-)[A-Za-z0-9-]{0,62}[A-Za-z0-9])\.)+((?!-)[A-Za-z0-9-]{1,62}[A-Za-z0-9])$/;
const NON_ASCII_PATTERN = /[^\x20-\x7e]/;

function domainNameError(name: string, isFirst: boolean): string | undefined {
  if (name === '') return 'Enter a domain name.';
  if (name.length > MAX_DOMAIN_NAME_LENGTH || !DOMAIN_NAME_PATTERN.test(name)) {
    return NON_ASCII_PATTERN.test(name)
      ? 'Enter the name in Punycode, such as xn--bcher-kva.example.com for bücher.example.com.'
      : 'Enter a fully qualified domain name such as www.example.com, or *.example.com for every name below example.com.';
  }
  if (isFirst && name.length > MAX_COMMON_NAME_LENGTH) {
    return `The first name can have up to ${MAX_COMMON_NAME_LENGTH} characters. Put a shorter one first.`;
  }
  return undefined;
}

/** One entry per name, undefined for a valid one. Names are compared as DNS does, without case. */
export function validateDomainNames(names: readonly string[]): Array<string | undefined> {
  const trimmed = names.map((name) => name.trim());
  return trimmed.map((name, index) => {
    const error = domainNameError(name, index === 0);
    if (error) return error;
    const isRepeated = trimmed
      .slice(0, index)
      .some((other) => other.toLowerCase() === name.toLowerCase());
    return isRepeated ? 'This name is already in the list.' : undefined;
  });
}
