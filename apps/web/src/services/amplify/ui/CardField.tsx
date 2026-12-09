import type { ReactNode } from 'react';

export interface CardFieldProps {
  label: ReactNode;
  /** The value. Pages write "-" for a missing value. */
  children: ReactNode;
}

/** A label above its value, as on the console's deployment cards and settings cards. */
export function CardField({ label, children }: CardFieldProps) {
  return (
    <div className="amplify-card-field">
      <div className="amplify-text amplify-card-field__label">{label}</div>
      <div className="amplify-text playground-amplify-card-field__value">{children}</div>
    </div>
  );
}
