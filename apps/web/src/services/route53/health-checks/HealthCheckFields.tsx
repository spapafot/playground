import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { useAlarms } from '../../cloudwatch/alarms/alarms-queries';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { useHealthCheckSources } from '../health-checks-queries';
import { useHealthChecks } from '../route53-queries';
import type { InsufficientDataStatus } from '../route53-types';
import {
  type EndpointProtocol,
  HEALTH_CHECKER_REGIONS,
  healthCheckName,
  resourceLabel,
} from './health-check-format';
import type { HealthCheckErrors, HealthCheckValues } from './health-check-form';
import './health-checks.css';
import { CreateSourceModal } from './sources/CreateSourceModal';

/** The status that a source has when health checks can use it. */
const READY_SOURCE_STATUS = 'CREATE_COMPLETED';
const PROTOCOL_OPTIONS = (['HTTP', 'HTTPS', 'TCP'] as const).map((value) => ({
  value,
  label: value,
}));
const REGION_OPTIONS = Object.entries(HEALTH_CHECKER_REGIONS).map(([value, label]) => ({
  value,
  label,
  description: value,
}));
const INSUFFICIENT_DATA_ITEMS: { value: InsufficientDataStatus; label: string }[] = [
  { value: 'LastKnownStatus', label: 'Use last known status' },
  { value: 'Healthy', label: 'Treat as healthy' },
  { value: 'Unhealthy', label: 'Treat as unhealthy' },
];
const ALARM_REGION_OPTION = { value: 'us-east-1', label: 'US East (N. Virginia)' };

export interface HealthCheckFieldsProps {
  values: HealthCheckValues;
  errors: HealthCheckErrors;
  onChange: (change: Partial<HealthCheckValues>) => void;
  /** The health check that is edited. Some of its settings can't be changed. */
  editedId?: string;
}

function ResourceField({ values, errors, onChange }: HealthCheckFieldsProps) {
  return (
    <FormField label="Resource" errorText={errors.resource} stretch>
      <Tiles
        columns={4}
        value={values.resource}
        items={[
          {
            value: 'public',
            label: 'Public endpoint',
            description: 'Establish a connection with the resource to determine its health status.',
          },
          {
            value: 'private',
            label: 'Private endpoint',
            description:
              'Monitor a private endpoint in your VPC or on-premises infrastructure reachable from a VPC.',
          },
          {
            value: 'calculated',
            label: 'Calculated health check',
            description:
              'The status of the health check is based on the status of the other health checks.',
          },
          {
            value: 'alarm',
            label: 'CloudWatch alarm',
            description:
              'The status of the health check is based on the state of a specified CloudWatch alarm.',
          },
        ]}
        onChange={({ detail }) =>
          onChange({ resource: detail.value as HealthCheckValues['resource'] })
        }
      />
    </FormField>
  );
}

function SourceField({ values, errors, onChange }: HealthCheckFieldsProps) {
  const sources = useHealthCheckSources();
  const [isCreating, setIsCreating] = useState(false);
  const options = (sources.data ?? []).map((source) => ({
    value: source.id,
    label: source.name ?? source.id,
    description: `${source.vpcId}, ${source.subnets.length} subnets`,
    disabled: source.status !== READY_SOURCE_STATUS,
    disabledReason: 'The source is not available yet.',
  }));
  const { sourceId } = values;
  return (
    <>
      <FormField
        label="Health check source"
        info={<InfoLink topic="Health check source" />}
        description="Select the health check source in the VPC that can reach your private endpoint. Only sources in the Available status can be used."
        errorText={errors.sourceId}
        secondaryControl={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="refresh"
              ariaLabel="Refresh health check sources"
              formAction="none"
              loading={sources.isFetching && !sources.isPending}
              onClick={() => void sources.refetch()}
            />
            <Button formAction="none" onClick={() => setIsCreating(true)}>
              Create health check source
            </Button>
          </SpaceBetween>
        }
      >
        <Select
          placeholder="Choose a health check source"
          options={options}
          selectedOption={
            sourceId === null
              ? null
              : (options.find(({ value }) => value === sourceId) ?? {
                  value: sourceId,
                  label: sourceId,
                })
          }
          onChange={({ detail }) => onChange({ sourceId: detail.selectedOption.value ?? null })}
          empty="No health check sources"
          {...lookupStatusProps(sources, 'Loading health check sources')}
        />
      </FormField>
      {isCreating && <CreateSourceModal onDismiss={() => setIsCreating(false)} />}
    </>
  );
}

function EndpointFields({ values, errors, onChange, editedId }: HealthCheckFieldsProps) {
  const isEditing = editedId !== undefined;
  const isByIp = values.endpointBy === 'ip';
  return (
    <SpaceBetween size="l">
      <FormField label="Specify endpoint by">
        <RadioGroup
          value={values.endpointBy}
          items={[
            { value: 'ip', label: 'IP address', disabled: isEditing },
            { value: 'domain', label: 'Domain name', disabled: isEditing },
          ]}
          onChange={({ detail }) =>
            onChange({ endpointBy: detail.value as HealthCheckValues['endpointBy'] })
          }
        />
      </FormField>
      <FormField
        label={isByIp ? 'IP address' : 'Domain name'}
        info={<InfoLink topic="Endpoint of a health check" />}
        description="The path can be any value for which your endpoint will return an HTTP status code of 2xx or 3xx when the endpoint is healthy."
        errorText={errors.endpoint}
      >
        <div className="pg-r53-endpoint-row">
          <Select
            ariaLabel="Protocol"
            disabled={isEditing}
            options={PROTOCOL_OPTIONS}
            selectedOption={{ value: values.protocol, label: values.protocol }}
            onChange={({ detail }) =>
              onChange({ protocol: detail.selectedOption.value as EndpointProtocol })
            }
          />
          <Input
            value={values.endpoint}
            spellcheck={false}
            placeholder={
              isByIp
                ? '192.0.2.44:80/path or [2001:db8:1234::1]:80/path'
                : 'www.example.com:443/images'
            }
            onChange={({ detail }) => onChange({ endpoint: detail.value })}
          />
        </div>
      </FormField>
      <FormField
        label="Request interval"
        description="In this time interval you receive one request per health checker."
      >
        <RadioGroup
          value={String(values.requestInterval)}
          items={[
            {
              value: '30',
              label: 'Standard (30 seconds)',
              description:
                'Recommended for most endpoints, where detecting a failure within a few minutes is acceptable.',
              disabled: isEditing,
            },
            {
              value: '10',
              label: 'Fast (10 seconds)',
              description:
                'Best for latency-sensitive endpoints, such as those backing a DNS failover record, that need the quickest possible failover.',
              disabled: isEditing,
            },
          ]}
          onChange={({ detail }) => onChange({ requestInterval: Number(detail.value) })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function CalculatedFields({ values, errors, onChange, editedId }: HealthCheckFieldsProps) {
  const lookup = useHealthChecks();
  const options = (lookup.data ?? [])
    .filter(({ id }) => id !== editedId)
    .map((check) => ({
      value: check.id,
      label: healthCheckName(check),
      description: resourceLabel(check),
    }));
  return (
    <SpaceBetween size="l">
      <FormField
        label="Health checks to monitor"
        info={<InfoLink topic="Calculated health check" />}
        errorText={errors.childIds}
      >
        <Multiselect
          filteringType="auto"
          placeholder="Search for health checks"
          options={options}
          selectedOptions={values.childIds.map(
            (id) => options.find(({ value }) => value === id) ?? { value: id, label: id },
          )}
          onChange={({ detail }) =>
            onChange({ childIds: detail.selectedOptions.map(({ value }) => value ?? '') })
          }
          empty="No health checks"
          deselectAriaLabel={({ label }) => `Remove ${label ?? ''}`}
          {...lookupStatusProps(lookup, 'Loading health checks')}
        />
      </FormField>
      <FormField label="Report healthy when">
        <RadioGroup
          value={values.healthyWhen}
          items={[
            { value: 'all', label: 'All health checks are healthy' },
            {
              value: 'minimum',
              label: 'A minimum number of health checks that must be considered healthy',
            },
          ]}
          onChange={({ detail }) =>
            onChange({ healthyWhen: detail.value as HealthCheckValues['healthyWhen'] })
          }
        />
      </FormField>
      {values.healthyWhen === 'minimum' && (
        <FormField
          label="Minimum number of healthy health checks"
          constraintText="With 0, the health check is always healthy."
          errorText={errors.minimum}
        >
          <Input
            type="number"
            value={values.minimum}
            onChange={({ detail }) => onChange({ minimum: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function AlarmFields({ values, errors, onChange }: HealthCheckFieldsProps) {
  const alarms = useAlarms();
  // Route 53 takes alarms on one metric only, neither composite nor log alarms
  const options = (alarms.data ?? [])
    .filter(({ type, metricName }) => type === 'MetricAlarm' && metricName !== null)
    .map(({ name, namespace, metricName }) => ({
      value: name,
      label: name,
      description: `${namespace ?? ''} ${metricName ?? ''}`,
    }));
  const { alarmName, alarmRegion } = values;
  return (
    <SpaceBetween size="l">
      <FormField
        label="CloudWatch Region"
        description="The CloudWatch Region that contains the alarm that you want Route 53 to use for this health check."
      >
        <Select
          options={[ALARM_REGION_OPTION]}
          selectedOption={
            alarmRegion === ALARM_REGION_OPTION.value
              ? ALARM_REGION_OPTION
              : { value: alarmRegion, label: alarmRegion }
          }
          onChange={({ detail }) =>
            onChange({ alarmRegion: detail.selectedOption.value ?? alarmRegion })
          }
        />
      </FormField>
      <FormField
        label="CloudWatch alarm"
        info={<InfoLink topic="CloudWatch alarm" />}
        description="Choose the alarm that determines the status of this health check."
        errorText={errors.alarmName}
        secondaryControl={
          <Button
            iconName="refresh"
            ariaLabel="Refresh alarms"
            formAction="none"
            loading={alarms.isFetching && !alarms.isPending}
            onClick={() => void alarms.refetch()}
          />
        }
        constraintText={
          <RouterLink href={cloudwatchPaths.createAlarm}>Create a new CloudWatch alarm</RouterLink>
        }
      >
        <Select
          filteringType="auto"
          placeholder="Select CloudWatch alarm"
          options={options}
          selectedOption={
            alarmName === null
              ? null
              : (options.find(({ value }) => value === alarmName) ?? {
                  value: alarmName,
                  label: alarmName,
                })
          }
          onChange={({ detail }) => onChange({ alarmName: detail.selectedOption.value ?? null })}
          empty="No alarms"
          {...lookupStatusProps(alarms, 'Loading alarms')}
        />
      </FormField>
      <FormField
        label="Health check status for INSUFFICIENT state alarm"
        description="When the alarm is in the OK state, the status is healthy. When the alarm is in the ALARM state, the status is unhealthy."
      >
        <RadioGroup
          value={values.insufficientDataStatus}
          items={INSUFFICIENT_DATA_ITEMS}
          onChange={({ detail }) =>
            onChange({ insufficientDataStatus: detail.value as InsufficientDataStatus })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}

function SwitchFields({ values, onChange }: HealthCheckFieldsProps) {
  return (
    <SpaceBetween size="l">
      <Checkbox
        checked={values.isInverted}
        description="Causes Route 53 to invert the status of a health check. For example, a health check that is healthy is considered unhealthy."
        onChange={({ detail }) => onChange({ isInverted: detail.checked })}
      >
        Invert health check status
      </Checkbox>
      <Checkbox
        checked={values.isDisabled}
        description="Causes Route 53 to stop monitoring health of the specified endpoint, CloudWatch alarm, or other health checks. You can force a failover by inverting the health check status."
        onChange={({ detail }) => onChange({ isDisabled: detail.checked })}
      >
        Disable health check
      </Checkbox>
    </SpaceBetween>
  );
}

function StringMatchingFields({ values, errors, onChange, editedId }: HealthCheckFieldsProps) {
  return (
    <SpaceBetween size="xs">
      <Checkbox
        checked={values.matchesString}
        disabled={editedId !== undefined}
        description="Search the response body for a specified search string. The endpoint is considered healthy if the entire value appears within the first 5120 bytes of the response body."
        onChange={({ detail }) => onChange({ matchesString: detail.checked })}
      >
        String matching
      </Checkbox>
      {values.matchesString && (
        <FormField label="Search string" errorText={errors.searchString}>
          <Input
            value={values.searchString}
            placeholder="example"
            onChange={({ detail }) => onChange({ searchString: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function AdditionalConfigurations(props: HealthCheckFieldsProps) {
  const { values, errors, onChange, editedId } = props;
  const isPublic = values.resource === 'public';
  const isHttp = values.protocol !== 'TCP';
  return (
    <ExpandableSection
      variant="container"
      headerText="Additional configurations"
      defaultExpanded
      headingTagOverride="h2"
    >
      <SpaceBetween size="l">
        <FormField
          label="Failure threshold"
          info={<InfoLink topic="Failure threshold" />}
          description="The number of consecutive health check failures that is considered unhealthy."
          errorText={errors.failureThreshold}
        >
          <Input
            type="number"
            value={values.failureThreshold}
            onChange={({ detail }) => onChange({ failureThreshold: detail.value })}
          />
        </FormField>
        {isHttp && <StringMatchingFields {...props} />}
        {isPublic && (
          <Checkbox
            checked={values.measuresLatency}
            disabled={editedId !== undefined}
            description="Display latency graphs on the health checks details page. You can't edit this setting after creation. The emulator keeps the setting, but measures no latency."
            onChange={({ detail }) => onChange({ measuresLatency: detail.checked })}
          >
            Latency graphs
          </Checkbox>
        )}
        <SwitchFields {...props} />
        {values.protocol === 'HTTPS' && (
          <Checkbox
            checked={values.sendsServerName}
            description="Specify whether you want Amazon Route 53 to send the host name to the endpoint during TLS negotiation. This allows the endpoint to respond to the HTTPS request with the applicable SSL/TLS certificate."
            onChange={({ detail }) => onChange({ sendsServerName: detail.checked })}
          >
            Server Name Indication (SNI)
          </Checkbox>
        )}
        {values.endpointBy === 'ip' && isHttp && (
          <FormField
            label={
              <>
                Host name - <i>optional</i>
              </>
            }
            description="This value is passed to the endpoint in a Host header."
          >
            <Input
              value={values.hostName}
              placeholder="example.com"
              spellcheck={false}
              onChange={({ detail }) => onChange({ hostName: detail.value })}
            />
          </FormField>
        )}
        {isPublic && (
          <FormField
            label="Health checker Regions"
            description="Check the endpoint from a minimum of three selected Regions."
            errorText={errors.regions}
          >
            <Multiselect
              placeholder={`All Regions (${REGION_OPTIONS.length})`}
              options={REGION_OPTIONS}
              selectedOptions={values.regions.map(
                (region) =>
                  REGION_OPTIONS.find(({ value }) => value === region) ?? {
                    value: region,
                    label: region,
                  },
              )}
              onChange={({ detail }) =>
                onChange({ regions: detail.selectedOptions.map(({ value }) => value ?? '') })
              }
              deselectAriaLabel={({ label }) => `Remove ${label ?? ''}`}
            />
          </FormField>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}

/** The containers of the form, but its tags. */
export function HealthCheckFields(props: HealthCheckFieldsProps) {
  const { values, errors, onChange, editedId } = props;
  const isEditing = editedId !== undefined;
  const isEndpoint = values.resource === 'public' || values.resource === 'private';
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Configuration</Header>}>
        <SpaceBetween size="l">
          <FormField
            label={
              <>
                Name - <i>optional</i>
              </>
            }
            description="A friendly name that lets you easily find a health check in the dashboard."
            constraintText="Must have 1-256 characters. Valid characters: A-Z, a-z, 0-9, - (hyphen), and _ (underscore)."
            errorText={errors.name}
          >
            <Input
              value={values.name}
              placeholder="Enter a name"
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          {!isEditing && <ResourceField {...props} />}
          {values.resource === 'private' && <SourceField {...props} />}
          {isEndpoint && <EndpointFields {...props} />}
          {values.resource === 'calculated' && <CalculatedFields {...props} />}
          {values.resource === 'alarm' && <AlarmFields {...props} />}
          {/* Not on the form that creates these two, so that they can be changed on this one */}
          {isEditing && !isEndpoint && (
            <SwitchFields values={values} errors={errors} onChange={onChange} />
          )}
        </SpaceBetween>
      </Container>
      {isEndpoint && <AdditionalConfigurations {...props} />}
    </SpaceBetween>
  );
}
