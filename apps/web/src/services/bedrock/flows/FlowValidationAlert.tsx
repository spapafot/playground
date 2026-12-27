import Alert from '@cloudscape-design/components/alert';

import type { FlowValidation } from './flow-types';

function subjectOf({ node, connection }: FlowValidation): string {
  if (node) return `Node ${node}: `;
  return connection ? `Connection ${connection}: ` : '';
}

interface FlowValidationAlertProps {
  validations: readonly FlowValidation[];
}

/** What Bedrock found wrong with the nodes and connections of the working draft. */
export function FlowValidationAlert({ validations }: FlowValidationAlertProps) {
  if (validations.length === 0) return null;
  const hasError = validations.some(({ severity }) => severity === 'Error');
  return (
    <Alert
      type={hasError ? 'error' : 'warning'}
      header={hasError ? 'The working draft has errors' : 'The working draft has warnings'}
    >
      <ul>
        {validations.map((validation, index) => (
          <li key={index}>
            {subjectOf(validation)}
            {[validation.message, validation.cause].filter(Boolean).join(' ')}
          </li>
        ))}
      </ul>
    </Alert>
  );
}
