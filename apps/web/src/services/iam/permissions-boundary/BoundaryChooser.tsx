import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { PolicyPickerTable } from '../components/PolicyPickerTable';
import type { BoundaryChoice } from './boundary-choice';

interface BoundaryChooserProps extends BoundaryChoice {
  principalLabel: 'role' | 'user';
  errorText?: string;
  onChange: (choice: BoundaryChoice) => void;
}

/** "Set permissions boundary - optional" on the Create role and Create user wizards. */
export function BoundaryChooser({
  principalLabel,
  usesBoundary,
  boundaryArn,
  errorText,
  onChange,
}: BoundaryChooserProps) {
  return (
    <ExpandableSection
      variant="container"
      headerText={
        <>
          Set permissions boundary - <i>optional</i>
        </>
      }
      defaultExpanded={usesBoundary}
    >
      <SpaceBetween size="m">
        <Box>
          Set a permissions boundary to control the maximum permissions for this {principalLabel}.
          Use this advanced feature used to delegate permission management to others.
        </Box>
        <FormField errorText={errorText}>
          <Checkbox
            checked={usesBoundary}
            description="You can select one of the existing permissions policies to define the boundary."
            onChange={({ detail }) => onChange({ usesBoundary: detail.checked, boundaryArn })}
          >
            Use a permissions boundary to control the maximum permissions
          </Checkbox>
        </FormField>
        {usesBoundary && (
          <PolicyPickerTable
            title="Permissions policies"
            selectionType="single"
            columns={['type', 'attachedEntities']}
            selectedArns={boundaryArn ? [boundaryArn] : []}
            onSelectionChange={([policyArn]) =>
              onChange({ usesBoundary, boundaryArn: policyArn ?? null })
            }
          />
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
