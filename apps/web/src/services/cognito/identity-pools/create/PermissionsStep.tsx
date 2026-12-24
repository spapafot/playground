import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { PolicyDocument } from '../fields/PolicyDocument';
import { RoleChoiceFields } from '../fields/RoleChoiceFields';
import { type RoleValueErrors, type RoleValues, validateRole } from '../role-form';
import { type CreateIdentityPoolValues, hasSameNewRole } from './create-identity-pool-form';

interface RoleContainerProps {
  label: string;
  description: string;
  values: RoleValues;
  errors: RoleValueErrors;
  onChange: (values: RoleValues) => void;
}

function RoleContainer({ label, description, ...fields }: RoleContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic={label} />} description={description}>
          {label}
        </Header>
      }
      footer={fields.values.mode === 'new' ? <PolicyDocument roleLabel={label} /> : undefined}
    >
      <RoleChoiceFields label={label} {...fields} />
    </Container>
  );
}

interface PermissionsStepProps {
  values: CreateIdentityPoolValues;
  showErrors: boolean;
  onChange: (changes: Partial<CreateIdentityPoolValues>) => void;
}

export function PermissionsStep({ values, showErrors, onChange }: PermissionsStepProps) {
  const guestErrors: RoleValueErrors = hasSameNewRole(values)
    ? { roleName: 'The guest role needs a name other than that of the authenticated role.' }
    : validateRole(values.guestRole);
  return (
    <SpaceBetween size="l">
      {values.hasAuthenticatedAccess && (
        <RoleContainer
          label="Authenticated role"
          description="Configure the default IAM role that your users assume through your identity pool."
          values={values.authenticatedRole}
          errors={showErrors ? validateRole(values.authenticatedRole) : {}}
          onChange={(authenticatedRole) => onChange({ authenticatedRole })}
        />
      )}
      {values.hasGuestAccess && (
        <RoleContainer
          label="Guest role"
          description="Configure the default IAM role that your anonymous guest users will assume through your identity pool."
          values={values.guestRole}
          errors={showErrors ? guestErrors : {}}
          onChange={(guestRole) => onChange({ guestRole })}
        />
      )}
    </SpaceBetween>
  );
}
