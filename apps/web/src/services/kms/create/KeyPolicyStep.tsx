import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { type CreateKeyValues, policyFor } from './create-key-model';

type ViewMode = 'preview' | 'edit';

interface KeyPolicyStepProps {
  values: CreateKeyValues;
  /** Null until the user tries to leave the step with an edited policy. */
  errorText: string | null;
  onChange: (changes: Partial<CreateKeyValues>) => void;
}

/** Step 5: the captured Preview, and Edit (built without a capture). */
export function KeyPolicyStep({ values, errorText, onChange }: KeyPolicyStepProps) {
  const [mode, setMode] = useState<ViewMode>(values.customPolicy === null ? 'preview' : 'edit');
  const policy = policyFor(values);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Review the key policy statements for this key. To manually update this policy, select Edit. Modifying the statement identifiers (Sid) assigned in the previous steps might affect how the console displays updates to that statement."
          actions={
            <SegmentedControl
              label="View mode"
              selectedId={mode}
              onChange={({ detail }) => setMode(detail.selectedId as ViewMode)}
              options={[
                { id: 'preview', text: 'Preview' },
                { id: 'edit', text: 'Edit' },
              ]}
            />
          }
        >
          Key policy
        </Header>
      }
    >
      {mode === 'preview' ? (
        <JsonBlock text={policy} label="Key policy" showCopyButton />
      ) : (
        <SpaceBetween size="s">
          <JsonEditor
            value={policy}
            onChange={(customPolicy) => onChange({ customPolicy })}
            ariaLabel="Key policy"
            errorText={errorText ?? undefined}
          />
          <span>
            Changing the key administrators or key users in steps 3 and 4 replaces your edits with
            the generated policy.
          </span>
        </SpaceBetween>
      )}
    </Container>
  );
}
