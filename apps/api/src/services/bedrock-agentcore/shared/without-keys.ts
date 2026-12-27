/**
 * The members of a Get answer that its Update call takes again, which is all of them except
 * `readOnlyKeys`. An update that replaces the whole resource starts from this, so a setting that
 * Playground does not know, or that a later release adds, stays as it is.
 */
export function withoutKeys<Source extends object, Key extends keyof Source>(
  source: Source,
  readOnlyKeys: readonly Key[],
): Omit<Source, Key> {
  const isReadOnly = (key: string) => (readOnlyKeys as readonly PropertyKey[]).includes(key);
  return Object.fromEntries(Object.entries(source).filter(([key]) => !isReadOnly(key))) as Omit<
    Source,
    Key
  >;
}
