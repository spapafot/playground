const HEADER_NAME_PATTERN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;

export function isHeaderName(name: string): boolean {
  return HEADER_NAME_PATTERN.test(name);
}

/** The errors of a list of headers, by position. Upper and lower case count as the same name. */
export function headerNameErrors(headerNames: readonly string[]): Record<number, string> {
  const names = headerNames.map((name) => name.trim().toLowerCase());
  return Object.fromEntries(
    names.flatMap((name, index) => {
      if (!name) return [[index, 'Enter a header name.']];
      if (!isHeaderName(name)) {
        return [[index, 'A header name has only letters, digits and hyphens.']];
      }
      return names.indexOf(name) < index ? [[index, 'This header is in the list already.']] : [];
    }),
  );
}
