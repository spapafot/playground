/** The first "<prefix><n>" that no resource uses, as the names that the console suggests. */
export function firstFreeName(prefix: string, existingNames: readonly string[]): string {
  const taken = new Set(existingNames);
  let number = 1;
  while (taken.has(`${prefix}${number}`)) number += 1;
  return `${prefix}${number}`;
}
