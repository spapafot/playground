/**
 * The values with which an edit form compares what it checks, see errorsOfChanges: those of the
 * first opening. A field that was empty then counts as it is stored now. It can have been filled
 * elsewhere, and to empty it again is a change.
 */
export function storedValues<Values extends object>(firstOpened: Values, opened: Values): Values {
  const filled = Object.entries(firstOpened).filter(([, value]) => value !== '');
  return { ...opened, ...(Object.fromEntries(filled) as Partial<Values>) };
}
