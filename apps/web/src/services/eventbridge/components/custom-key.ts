/** "Customize encryption settings" ticked without a key would quietly keep the AWS owned key. */
export function customKeyError(usesCustomKey: boolean, key: string): string | undefined {
  return usesCustomKey && !key.trim()
    ? 'Choose a key, or clear "Customize encryption settings (advanced)".'
    : undefined;
}
