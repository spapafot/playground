import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

export interface HowItWorksStep {
  title: string;
  description: ReactNode;
  action?: ReactNode;
}

/** The console's expanded "How it works" container: one column per step. */
export function HowItWorks({ steps }: { steps: readonly HowItWorksStep[] }) {
  return (
    <ExpandableSection variant="container" headerText="How it works" defaultExpanded>
      <ColumnLayout columns={steps.length} variant="text-grid">
        {steps.map((step) => (
          <SpaceBetween key={step.title} size="xs">
            <Box variant="h4">{step.title}</Box>
            <Box variant="p" color="text-body-secondary">
              {step.description}
            </Box>
            {step.action}
          </SpaceBetween>
        ))}
      </ColumnLayout>
    </ExpandableSection>
  );
}
