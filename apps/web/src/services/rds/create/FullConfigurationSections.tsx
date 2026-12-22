import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { isAuroraEngine } from '../rds-format';
import type { DatabaseForm } from './database-form';
import {
  AuroraEncryptionFields,
  BackupFields,
  ClusterParameterGroupField,
  DatabaseNameField,
  DeletionProtectionField,
  EncryptionFields,
  FailoverPriorityField,
  MaintenanceFields,
  OptionGroupField,
  ParameterGroupField,
} from './fields/AdditionalFields';
import { EngineVersionField, TemplatesSection } from './fields/EngineFields';
import type { VersionFieldProps } from './fields/field-props';
import {
  AuroraReplicaField,
  CapacityFields,
  DeploymentField,
  InstanceClassField,
  ScalabilityField,
} from './fields/InstanceFields';
import {
  CredentialsFields,
  DatabaseAuthenticationField,
  IdentifierField,
  MasterUsernameField,
} from './fields/SettingsFields';
import { ClusterStorageField } from './fields/StorageFields';
import {
  ConnectivityContainer,
  InstanceConfigurationContainer,
  MonitoringContainer,
  resourceKindOf,
  StorageContainer,
  TagsContainer,
} from './sections/DatabaseSections';
import type { StorageChoices } from './use-storage-limits';

function SettingsContainer(props: VersionFieldProps) {
  const kind = resourceKindOf(props.form.engine);
  return (
    <Container header={<Header variant="h2">Settings</Header>}>
      <SpaceBetween size="l">
        {props.form.engine === 'mysql' && (
          <FormField label="Edition">
            <Box>MySQL Community</Box>
          </FormField>
        )}
        <EngineVersionField {...props} />
        <IdentifierField {...props} kind={kind} />
        <Header variant="h3">Credentials Settings</Header>
        <MasterUsernameField {...props} />
        <CredentialsFields {...props} mode="create" />
        <ExpandableSection headerText="Additional credentials settings" defaultExpanded>
          <DatabaseAuthenticationField {...props} />
        </ExpandableSection>
      </SpaceBetween>
    </Container>
  );
}

function ScalabilityContainer(props: VersionFieldProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Cluster scalability type" />}>
          Cluster scalability type
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ScalabilityField {...props} withLabel={false} />
        {props.form.scalability === 'serverless' ? (
          <CapacityFields {...props} />
        ) : props.form.engineVersion ? (
          <InstanceClassField {...props} template={null} />
        ) : null}
      </SpaceBetween>
    </Container>
  );
}

function additionalDescription(form: DatabaseForm): string {
  const encryption = isAuroraEngine(form.engine)
    ? form.auroraEncryption !== 'aws-owned'
    : form.encryptionEnabled;
  const parts = [
    'Database options',
    `encryption turned ${encryption ? 'on' : 'off'}`,
    `backup turned ${form.backupEnabled ? 'on' : 'off'}`,
    'maintenance',
    `delete protection turned ${form.deletionProtection ? 'on' : 'off'}`,
  ];
  return `${parts.join(', ')}.`;
}

/** "Additional configuration" of Create database, collapsed as the console has it. */
function AdditionalConfiguration(props: VersionFieldProps) {
  const { form } = props;
  const aurora = isAuroraEngine(form.engine);
  const kind = resourceKindOf(form.engine);
  return (
    <ExpandableSection
      variant="container"
      headerText="Additional configuration"
      headerDescription={additionalDescription(form)}
    >
      <SpaceBetween size="l">
        {!aurora && <Header variant="h3">Database options</Header>}
        <DatabaseNameField {...props} />
        {aurora && <ClusterParameterGroupField {...props} />}
        <ParameterGroupField {...props} />
        {aurora && <FailoverPriorityField {...props} />}
        {!aurora && <OptionGroupField {...props} />}
        {!aurora && <EncryptionFields {...props} />}
        <Header variant="h3">Backup</Header>
        <BackupFields {...props} kind={kind} />
        {aurora && (
          <SpaceBetween size="l">
            <Header variant="h3" info={<InfoLink topic="Encryption" />}>
              Encryption
            </Header>
            <AuroraEncryptionFields {...props} />
          </SpaceBetween>
        )}
        <Header variant="h3">Maintenance</Header>
        <MaintenanceFields {...props} />
        <DeletionProtectionField {...props} />
      </SpaceBetween>
    </ExpandableSection>
  );
}

interface FullConfigurationProps extends VersionFieldProps {
  storage: StorageChoices;
}

/** Every container of "Full configuration", in the console's order for the engine. */
export function FullConfigurationSections({ storage, ...props }: FullConfigurationProps) {
  const { form } = props;
  const aurora = isAuroraEngine(form.engine);
  const kind = resourceKindOf(form.engine);
  return (
    <SpaceBetween size="l">
      <TemplatesSection {...props} />
      {aurora ? (
        <ScalabilityContainer {...props} />
      ) : (
        <Container header={<Header variant="h2">Availability and durability</Header>}>
          <DeploymentField {...props} variant="tiles" />
        </Container>
      )}
      <SettingsContainer {...props} />
      {aurora ? (
        <Container
          header={
            <Header
              variant="h2"
              info={<InfoLink topic="Cluster storage configuration" />}
              description="Choose the storage configuration for the Aurora DB cluster that best fits your application’s price predictability and price performance needs."
            >
              Cluster storage configuration
            </Header>
          }
        >
          <ClusterStorageField {...props} />
        </Container>
      ) : (
        <SpaceBetween size="l">
          <InstanceConfigurationContainer {...props} template={form.template} />
          <StorageContainer {...props} storage={storage} />
        </SpaceBetween>
      )}
      {aurora && (
        <Container header={<Header variant="h2">Availability & durability</Header>}>
          <AuroraReplicaField {...props} />
        </Container>
      )}
      <ConnectivityContainer
        {...props}
        kind={kind}
        show={{
          vpc: true,
          subnetGroup: true,
          publicAccess: true,
          securityGroups: true,
          defaultSecurityGroup: true,
          availabilityZone: !aurora && form.deployment === 'single-az',
          certificate: true,
          dataApi: aurora,
          port: true,
        }}
      />
      <TagsContainer {...props} />
      <MonitoringContainer {...props} />
      <AdditionalConfiguration {...props} />
    </SpaceBetween>
  );
}
