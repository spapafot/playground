import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';

import { CertificateArn } from '../../../components/CertificateArn';
import { RouterLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { formatDetailDate, formatValue } from '../../ec2/ec2-format';
import { SecretValue } from '../../iam/components/SecretValue';
import { BlocksTable } from '../components/BlocksTable';
import { formatEnabled } from '../vpc-format';
import {
  DPD_TIMEOUT_ACTIONS,
  STARTUP_ACTIONS,
  trimLogGroupArn,
  TUNNEL_LIST_FIELDS,
  TUNNEL_LOG_FIELDS,
  TUNNEL_NUMBER_FIELDS,
} from './tunnel-form';
import type { TunnelLog, TunnelSettings, VpnTunnel } from './vpn-connections-api';

const OPTION_COLUMNS = 4;

interface NumberedTunnel extends VpnTunnel {
  tunnelNumber: number;
}

const COLUMNS: TableProps.ColumnDefinition<NumberedTunnel>[] = [
  {
    id: 'number',
    header: 'Tunnel number',
    cell: ({ tunnelNumber }) => `Tunnel ${tunnelNumber}`,
    isRowHeader: true,
  },
  { id: 'outside', header: 'Outside IP address', cell: (tunnel) => tunnel.outsideIpAddress },
  {
    id: 'inside',
    header: 'Inside CIDR',
    cell: (tunnel) => formatValue(tunnel.settings.insideCidr),
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) =>
      status ? (
        <StatusIndicator type={status === 'UP' ? 'success' : 'error'}>
          {status === 'UP' ? 'Up' : 'Down'}
        </StatusIndicator>
      ) : (
        '-'
      ),
  },
  {
    id: 'lastStatusChange',
    header: 'Last status change',
    cell: (tunnel) => formatDetailDate(tunnel.lastStatusChange),
  },
  {
    id: 'certificateArn',
    header: 'Certificate ARN',
    cell: (tunnel) => <CertificateArn arn={tunnel.certificateArn} />,
  },
  { id: 'details', header: 'Details', cell: (tunnel) => formatValue(tunnel.statusMessage) },
];

function labelOf(options: ReadonlyArray<{ value: string; label: string }>, value?: string) {
  return options.find((option) => option.value === value)?.label ?? formatValue(value);
}

function TunnelLogValue({ log }: { log: TunnelLog | null | undefined }) {
  if (!log) return <>{formatEnabled(false)}</>;
  const logGroupName = trimLogGroupArn(log.logGroupArn).split(':log-group:')[1] ?? log.logGroupArn;
  return (
    <>
      <RouterLink href={cloudwatchPaths.logGroup(logGroupName)}>{logGroupName}</RouterLink> (
      {log.outputFormat})
    </>
  );
}

function TunnelOptions({ settings }: { settings: TunnelSettings }) {
  return (
    <KeyValuePairs
      columns={OPTION_COLUMNS}
      items={[
        {
          label: 'Pre-shared key',
          value: settings.preSharedKey ? (
            <SecretValue label="Pre-shared key" value={settings.preSharedKey} />
          ) : (
            '-'
          ),
        },
        ...TUNNEL_LIST_FIELDS.map(({ key, label }) => ({
          label,
          value: formatValue(settings[key]?.join(', ')),
        })),
        ...TUNNEL_NUMBER_FIELDS.map(({ key, label }) => ({
          label,
          value: formatValue(settings[key]),
        })),
        {
          label: 'DPD timeout action',
          value: labelOf(DPD_TIMEOUT_ACTIONS, settings.dpdTimeoutAction),
        },
        { label: 'Startup action', value: labelOf(STARTUP_ACTIONS, settings.startupAction) },
        {
          label: 'Tunnel endpoint lifecycle',
          value: formatEnabled(settings.enableLifecycleControl),
        },
        ...TUNNEL_LOG_FIELDS.map(({ key, label }) => ({
          label,
          value: <TunnelLogValue log={settings[key]} />,
        })),
      ]}
    />
  );
}

/** The status of both tunnels, with every option of each one below. */
export function TunnelDetailsTab({ tunnels }: { tunnels: readonly VpnTunnel[] }) {
  const numbered = tunnels.map((tunnel, index) => ({ ...tunnel, tunnelNumber: index + 1 }));
  return (
    <SpaceBetween size="l">
      <BlocksTable
        title="Tunnel state"
        blocks={numbered}
        columns={COLUMNS}
        getKey={(tunnel) => tunnel.outsideIpAddress}
        emptyTitle="No tunnels"
        emptyDescription="A deleted VPN connection has no tunnels."
      />
      {numbered.map(({ outsideIpAddress, tunnelNumber, settings }) => (
        <ExpandableSection
          key={outsideIpAddress}
          variant="container"
          headerText={`Tunnel ${tunnelNumber} options`}
        >
          <TunnelOptions settings={settings} />
        </ExpandableSection>
      ))}
    </SpaceBetween>
  );
}
