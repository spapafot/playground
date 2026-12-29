import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import type { Diagnostic } from '../stepfunctions-types';
import { lineOfPointer } from './definition-position';
import type { DefinitionCheck } from './use-definition-check';

function placeOf({ location, line, column }: Diagnostic, definition: string): string | null {
  if (line !== null) return `Line ${line}${column === null ? '' : `, column ${column}`}`;
  if (location === null) return null;
  const memberLine = lineOfPointer(definition, location);
  return memberLine === null ? location : `Line ${memberLine}, ${location}`;
}

interface DefinitionFindingsProps {
  check: DefinitionCheck;
  definition: string;
}

/** What Step Functions says about the definition, with the place of each finding. */
export function DefinitionFindings({ check, definition }: DefinitionFindingsProps) {
  const { validation, isCurrent, error } = check;
  if (error) {
    return (
      <Alert type="warning" header="The definition could not be checked">
        {error.message}
      </Alert>
    );
  }
  if (!validation) return <StatusIndicator type="loading">Checking the definition</StatusIndicator>;
  const { diagnostics, isTruncated } = validation;
  if (diagnostics.length === 0) {
    return isCurrent ? (
      <StatusIndicator type="success">Step Functions finds no problem</StatusIndicator>
    ) : (
      <StatusIndicator type="loading">Checking the definition</StatusIndicator>
    );
  }
  const errorCount = diagnostics.filter(({ severity }) => severity === 'ERROR').length;
  return (
    <Alert
      type={errorCount > 0 ? 'error' : 'warning'}
      header={
        errorCount > 0
          ? `Problems that keep you from saving: ${errorCount}`
          : `Warnings: ${diagnostics.length}`
      }
    >
      <SpaceBetween size="xs">
        {diagnostics.map((diagnostic, index) => (
          <div key={`${index}-${diagnostic.code}`}>
            <Box fontWeight="bold">
              {[placeOf(diagnostic, definition), diagnostic.code].filter(Boolean).join(' - ')}
            </Box>
            {diagnostic.message}
          </div>
        ))}
        {isTruncated && <div>There are more. Correct these first.</div>}
      </SpaceBetween>
    </Alert>
  );
}
