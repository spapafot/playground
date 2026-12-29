import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { AdditionalConfiguration } from './AdditionalConfiguration';
import { type EditorErrors, type EditorValues, NAME_RULE, withType } from './editor-values';
import { ExecutionRoleField } from './ExecutionRoleField';
import { LoggingSection } from './LoggingSection';
import { RolePermissions } from './RolePermissions';
import { roleUsageOf } from './role-usage';

const TYPE_TILES = [
  {
    value: 'STANDARD',
    label: 'Standard',
    description:
      'Durable workflows for ETL, ML, e-commerce and automation. Standard workflows can run for up to 1 year, and history is stored in Step Functions for auditing and playback. Recommended for new users.',
  },
  {
    value: 'EXPRESS',
    label: 'Express',
    description:
      'Low cost, high scale workflows for streaming data processing and microservice APIs. Express workflows can run for up to 5 minutes, and history can be streamed to CloudWatch Logs.',
  },
];
const TYPE_COLUMNS = 2;

export interface ConfigTabProps {
  values: EditorValues;
  onChange: (changes: Partial<EditorValues>) => void;
  isNew: boolean;
  newRoleName: string;
  /** Only once the form was submitted. */
  errors: EditorErrors | undefined;
}

/** The "Config" view of the editor. */
export function ConfigTab({ values, onChange, isNew, newRoleName, errors }: ConfigTabProps) {
  return (
    <SpaceBetween size="l">
      <Header variant="h2">State machine configuration</Header>
      <Container header={<Header variant="h2">Details</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="State machine name"
            description="State machine name cannot be changed after creation."
            constraintText={NAME_RULE}
            errorText={errors?.name}
          >
            <Input
              value={values.name}
              disabled={!isNew}
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            label="Type"
            info={<InfoLink topic="Type" />}
            description="State machine type cannot be changed after creation."
          >
            <Tiles
              columns={TYPE_COLUMNS}
              value={values.type}
              items={TYPE_TILES.map((tile) => ({ ...tile, disabled: !isNew }))}
              onChange={({ detail }) =>
                onChange(withType(values, detail.value === 'EXPRESS' ? 'EXPRESS' : 'STANDARD'))
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Permissions" />}>
            Permissions
          </Header>
        }
      >
        <SpaceBetween size="m">
          <ExecutionRoleField
            value={values.role}
            newRoleName={newRoleName}
            errorText={errors?.roleArn}
            onChange={(role) => onChange({ role })}
          />
          {values.role.kind === 'new' && <RolePermissions usage={roleUsageOf(values)} />}
        </SpaceBetween>
      </Container>
      <LoggingSection values={values} onChange={onChange} logGroupError={errors?.logGroupName} />
      <AdditionalConfiguration
        values={values}
        onChange={onChange}
        isNew={isNew}
        kmsKeyError={errors?.kmsKeyId}
        tagErrors={errors?.tags ?? []}
      />
    </SpaceBetween>
  );
}
