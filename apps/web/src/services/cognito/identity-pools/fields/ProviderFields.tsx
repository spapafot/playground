import ColumnLayout from '@cloudscape-design/components/column-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import type { ProviderKind } from '../identity-pool-types';
import { type ProviderErrors, type ProviderValues, rolesOfUsers } from '../provider-form';
import { isSocialProvider } from '../provider-sources';
import { ClaimMappingFields } from './ClaimMappingFields';
import { ProviderIdFields, RegistrationSection } from './ProviderIdFields';
import { RoleSettingsFields } from './RoleSettingsFields';

export const ROLE_SETTINGS_DESCRIPTION =
  "Choose how you want Amazon Cognito to identify the user's role when the service issues session credentials. You can use the default role or choose a role based on user claims.";
export const ATTRIBUTES_DESCRIPTION =
  "Map claims from your identity provider to principal tags that control access to your AWS resources. Amazon Cognito applies principal tags to your user's temporary session.";

const SINGLE_COLUMN = 1;

interface ProviderFieldsProps {
  kind: ProviderKind;
  values: ProviderValues;
  errors: ProviderErrors;
  /** The authenticated role of the pool, null while it is still to be created. */
  authenticatedRoleArn: string | null;
  onChange: (values: ProviderValues) => void;
}

/** Everything the console asks for when it connects an identity provider, with its dividers. */
export function ProviderFields({
  kind,
  values,
  errors,
  authenticatedRoleArn,
  onChange,
}: ProviderFieldsProps) {
  return (
    <ColumnLayout columns={SINGLE_COLUMN} borders="horizontal">
      {isSocialProvider(kind) && <RegistrationSection kind={kind} />}
      <ProviderIdFields
        kind={kind}
        values={values}
        errors={errors.ids}
        onChange={(changes) => onChange({ ...values, ...changes })}
      />
      {/* AWS has neither for a developer provider, whose users get the authenticated role */}
      {kind !== 'developer' && (
        <SpaceBetween size="m">
          <Header
            variant="h3"
            info={<InfoLink topic="Role settings" />}
            description={ROLE_SETTINGS_DESCRIPTION}
          >
            Role settings
          </Header>
          <RoleSettingsFields
            kind={kind}
            values={values.roleSettings}
            errors={errors.rules}
            onChange={(roleSettings) => onChange({ ...values, roleSettings })}
          />
        </SpaceBetween>
      )}
      {kind !== 'developer' && (
        <SpaceBetween size="m">
          <Header
            variant="h3"
            info={<InfoLink topic="Attributes for access control" />}
            description={ATTRIBUTES_DESCRIPTION}
          >
            Attributes for access control
          </Header>
          <ClaimMappingFields
            kind={kind}
            values={values.claimMapping}
            errors={errors.claims}
            roleArns={rolesOfUsers(authenticatedRoleArn, values.roleSettings)}
            onChange={(claimMapping) => onChange({ ...values, claimMapping })}
          />
        </SpaceBetween>
      )}
    </ColumnLayout>
  );
}
