import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { resourceHref } from '../../../resource-pages';
import { secretsManagerPaths } from '../../../secretsmanager/secretsmanager-paths';
import { ssmPaths } from '../../../ssm/ssm-paths';
import { formatCpuUnits, formatMemoryMib } from '../task-definitions-format';
import type { ContainerDefinition } from '../task-definitions-types';

function formatMemoryLimits(container: ContainerDefinition): string {
  if (!container.memory && !container.memoryReservation) return EMPTY_VALUE;
  return `${formatMemoryMib(container.memory)} / ${formatMemoryMib(container.memoryReservation)}`;
}

function formatPortMappings(container: ContainerDefinition): string {
  const mappings = container.portMappings ?? [];
  if (mappings.length === 0) return EMPTY_VALUE;
  return mappings
    .map((mapping) => `${mapping.containerPort}/${mapping.protocol ?? 'tcp'}`)
    .join(', ');
}

/** One value per line, or "-" for none. */
function lines(values: string[]): ReactNode {
  if (values.length === 0) return EMPTY_VALUE;
  return (
    <>
      {values.map((value) => (
        <div key={value}>{value}</div>
      ))}
    </>
  );
}

function textOrEmpty(value: string | number | undefined): string {
  return value === undefined || value === '' ? EMPTY_VALUE : String(value);
}

/**
 * An environment variable reads a secret by its ARN, and a parameter by its ARN or its name. The
 * name can end in ":<version or label>".
 */
function ValueSource({ valueFrom }: { valueFrom: string | undefined }) {
  if (!valueFrom) return EMPTY_VALUE;
  const href = valueFrom.startsWith('arn:')
    ? resourceHref(valueFrom)
    : ssmPaths.parameter(valueFrom.split(':')[0] ?? '');
  return href ? <RouterLink href={href}>{valueFrom}</RouterLink> : valueFrom;
}

function EnvironmentVariables({ environment = [], secrets = [] }: ContainerDefinition) {
  if (environment.length + secrets.length === 0) return EMPTY_VALUE;
  return (
    <>
      {environment.map(({ name, value }) => (
        <div key={name}>{`${name}=${value ?? ''}`}</div>
      ))}
      {secrets.map(({ name, valueFrom }) => (
        <div key={name}>
          {name} (from <ValueSource valueFrom={valueFrom} />)
        </div>
      ))}
    </>
  );
}

/** The secret with the credentials, by its ARN or its name. */
function RegistryCredentials({ secret }: { secret: string | undefined }) {
  if (!secret) return EMPTY_VALUE;
  return <RouterLink href={secretsManagerPaths.secret(secret)}>{secret}</RouterLink>;
}

function ContainerDetails({ container }: { container: ContainerDefinition }) {
  const logConfiguration = container.logConfiguration;
  const healthCheck = container.healthCheck;
  return (
    <KeyValuePairs
      columns={3}
      items={[
        {
          label: 'Environment variables',
          value: <EnvironmentVariables {...container} />,
        },
        {
          label: 'Environment files',
          value: lines((container.environmentFiles ?? []).map((file) => file.value ?? '')),
        },
        {
          label: 'Log configuration',
          value: logConfiguration
            ? lines([
                `Log driver: ${logConfiguration.logDriver ?? EMPTY_VALUE}`,
                ...Object.entries(logConfiguration.options ?? {}).map(
                  ([key, value]) => `${key}: ${value}`,
                ),
              ])
            : EMPTY_VALUE,
        },
        {
          label: 'Health check',
          value: healthCheck
            ? lines([
                `Command: ${(healthCheck.command ?? []).join(', ')}`,
                `Interval: ${textOrEmpty(healthCheck.interval)}`,
                `Timeout: ${textOrEmpty(healthCheck.timeout)}`,
                `Start period: ${textOrEmpty(healthCheck.startPeriod)}`,
                `Retries: ${textOrEmpty(healthCheck.retries)}`,
              ])
            : EMPTY_VALUE,
        },
        {
          label: 'Restart policy',
          value: container.restartPolicy?.enabled ? 'Turned on' : 'Turned off',
        },
        {
          label: 'Startup dependency ordering',
          value: lines(
            (container.dependsOn ?? []).map(
              (dependency) => `${dependency.containerName}: ${dependency.condition}`,
            ),
          ),
        },
        { label: 'Entry point', value: textOrEmpty(container.entryPoint?.join(',')) },
        { label: 'Command', value: textOrEmpty(container.command?.join(',')) },
        { label: 'Working directory', value: textOrEmpty(container.workingDirectory) },
        { label: 'Start timeout', value: textOrEmpty(container.startTimeout) },
        { label: 'Stop timeout', value: textOrEmpty(container.stopTimeout) },
        {
          label: 'Read only root file system',
          value: container.readonlyRootFilesystem ? 'Yes' : 'No',
        },
        {
          label: 'Ulimits',
          value: lines(
            (container.ulimits ?? []).map(
              (ulimit) => `${ulimit.name}: ${ulimit.softLimit} / ${ulimit.hardLimit}`,
            ),
          ),
        },
        {
          label: 'Docker labels',
          value: lines(
            Object.entries(container.dockerLabels ?? {}).map(([key, value]) => `${key}=${value}`),
          ),
        },
        {
          label: 'Private registry',
          value: (
            <RegistryCredentials secret={container.repositoryCredentials?.credentialsParameter} />
          ),
        },
      ]}
    />
  );
}

/** The containers of the revision and each one's settings (built without a capture). */
export function ContainersTab({ containers }: { containers: ContainerDefinition[] }) {
  return (
    <SpaceBetween size="l">
      <Table
        items={containers}
        trackBy="name"
        variant="container"
        header={<Header counter={`(${containers.length})`}>Containers</Header>}
        empty={<EmptyState title="No containers" description="No containers to display." />}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Container name',
            cell: (container) => container.name ?? EMPTY_VALUE,
            isRowHeader: true,
          },
          { id: 'image', header: 'Image', cell: (container) => container.image ?? EMPTY_VALUE },
          {
            id: 'essential',
            header: 'Essential',
            cell: (container) => (container.essential === false ? 'No' : 'Yes'),
          },
          {
            id: 'cpu',
            header: 'CPU',
            cell: (container) => (container.cpu ? formatCpuUnits(container.cpu) : EMPTY_VALUE),
          },
          {
            id: 'memory',
            header: 'Memory hard/soft limit',
            cell: formatMemoryLimits,
          },
          { id: 'ports', header: 'Port mappings', cell: formatPortMappings },
        ]}
      />
      {containers.map((container) => (
        <ExpandableSection
          key={container.name}
          variant="container"
          headerText={container.name ?? EMPTY_VALUE}
        >
          <ContainerDetails container={container} />
        </ExpandableSection>
      ))}
    </SpaceBetween>
  );
}
