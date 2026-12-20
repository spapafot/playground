import type { ManagedDataIdentifier } from './log-settings-types';

/** The console's names for the managed data identifiers Playground offers. */
export const DATA_IDENTIFIER_LABELS: Record<string, string> = {
  EmailAddress: 'Email address',
  IpAddress: 'IP address',
  CreditCardNumber: 'Credit card number',
} satisfies Record<ManagedDataIdentifier, string>;
