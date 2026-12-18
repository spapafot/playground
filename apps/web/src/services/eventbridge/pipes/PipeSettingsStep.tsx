import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { suggestRoleName } from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { TagsEditor } from '../../../components/TagsEditor';
import { CustomKeyField } from '../components/CustomKeyField';
import { LoggingFields } from '../components/LoggingFields';
import { OptionalLabel } from '../components/OptionalLabel';
import { toKeyErrors } from '../eventbridge-tags';
import {
  PIPE_ROLE_NAME_PREFIX,
  type PipeFormValues,
  type PipeSettingsErrors,
  suggestedPipeLogGroup,
} from './pipe-form-model';

interface PipeSettingsStepProps {
  mode: 'create' | 'edit';
  values: PipeFormValues;
  errors: PipeSettingsErrors;
  onChange: (changes: Partial<PipeFormValues>) => void;
}

export function PipeSettingsStep({ mode, values, errors, onChange }: PipeSettingsStepProps) {
  const [defaultRoleName] = useState(() =>
    values.role.mode === 'new' ? values.role.roleName : suggestRoleName(PIPE_ROLE_NAME_PREFIX),
  );
  return (
    <SpaceBetween size="l">
      {mode === 'create' && (
        <Container header={<Header variant="h2">Activation</Header>}>
          <Toggle
            checked={values.startsImmediately}
            description="A stopped pipe leaves the records in the source."
            onChange={({ detail }) => onChange({ startsImmediately: detail.checked })}
          >
            Start the pipe when it is created
          </Toggle>
        </Container>
      )}
      <Container
        header={
          <Header
            variant="h2"
            description="EventBridge Pipes uses this role to read the source and to call the enrichment and the target. A new role is allowed to use the resources of this pipe. Nothing moves when an existing role lacks a permission."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          defaultRoleName={defaultRoleName}
          serviceId="eventbridge"
          servicePrincipal="pipes.amazonaws.com"
          errorText={errors.role}
          onChange={(role) => onChange({ role })}
        />
      </Container>
      <Container header={<Header variant="h2">Encryption</Header>}>
        <CustomKeyField
          usesCustomKey={values.usesCustomKey}
          value={values.kmsKeyArn}
          errorText={errors.kmsKey}
          onUsesCustomKeyChange={(usesCustomKey) => onChange({ usesCustomKey })}
          onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
        />
      </Container>
      <Container header={<Header variant="h2">Logs</Header>}>
        <LoggingFields
          value={values.logging}
          suggestedLogGroupName={suggestedPipeLogGroup(values)}
          logGroupDescription="Created when it doesn't exist. The execution role must be allowed to write to it."
          dataLabel="Include execution data"
          dataDescription="Adds the records, requests and responses to the log."
          errorText={errors.logGroupName}
          onChange={(logging) => onChange({ logging })}
        />
      </Container>
      {mode === 'create' && (
        <Container
          header={
            <Header variant="h2">
              <OptionalLabel>Tags</OptionalLabel>
            </Header>
          }
        >
          <TagsEditor
            tags={values.tags}
            keyErrors={toKeyErrors(errors.tags)}
            onChange={(tags) => onChange({ tags })}
          />
        </Container>
      )}
    </SpaceBetween>
  );
}
