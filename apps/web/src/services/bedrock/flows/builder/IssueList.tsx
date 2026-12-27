import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { FlowValidation } from '../flow-types';

function textOf({ message, cause }: FlowValidation): string {
  return [message, cause].filter(Boolean).join(' ');
}

/** What Bedrock found in the saved draft, for one node or for the whole flow. Not for no issues. */
export function IssueList({ issues }: { issues: readonly FlowValidation[] }) {
  return (
    <SpaceBetween size="s">
      {issues.map((issue, index) => (
        <Alert key={index} type={issue.severity === 'Error' ? 'error' : 'warning'}>
          {textOf(issue)}
        </Alert>
      ))}
    </SpaceBetween>
  );
}

/** The messages of one severity as the text under a field. */
export function issueText(
  issues: readonly FlowValidation[],
  severity: 'Error' | 'Warning',
): string | undefined {
  const texts = issues.filter((issue) => issue.severity === severity).map(textOf);
  return texts.length > 0 ? texts.join(' ') : undefined;
}
