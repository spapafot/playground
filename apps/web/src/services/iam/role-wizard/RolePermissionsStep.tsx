import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { PolicyPickerTable } from '../components/PolicyPickerTable';
import { BoundaryChooser } from '../permissions-boundary/BoundaryChooser';
import { PolicyEditorContainer } from '../policy-form/PolicyEditorContainer';
import type { PermissionsChoice, PermissionsErrors, RoleWizardValues } from './role-wizard-model';

const PERMISSIONS_CHOICE_COLUMNS = 2;
const NAME_CONSTRAINT = "Maximum 128 characters. Use alphanumeric and '+=,.@-_' characters.";

const PERMISSIONS_CHOICES: { value: PermissionsChoice; label: string; description: string }[] = [
  {
    value: 'existing',
    label: 'Use existing policy',
    description: 'Attach an existing managed policy to the role.',
  },
  {
    value: 'inline',
    label: 'Create inline policy',
    description: 'Create a new policy that will be attached directly to the role.',
  },
];

interface RolePermissionsStepProps {
  values: RoleWizardValues;
  errors: PermissionsErrors;
  onChange: (changes: Partial<RoleWizardValues>) => void;
}

/** Create role step 2: managed policies or a new inline policy, and the permissions boundary. */
export function RolePermissionsStep({ values, errors, onChange }: RolePermissionsStepProps) {
  return (
    <SpaceBetween size="l">
      <Tiles
        columns={PERMISSIONS_CHOICE_COLUMNS}
        value={values.permissionsChoice}
        ariaLabel="Permissions"
        items={PERMISSIONS_CHOICES}
        onChange={({ detail }) =>
          onChange({ permissionsChoice: detail.value as PermissionsChoice })
        }
      />
      {values.permissionsChoice === 'existing' ? (
        <PolicyPickerTable
          title="Permissions policies"
          description="Choose one or more policies to attach to your new role."
          columns={['type', 'description']}
          selectedArns={values.policyArns}
          onSelectionChange={(policyArns) => onChange({ policyArns })}
        />
      ) : (
        <SpaceBetween size="l">
          <PolicyEditorContainer
            document={values.inlinePolicyDocument}
            draft={values.inlinePolicyDraft}
            errorText={errors.inlinePolicyDocument}
            mode={values.inlinePolicyEditorMode}
            onModeChange={(inlinePolicyEditorMode) => onChange({ inlinePolicyEditorMode })}
            onChange={(inlinePolicyDocument, inlinePolicyDraft) =>
              onChange({ inlinePolicyDocument, inlinePolicyDraft })
            }
          />
          <Container header={<Header variant="h2">Inline policy details</Header>}>
            <FormField
              label="Policy name"
              description="Enter a meaningful name to identify this policy."
              constraintText={NAME_CONSTRAINT}
              errorText={errors.inlinePolicyName}
            >
              <Input
                value={values.inlinePolicyName}
                placeholder="Enter a policy name"
                ariaLabel="Policy name"
                onChange={({ detail }) => onChange({ inlinePolicyName: detail.value })}
              />
            </FormField>
          </Container>
        </SpaceBetween>
      )}
      <BoundaryChooser
        principalLabel="role"
        usesBoundary={values.usesBoundary}
        boundaryArn={values.boundaryArn}
        errorText={errors.boundaryArn}
        onChange={onChange}
      />
    </SpaceBetween>
  );
}
