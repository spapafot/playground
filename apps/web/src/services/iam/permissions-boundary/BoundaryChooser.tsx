import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { PolicyPickerTable } from '../components/PolicyPickerTable';
import type { BoundaryChoice } from './boundary-choice';

interface BoundaryChooserProps extends BoundaryChoice {
  principalLabel: 'role' | 'user';
  errorText?: string;
  onChange: (choice: BoundaryChoice) => void;
}

const WITHOUT_BOUNDARY = 'without';
const WITH_BOUNDARY = 'with';

/**
 * "Set permissions boundary - optional" on the Create role and Create user wizards. The console
 * words the two differently: the role page has two radio buttons, the user page one checkbox.
 */
export function BoundaryChooser({
  principalLabel,
  usesBoundary,
  boundaryArn,
  errorText,
  onChange,
}: BoundaryChooserProps) {
  const setUsesBoundary = (checked: boolean) => onChange({ usesBoundary: checked, boundaryArn });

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
        {principalLabel === 'role' ? (
          <SpaceBetween size="m">
            <Box>
              Set a permissions boundary to control the maximum permissions this role can have. This
              is not a common setting but can be used to delegate permission management to others.
            </Box>
            <FormField errorText={errorText}>
              <RadioGroup
                ariaLabel="Permissions boundary"
                value={usesBoundary ? WITH_BOUNDARY : WITHOUT_BOUNDARY}
                items={[
                  { value: WITHOUT_BOUNDARY, label: 'Create role without a permissions boundary' },
                  {
                    value: WITH_BOUNDARY,
                    label: 'Use a permissions boundary to control the maximum role permissions',
                  },
                ]}
                onChange={({ detail }) => setUsesBoundary(detail.value === WITH_BOUNDARY)}
              />
            </FormField>
          </SpaceBetween>
        ) : (
          <SpaceBetween size="m">
            <Box>
              Set a permissions boundary to control the maximum permissions for this user. Use this
              advanced feature used to delegate permission management to others.
            </Box>
            <FormField errorText={errorText}>
              <Checkbox
                checked={usesBoundary}
                description="You can select one of the existing permissions policies to define the boundary."
                onChange={({ detail }) => setUsesBoundary(detail.checked)}
              >
                Use a permissions boundary to control the maximum permissions
              </Checkbox>
            </FormField>
          </SpaceBetween>
        )}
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
