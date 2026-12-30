import type { ReactNode } from 'react';

import { ErrorOpenedSection } from '../../../../../components/ErrorOpenedSection';

interface OptionalSectionProps {
  title: string;
  info?: ReactNode;
  /** Open from the start, for a section that holds values. */
  isUsed: boolean;
  /** Stays open while one of its fields has an error. */
  hasError: boolean;
  children: ReactNode;
}

/** One of the collapsed "... - optional" sections of step 1. */
export function OptionalSection({ title, info, isUsed, hasError, children }: OptionalSectionProps) {
  return (
    <ErrorOpenedSection
      variant="container"
      headerText={
        <>
          {title} - <i>optional</i>
        </>
      }
      headerInfo={info}
      defaultExpanded={isUsed}
      hasErrors={hasError}
    >
      {children}
    </ErrorOpenedSection>
  );
}
