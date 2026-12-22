const CLOUDSCAPE_WARNING = '[AwsUi]';
const warnings: string[] = [];

/**
 * Collects the warnings Cloudscape prints for wrong props. Only development builds have them, so
 * the packaged console never shows one. Cloudscape prints each warning once per test file.
 */
export function watchCloudscapeWarnings(): void {
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    const message = String(args[0]);
    if (message.startsWith(CLOUDSCAPE_WARNING)) warnings.push(message);
    originalWarn(...args);
  };
}

/** The warnings since the last call, which it forgets. */
export function takeCloudscapeWarnings(): string[] {
  return warnings.splice(0);
}

export function assertNoCloudscapeWarnings(messages: string[]): void {
  if (messages.length === 0) return;
  throw new Error(`Cloudscape refused how a component is used:\n${messages.join('\n')}`);
}
