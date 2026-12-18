import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { S3LocationField } from '../../../../components/S3LocationField';
import { ServiceRoleField } from '../../../../components/ServiceRoleField';
import { DEFAULT_REGION } from '../../../../config';
import { ObjectFilterFields } from '../../filters/ObjectFilterFields';
import { getDestinationBucket } from './replication-draft';
import type { ReplicationSectionProps } from './replication-section-props';
import { VersioningNotice } from '../../components/VersioningNotice';

const ENABLED_VALUE = 'enabled';
const DISABLED_VALUE = 'disabled';
const PAIR_COLUMNS = 2;

export function RuleConfigurationSection({ draft, onChange, errors }: ReplicationSectionProps) {
  return (
    <Container header={<Header variant="h2">Replication rule configuration</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Replication rule name"
          constraintText="Up to 255 characters"
          errorText={errors?.name}
        >
          <Input
            value={draft.name}
            placeholder="Enter replication rule name"
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        <FormField
          label="Status"
          description="Choose whether the rule will be enabled or disabled when created."
        >
          <RadioGroup
            value={draft.enabled ? ENABLED_VALUE : DISABLED_VALUE}
            items={[
              { value: ENABLED_VALUE, label: 'Enabled' },
              { value: DISABLED_VALUE, label: 'Disabled' },
            ]}
            onChange={({ detail }) => onChange({ enabled: detail.value === ENABLED_VALUE })}
          />
        </FormField>
        <FormField
          label="Priority"
          description={
            'The priority value resolves conflicts that occur when an object is eligible for ' +
            'replication under multiple rules to the same destination.'
          }
          errorText={errors?.priority}
        >
          <Input
            value={draft.priority}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ priority: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

export function SourceBucketSection({
  bucketName,
  draft,
  onChange,
  errors,
}: ReplicationSectionProps & { bucketName: string }) {
  return (
    <Container header={<Header variant="h2">Source bucket</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={PAIR_COLUMNS}
          items={[
            { label: 'Source bucket name', value: bucketName },
            { label: 'Source Region', value: DEFAULT_REGION },
          ]}
        />
        <VersioningNotice
          bucketName={bucketName}
          requirement="Replication requires versioning to be enabled for the source bucket."
        />
        <ObjectFilterFields
          label="Choose a rule scope"
          itemLabel="rule"
          value={draft.filter}
          onChange={(filter) => onChange({ filter })}
          showErrors={errors !== undefined}
        />
      </SpaceBetween>
    </Container>
  );
}

export function DestinationSection({ draft, onChange, errors }: ReplicationSectionProps) {
  const destinationBucket = getDestinationBucket(draft);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'You can replicate objects across buckets in the same AWS Region (Same-Region ' +
            'Replication). You can also specify a different bucket for each rule in the ' +
            'configuration.'
          }
        >
          Destination
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Bucket"
          description="Choose the bucket that will receive replicated objects."
          constraintText="Format: s3://bucket"
          errorText={errors?.destination}
          stretch
        >
          <S3LocationField
            serviceId="s3"
            value={draft.destination}
            onChange={(destination) => onChange({ destination })}
            ariaLabel="Destination bucket"
          />
        </FormField>
        {destinationBucket && (
          <VersioningNotice
            bucketName={destinationBucket}
            requirement="Replication requires versioning to be enabled for the destination bucket."
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

interface RoleSectionProps extends ReplicationSectionProps {
  /** The role name the form started with, offered again when "new" is chosen. */
  defaultRoleName: string;
}

export function RoleSection({ draft, onChange, errors, defaultRoleName }: RoleSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'Amazon S3 assumes this role to replicate objects. All replication rules of the ' +
            'bucket use the same role, so a change applies to the other rules too.'
          }
        >
          IAM role
        </Header>
      }
    >
      <ServiceRoleField
        value={draft.role}
        onChange={(role) => onChange({ role })}
        defaultRoleName={defaultRoleName}
        errorText={errors?.role}
        serviceId="s3/replication"
        servicePrincipal="s3.amazonaws.com"
      />
    </Container>
  );
}
