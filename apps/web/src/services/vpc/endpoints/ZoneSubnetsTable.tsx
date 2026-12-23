import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { MISSING_VALUE } from '../../ec2/ec2-format';
import { OptionalLabel } from '../components/OptionalLabel';
import type { SubnetSummary } from '../subnets/subnet-types';
import { useVpcSubnets } from '../subnets/subnets-queries';
import { formatAvailabilityZone } from '../vpc-format';
import type { SubnetChoice } from './endpoint-form';

interface ZoneRow {
  zone: string;
  zoneId: string | null;
  subnets: SubnetSummary[];
  choice: SubnetChoice | undefined;
}

function toZoneRows(
  subnets: readonly SubnetSummary[],
  choices: readonly SubnetChoice[],
): ZoneRow[] {
  const rows = new Map<string, ZoneRow>();
  for (const subnet of subnets) {
    const zone = subnet.availabilityZone ?? MISSING_VALUE;
    const row = rows.get(zone) ?? {
      zone,
      zoneId: subnet.availabilityZoneId,
      subnets: [],
      choice: undefined,
    };
    row.subnets.push(subnet);
    row.choice ??= choices.find((choice) => choice.subnetId === subnet.subnetId);
    rows.set(zone, row);
  }
  return [...rows.values()].sort((a, b) => a.zone.localeCompare(b.zone));
}

function toSubnetOption(subnet: SubnetSummary) {
  return {
    value: subnet.subnetId,
    label: subnet.subnetId,
    description: subnet.name ?? undefined,
    tags: subnet.cidrBlock ? [subnet.cidrBlock] : undefined,
  };
}

interface ZoneSubnetsTableProps {
  vpcId: string | null;
  choices: readonly SubnetChoice[];
  onChange: (choices: SubnetChoice[]) => void;
  /** What the resource does with the subnets. */
  description?: string;
  /** The zones the service is in; every zone when it is left out. */
  serviceZones?: readonly string[];
  /** Adds the column for a fixed address, with its errors by subnet ID. */
  addressErrors?: Readonly<Record<string, string>>;
  errorText?: string;
}

/** The subnets of an endpoint or an attachment: one per Availability Zone, as EC2 allows. */
export function ZoneSubnetsTable({
  vpcId,
  choices,
  onChange,
  description = 'The endpoint gets a network interface in each of these subnets, one per Availability Zone.',
  serviceZones,
  addressErrors,
  errorText,
}: ZoneSubnetsTableProps) {
  const subnets = useVpcSubnets(vpcId ?? undefined, { enabled: vpcId !== null });
  const rows = toZoneRows(vpcId === null ? [] : (subnets.data ?? []), choices);

  function replaceChoice(zone: string, choice: SubnetChoice): void {
    onChange(
      rows.flatMap((row) => {
        if (row.zone === zone) return [choice];
        return row.choice ? [row.choice] : [];
      }),
    );
  }

  function selectZones(selected: readonly ZoneRow[]): void {
    onChange(
      rows
        .filter((row) => selected.some(({ zone }) => zone === row.zone))
        .map((row) => row.choice ?? { subnetId: row.subnets[0]?.subnetId ?? '', ipv4Address: '' }),
    );
  }

  const columns: TableProps.ColumnDefinition<ZoneRow>[] = [
    {
      id: 'zone',
      header: 'Availability Zone',
      cell: (row) => formatAvailabilityZone(row.zone, row.zoneId),
      isRowHeader: true,
    },
    {
      id: 'subnet',
      header: 'Subnet ID',
      cell: (row) => {
        const { choice } = row;
        if (!choice) return MISSING_VALUE;
        const options = row.subnets.map(toSubnetOption);
        return (
          <Select
            ariaLabel={`Subnet in ${row.zone}`}
            options={options}
            selectedOption={options.find((option) => option.value === choice.subnetId) ?? null}
            onChange={({ detail }) =>
              replaceChoice(row.zone, {
                subnetId: detail.selectedOption.value ?? '',
                ipv4Address: '',
              })
            }
            expandToViewport
          />
        );
      },
    },
    {
      id: 'ipv4Address',
      header: <OptionalLabel text="IPv4 address" />,
      cell: ({ zone, choice }) =>
        choice ? (
          <FormField errorText={addressErrors?.[choice.subnetId]}>
            <Input
              ariaLabel={`IPv4 address in ${zone}`}
              placeholder="Assigned automatically"
              value={choice.ipv4Address}
              onChange={({ detail }) =>
                replaceChoice(zone, { ...choice, ipv4Address: detail.value })
              }
            />
          </FormField>
        ) : (
          MISSING_VALUE
        ),
    },
  ];

  if (subnets.error) {
    return (
      <ResourceErrorAlert
        error={subnets.error}
        resourceLabel="subnets"
        onRetry={() => void subnets.refetch()}
      />
    );
  }
  return (
    <Table
      items={rows}
      columnDefinitions={addressErrors ? columns : columns.slice(0, -1)}
      trackBy="zone"
      loading={vpcId !== null && subnets.isPending}
      loadingText="Loading subnets"
      selectionType="multi"
      selectedItems={rows.filter((row) => row.choice)}
      isItemDisabled={(row) =>
        !row.choice && serviceZones !== undefined && !serviceZones.includes(row.zone)
      }
      onSelectionChange={({ detail }) => selectZones(detail.selectedItems)}
      ariaLabels={{
        selectionGroupLabel: 'Availability Zone selection',
        allItemsSelectionLabel: () => 'Select all Availability Zones',
        itemSelectionLabel: (_selection, row) => `Select ${row.zone}`,
      }}
      header={
        <Header variant="h2" counter={`(${choices.length})`} description={description}>
          Subnets
        </Header>
      }
      empty={
        <EmptyState
          title="No subnets"
          description={vpcId === null ? 'Choose a VPC first.' : 'This VPC has no subnets.'}
        />
      }
      footer={errorText && <StatusIndicator type="error">{errorText}</StatusIndicator>}
    />
  );
}
