import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ApiError } from '../../../../api/client';
import { InfoLink } from '../../../../components/InfoLink';
import { PolicyDocument } from '../fields/PolicyDocument';
import { RoleChoiceFields } from '../fields/RoleChoiceFields';
import {
  type RoleValueErrors,
  type RoleValues,
  takenRoleNameError,
  validateRole,
} from '../role-form';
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
      <RoleChoiceFields label={label} isNewPool {...fields} />
    </Container>
  );
}

interface PermissionsStepProps {
  values: CreateIdentityPoolValues;
  showErrors: boolean;
  /** Why the last try to create the pool failed. */
  createError: ApiError | null;
  onChange: (changes: Partial<CreateIdentityPoolValues>) => void;
}

/** What the fields miss, or IAM's answer when the name of the new role is taken. */
function roleErrors(
  role: RoleValues,
  fieldErrors: RoleValueErrors,
  createError: ApiError | null,
): RoleValueErrors {
  if (role.mode !== 'new' || fieldErrors.roleName) return fieldErrors;
  return { ...fieldErrors, roleName: takenRoleNameError(createError, role.roleName) };
}

export function PermissionsStep({
  values,
  showErrors,
  createError,
  onChange,
}: PermissionsStepProps) {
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
          errors={roleErrors(
            values.authenticatedRole,
            showErrors ? validateRole(values.authenticatedRole) : {},
            createError,
          )}
          onChange={(authenticatedRole) => onChange({ authenticatedRole })}
        />
      )}
      {values.hasGuestAccess && (
        <RoleContainer
          label="Guest role"
          description="Configure the default IAM role that your anonymous guest users will assume through your identity pool."
          values={values.guestRole}
          errors={roleErrors(values.guestRole, showErrors ? guestErrors : {}, createError)}
          onChange={(guestRole) => onChange({ guestRole })}
        />
      )}
    </SpaceBetween>
  );
}
