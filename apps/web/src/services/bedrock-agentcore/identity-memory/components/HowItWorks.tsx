import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../../components/InfoLink';

export interface HowItWorksStep {
  title: string;
  /** Text, or paragraphs for steps with several parts. */
  description: ReactNode;
  action?: ReactNode;
}

/** The console's expanded "How it works" container: one column per step. */
export function HowItWorks({
  steps,
  withInfo = false,
  columns = steps.length,
}: {
  steps: readonly HowItWorksStep[];
  withInfo?: boolean;
  /** The console keeps three columns even where Playground shows fewer steps. */
  columns?: number;
}) {
  return (
    <ExpandableSection
      variant="container"
      headerText="How it works"
      headerInfo={withInfo ? <InfoLink topic="How it works" /> : undefined}
      defaultExpanded
    >
      <ColumnLayout columns={columns} variant="text-grid">
        {steps.map((step) => (
          <SpaceBetween key={step.title} size="xs">
            <Box variant="h4">{step.title}</Box>
            {typeof step.description === 'string' ? (
              <Box variant="p">{step.description}</Box>
            ) : (
              step.description
            )}
            {step.action}
          </SpaceBetween>
        ))}
      </ColumnLayout>
    </ExpandableSection>
  );
}
