import Autosuggest, { type AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import Badge from '@cloudscape-design/components/badge';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { kmsPaths } from '../../kms/kms-paths';
import { NamespaceField } from '../cloud-map/NamespaceField';
import type { ClusterSettingsValues } from './cluster-form-model';
import { useKmsKeyOptions } from './clusters-queries';
import type { ContainerInsights, ExecuteCommandLogging, KmsKeyOption } from './clusters-types';

interface SettingsSectionProps {
  values: ClusterSettingsValues;
  onChange: (changes: Partial<ClusterSettingsValues>) => void;
  /** Shown under the logging choice after a submit. */
  loggingError?: string | null;
  defaultExpanded?: boolean;
}

function toKeyOption(key: KmsKeyOption): AutosuggestProps.Option {
  const alias = key.aliases[0];
  return {
    value: key.arn,
    label: alias ? `alias/${alias}` : key.keyId,
    description: key.keyId,
  };
}

interface KmsKeyFieldProps {
  label: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
}

/**
 * The console's key picker: the customer managed keys of the emulator, or a typed key ID, alias
 * or ARN. "Create an AWS KMS key" opens Playground's KMS console in a new tab, as the console
 * opens its own.
 */
function KmsKeyField({ label, description, value, onChange }: KmsKeyFieldProps) {
  const controlId = useId();
  const keys = useKmsKeyOptions();
  const options = (keys.data ?? []).filter((key) => key.keyState === 'Enabled').map(toKeyOption);

  return (
    <FormField
      label={label}
      description={description}
      info={<InfoLink topic={label} />}
      controlId={controlId}
    >
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <div style={{ minWidth: 420 }}>
          <Autosuggest
            controlId={controlId}
            value={value}
            options={options}
            placeholder="Choose an AWS KMS key or enter an ARN"
            enteredTextLabel={(text) => `Use: "${text}"`}
            empty="No keys"
            statusType={keys.isPending ? 'loading' : keys.error ? 'error' : 'finished'}
            loadingText="Loading keys"
            errorText="The keys could not be loaded."
            onChange={({ detail }) => onChange(detail.value)}
          />
        </div>
        <Button
          iconName="refresh"
          ariaLabel="Refresh keys"
          formAction="none"
          onClick={() => void keys.refetch()}
        />
        <Button
          formAction="none"
          href={kmsPaths.createKey}
          target="_blank"
          iconName="external"
          iconAlign="right"
          ariaLabel="Create an AWS KMS key (opens in new tab)"
        >
          Create an AWS KMS key
        </Button>
      </SpaceBetween>
    </FormField>
  );
}

const INSIGHTS_ITEMS = [
  {
    value: 'enhanced',
    label: (
      <SpaceBetween direction="horizontal" size="xs">
        <span>Container Insights with enhanced observability</span>
        <Badge color="blue">Recommended</Badge>
      </SpaceBetween>
    ),
    description:
      'Provides detailed health and performance metrics at task and container level in addition to aggregated metrics at cluster and service level. Enables easier drill downs for faster problem isolation and troubleshooting.',
  },
  {
    value: 'enabled',
    label: 'Container Insights',
    description:
      'Provides aggregated metrics at cluster and service level. You can run deep dive analysis with Logs Insights analytics.',
  },
  {
    value: 'disabled',
    label: 'Turned off',
    description: 'Provides default CloudWatch metrics only.',
  },
];

const LOGGING_ITEMS = [
  {
    value: 'DEFAULT',
    label: 'Default',
    description:
      "Send logs to CloudWatch Logs using the awslogs log driver that's configured in your task definition. If no awslogs log driver is configured in the task definition, the output won't be logged.",
  },
  {
    value: 'OVERRIDE',
    label: 'Override',
    description:
      'Log to the provided CloudWatch log group, Amazon S3 bucket, or both. Your ECS task role needs to include IAM permissions to log the output to CloudWatch and/or S3. Standard AWS data transfer charges and logging costs will apply.',
  },
  { value: 'NONE', label: 'None', description: 'The ECS Exec command session is not logged.' },
];

function OverrideLoggingFields({ values, onChange }: SettingsSectionProps) {
  return (
    <SpaceBetween size="m">
      {/* Convention: the fields under "Override" were not captured */}
      <FormField
        label={
          <>
            CloudWatch log group - <i>optional</i>
          </>
        }
      >
        <Input
          value={values.cloudWatchLogGroupName}
          ariaLabel="CloudWatch log group"
          onChange={({ detail }) => onChange({ cloudWatchLogGroupName: detail.value })}
        />
      </FormField>
      <FormField
        label={
          <>
            Amazon S3 bucket - <i>optional</i>
          </>
        }
      >
        <Input
          value={values.s3BucketName}
          ariaLabel="Amazon S3 bucket"
          onChange={({ detail }) => onChange({ s3BucketName: detail.value })}
        />
      </FormField>
      <FormField
        label={
          <>
            S3 key prefix - <i>optional</i>
          </>
        }
      >
        <Input
          value={values.s3KeyPrefix}
          ariaLabel="S3 key prefix"
          onChange={({ detail }) => onChange({ s3KeyPrefix: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

interface ServiceConnectDefaultsSectionProps extends SettingsSectionProps {
  /** Shown under the namespace after a submit. */
  namespaceError: string | null;
}

/** "Service Connect defaults - optional": the namespace a service uses unless it names another. */
export function ServiceConnectDefaultsSection({
  values,
  onChange,
  namespaceError,
  defaultExpanded = false,
}: ServiceConnectDefaultsSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded={defaultExpanded}
      headerText={
        <>
          Service Connect defaults - <i>optional</i>
        </>
      }
    >
      <NamespaceField
        label="Default namespace"
        ariaLabel="Default namespace"
        description="Select or type the namespace name to specify a group of services that make up your application. You can overwrite this value at the service level."
        value={values.defaultNamespace}
        errorText={namespaceError ?? undefined}
        onChange={(defaultNamespace) => onChange({ defaultNamespace })}
      />
    </ExpandableSection>
  );
}

/** "Monitoring - optional": Container Insights and the ECS Exec settings. */
export function MonitoringSection({
  values,
  onChange,
  loggingError,
  defaultExpanded = false,
}: SettingsSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded={defaultExpanded}
      headerText={
        <>
          Monitoring - <i>optional</i>
        </>
      }
      headerDescription="Configure observability, encryption, and logging options to maintain compliance and operational visibility of your container environment."
    >
      <SpaceBetween size="l">
        <SpaceBetween size="s">
          <Header
            variant="h3"
            info={<InfoLink topic="Container Insights" />}
            description="CloudWatch Container Insights is a monitoring and troubleshooting solution for containerized applications and microservices."
          >
            Container Insights
          </Header>
          <FormField
            label="Select the level of observability you want to achieve with Container Insights"
            description="Container Insights is turned off by default in your Account Settings. You can override that here at the cluster level."
          >
            <RadioGroup
              ariaLabel="Container Insights"
              value={values.containerInsights}
              items={INSIGHTS_ITEMS}
              onChange={({ detail }) =>
                onChange({ containerInsights: detail.value as ContainerInsights })
              }
            />
          </FormField>
        </SpaceBetween>
        <SpaceBetween size="s">
          <Header
            variant="h3"
            info={<InfoLink topic="ECS Exec encryption and logging" />}
            description="Configure logging and security settings for running commands in your containers using ECS Exec."
          >
            ECS Exec encryption and logging
          </Header>
          <KmsKeyField
            label="KMS Key ID for ECS Exec session"
            description="Specify a KMS (Key Management Service) key ID to encrypt the data between the local client and the container."
            value={values.executeCommandKmsKeyId}
            onChange={(value) => onChange({ executeCommandKmsKeyId: value })}
          />
          <FormField
            label="Logging for ECS Exec"
            description="Choose the configuration for logging commands run using ECS Exec."
            errorText={loggingError ?? undefined}
          >
            <RadioGroup
              ariaLabel="Logging for ECS Exec"
              value={values.executeCommandLogging}
              items={LOGGING_ITEMS}
              onChange={({ detail }) =>
                onChange({ executeCommandLogging: detail.value as ExecuteCommandLogging })
              }
            />
          </FormField>
          {values.executeCommandLogging === 'OVERRIDE' && (
            <OverrideLoggingFields values={values} onChange={onChange} />
          )}
        </SpaceBetween>
      </SpaceBetween>
    </ExpandableSection>
  );
}

/** "Encryption - optional": the default KMS keys of managed and ephemeral storage. */
export function EncryptionSection({
  values,
  onChange,
  defaultExpanded = false,
}: SettingsSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded={defaultExpanded}
      headerText={
        <>
          Encryption - <i>optional</i>
        </>
      }
      headerDescription="Choose the KMS keys used by tasks running in this cluster to encrypt your storage."
    >
      <SpaceBetween size="l">
        <KmsKeyField
          label="Managed storage"
          description="Choose the default KMS key used by tasks running in this cluster to encrypt managed storage."
          value={values.managedStorageKmsKeyId}
          onChange={(value) => onChange({ managedStorageKmsKeyId: value })}
        />
        <KmsKeyField
          label="Fargate ephemeral storage"
          description="Choose the default KMS key used by tasks running in this cluster to encrypt Fargate ephemeral storage."
          value={values.fargateEphemeralStorageKmsKeyId}
          onChange={(value) => onChange({ fargateEphemeralStorageKmsKeyId: value })}
        />
      </SpaceBetween>
    </ExpandableSection>
  );
}
