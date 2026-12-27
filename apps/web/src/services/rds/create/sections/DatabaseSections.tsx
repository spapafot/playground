import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { TagsEditor } from '../../../../components/TagsEditor';
import { isAuroraEngine } from '../../rds-format';
import type { Template } from '../database-form';
import {
  AvailabilityZoneField,
  CertificateField,
  DataApiField,
  PortField,
  PublicAccessField,
  SecurityGroupsField,
  SubnetGroupField,
  VpcField,
} from '../fields/ConnectivityFields';
import type { ResourceKind, VersionFieldProps } from '../fields/field-props';
import { InstanceClassField } from '../fields/InstanceFields';
import {
  LogExportsField,
  MonitoringFields,
  monitoringDescription,
} from '../fields/MonitoringFields';
import { StorageFields } from '../fields/StorageFields';
import type { StorageChoices } from '../use-storage-limits';

/** The containers the create, modify, replica and restore pages share. */

interface InstanceConfigurationProps extends VersionFieldProps {
  template: Template | null;
}

export function InstanceConfigurationContainer({ template, ...props }: InstanceConfigurationProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The DB instance configuration options below are limited to those supported by the engine that you selected above."
        >
          Instance configuration
        </Header>
      }
    >
      {props.form.engineVersion ? (
        <InstanceClassField {...props} template={template} />
      ) : (
        <FormField label="DB instance class" description="Choose an engine version first." />
      )}
    </Container>
  );
}

interface StorageContainerProps extends VersionFieldProps {
  storage: StorageChoices;
  keepsAutoscaling?: boolean;
}

export function StorageContainer({ storage, keepsAutoscaling, ...props }: StorageContainerProps) {
  return (
    <Container header={<Header variant="h2">Storage</Header>}>
      <StorageFields
        {...props}
        storageTypes={storage.storageTypes}
        limits={storage.limits}
        keepsAutoscaling={keepsAutoscaling}
      />
    </Container>
  );
}

export interface ConnectivityOptions {
  vpc?: boolean;
  subnetGroup?: boolean;
  publicAccess?: boolean;
  securityGroups?: boolean;
  /** Preselect the VPC's default security group (Create). */
  defaultSecurityGroup?: boolean;
  availabilityZone?: boolean;
  certificate?: boolean;
  dataApi?: boolean;
  port?: boolean;
}

interface ConnectivityContainerProps extends VersionFieldProps {
  kind: ResourceKind;
  show: ConnectivityOptions;
}

export function ConnectivityContainer({ kind, show, ...props }: ConnectivityContainerProps) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Connectivity" />}>
          Connectivity
        </Header>
      }
    >
      <SpaceBetween size="l">
        {show.vpc && <VpcField {...props} kind={kind} />}
        {show.subnetGroup && <SubnetGroupField {...props} kind={kind} />}
        {show.publicAccess && <PublicAccessField {...props} kind={kind} />}
        {show.securityGroups && (
          <FormField
            label="VPC security group (firewall)"
            info={<InfoLink topic="VPC security group (firewall)" />}
            stretch
          >
            <SecurityGroupsField {...props} selectDefault={show.defaultSecurityGroup} />
          </FormField>
        )}
        {show.availabilityZone && <AvailabilityZoneField {...props} />}
        {show.certificate && <CertificateField {...props} />}
        {show.dataApi && <DataApiField {...props} />}
        {show.port && (
          <ExpandableSection headerText="Additional configuration">
            <PortField {...props} />
          </ExpandableSection>
        )}
      </SpaceBetween>
    </Container>
  );
}

export function TagsContainer({ form, update, errors }: VersionFieldProps) {
  return (
    <Container
      header={
        <Header variant="h2" description="A tag consists of a case-sensitive key-value pair.">
          Tags - <i>optional</i>
        </Header>
      }
    >
      <TagsEditor
        tags={form.tags}
        onChange={(tags) => update({ tags })}
        keyErrors={errors.tags ?? {}}
      />
    </Container>
  );
}

interface MonitoringContainerProps extends VersionFieldProps {
  showKmsKey?: boolean;
  showLogExports?: boolean;
}

export function MonitoringContainer({
  showKmsKey = true,
  showLogExports = true,
  ...props
}: MonitoringContainerProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Monitoring" />}
          description={monitoringDescription(props.form.engine)}
        >
          Monitoring
        </Header>
      }
    >
      <SpaceBetween size="l">
        <MonitoringFields {...props} showKmsKey={showKmsKey} />
        {showLogExports && (props.version?.exportableLogTypes.length ?? 0) > 0 && (
          <ExpandableSection
            headerText="Additional monitoring settings"
            headerDescription="Enhanced Monitoring and CloudWatch Logs"
          >
            <LogExportsField {...props} />
          </ExpandableSection>
        )}
      </SpaceBetween>
    </Container>
  );
}

/** "DB instance" or "DB cluster" for the identifier and the connectivity texts. */
export function resourceKindOf(engine: string): ResourceKind {
  return isAuroraEngine(engine) ? 'cluster' : 'instance';
}
