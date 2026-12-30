const HEADER_NAME_PATTERN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;

export function isHeaderName(name: string): boolean {
  return HEADER_NAME_PATTERN.test(name);
}

/**
 * The errors of a list of headers, by position. Upper and lower case count as the same name.
 * A name of `storedNames` that the list has no more often than before is no error.
 */
export function headerNameErrors(
  headerNames: readonly string[],
  storedNames: readonly string[] = [],
): Record<number, string> {
  const names = headerNames.map((name) => name.trim().toLowerCase());
  const isAsStored = (name: string) => {
    const [now, before] = [headerNames, storedNames].map(
      (all) => all.filter((other) => other === name).length,
    ) as [number, number];
    return now <= before;
  };
  return Object.fromEntries(
    names.flatMap((name, index) => {
      if (isAsStored(headerNames[index] ?? '')) return [];
      if (!name) return [[index, 'Enter a header name.']];
      if (!isHeaderName(name)) {
        return [[index, 'A header name has only letters, digits and hyphens.']];
      }
      return names.indexOf(name) < index ? [[index, 'This header is in the list already.']] : [];
    }),
  );
}
