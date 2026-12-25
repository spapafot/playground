/** What the example code is filled in with. A value that is missing is a placeholder in "<>". */
export interface GuideValues {
  issuer: string;
  signingKeysUrl: string;
  domainUrl: string;
  clientId: string;
  returnUrl: string;
  signOutUrl: string;
  scopes: string[];
  /** The CA certificate of the emulator on this computer. Its path can have spaces. */
  caCertificatePath: string;
  emulatorPort: string;
}

export interface GuideStep {
  title: string;
  text?: string;
  code?: string;
}

export interface GuidePlatform {
  id: string;
  label: string;
  description: string;
  steps: (values: GuideValues) => GuideStep[];
  /** What is different from AWS when the example runs against the emulator. */
  emulatorNote?: (values: GuideValues) => string;
}

/** A string literal in the style of JavaScript code. */
export function singleQuoted(value: string): string {
  return `'${value.replace(/[\\']/g, '\\$&')}'`;
}

/** An argument of a Bash command. */
export function shellQuoted(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/** A string literal that Python, Java, Kotlin, Swift and YAML all read. */
export function literal(value: string): string {
  return JSON.stringify(value);
}
