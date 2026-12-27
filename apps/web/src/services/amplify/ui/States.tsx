import { Alert, Button, Loader } from '@aws-amplify/ui-react';
import type { ReactNode } from 'react';

import { isUnsupported } from '../../../api/client';

const UNSUPPORTED_HEADING = 'Not supported by the emulator';
const UNSUPPORTED_TEXT =
  'This feature needs an operation the emulator does not implement yet. It appears here when ' +
  'the emulator supports it.';

export interface UnsupportedStateProps {
  title?: string;
  children?: ReactNode;
}

/** Shown where the API answers 501 (isUnsupported): the emulator lacks the operation. */
export function UnsupportedState({ title = UNSUPPORTED_HEADING, children }: UnsupportedStateProps) {
  return (
    <Alert variation="info" heading={title}>
      {children ?? UNSUPPORTED_TEXT}
    </Alert>
  );
}

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  /** Heading above the message, for example "Failed to load branches". */
  heading?: string;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return typeof error === 'string' ? error : 'Something went wrong.';
}

/**
 * A failed request: the error message and a "Retry" button. A 501 from the API renders the
 * UnsupportedState instead, so pages can pass any query error here.
 */
export function ErrorState({ error, onRetry, heading }: ErrorStateProps) {
  if (isUnsupported(error)) {
    return <UnsupportedState />;
  }
  return (
    <Alert variation="error" heading={heading}>
      <div className="playground-amplify-error__body">
        <span>{errorMessage(error)}</span>
        {onRetry && <Button onClick={onRetry}>Retry</Button>}
      </div>
    </Alert>
  );
}

export interface ChangedElsewhereWarningProps {
  /** Starts the heading, for example "The custom headers". */
  setting: string;
  /** What is stored now, and what the next save does. */
  children: ReactNode;
}

/**
 * The kit's ChangedElsewhereAlert (src/components): above the buttons of a form whose save was
 * refused, because the setting changed since the form was opened.
 */
export function ChangedElsewhereWarning({ setting, children }: ChangedElsewhereWarningProps) {
  return (
    <Alert variation="warning" heading={`${setting} changed since you opened this page`}>
      Nothing was saved. What you entered is still here. {children}
    </Alert>
  );
}

export interface StoredTextProps {
  /** Names the text, for example "Stored rules". */
  label: string;
  text: string;
}

/** In a ChangedElsewhereWarning: the document that the next save replaces, folded away. */
export function StoredText({ label, text }: StoredTextProps) {
  return (
    <details className="playground-amplify-stored-text">
      <summary>{label}</summary>
      <pre>{text}</pre>
    </details>
  );
}

export interface LoadingStateProps {
  text: string;
}

export function LoadingState({ text }: LoadingStateProps) {
  return (
    <div className="playground-amplify-loading" role="status">
      <Loader size="large" />
      <span>{text}</span>
    </div>
  );
}
