import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import type { AgenticStep } from '../knowledge-bases-types';

interface TraceDetailsProps {
  steps: readonly AgenticStep[];
  /** The Knowledge Bases that every step searches. */
  knowledgeBaseNames: readonly string[];
}

/** What the agent did before it answered, step by step. */
export function TraceDetails({ steps, knowledgeBaseNames }: TraceDetailsProps) {
  const [openSteps, setOpenSteps] = useState<readonly number[]>([]);
  const isAnyOpen = openSteps.length > 0;
  return (
    <SpaceBetween size="s">
      <Button
        variant="inline-link"
        iconName={isAnyOpen ? 'shrink' : 'expand'}
        onClick={() => setOpenSteps(isAnyOpen ? [] : steps.map((_step, index) => index))}
      >
        {isAnyOpen ? 'Collapse all iterations' : 'Expand all iterations'}
      </Button>
      {steps.map(({ step, status, message, queries }, index) => (
        <ExpandableSection
          key={index}
          variant="container"
          headingTagOverride="h4"
          headerText={step}
          headerInfo={
            status === 'FAILED' ? (
              <StatusIndicator type="error">Failed</StatusIndicator>
            ) : (
              <StatusIndicator type="success">Complete</StatusIndicator>
            )
          }
          headerDescription={message}
          expanded={openSteps.includes(index)}
          onChange={({ detail }) =>
            setOpenSteps((current) =>
              detail.expanded ? [...current, index] : current.filter((open) => open !== index),
            )
          }
        >
          {queries.length === 0 ? (
            <Box color="text-body-secondary">This step ran no query.</Box>
          ) : (
            <SpaceBetween size="s">
              {queries.map((query, queryIndex) => (
                <div key={queryIndex}>
                  <Box variant="h5">{`Query ${queryIndex + 1}: ${query}`}</Box>
                  <Box fontSize="body-s" color="text-body-secondary">
                    {knowledgeBaseNames.join(', ')}
                  </Box>
                </div>
              ))}
            </SpaceBetween>
          )}
        </ExpandableSection>
      ))}
    </SpaceBetween>
  );
}
