import type { PropertyFilterProperty } from '@cloudscape-design/collection-hooks';
import Link from '@cloudscape-design/components/link';
import type { TableProps } from '@cloudscape-design/components/table';

import { formatValue, MISSING_VALUE } from '../ec2-format';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';

const TEXT_OPERATORS = ['=', '!=', ':', '!:'] as const;
const NUMBER_OPERATORS = ['=', '!=', '>', '<', '>=', '<='] as const;
/** "0.0116 USD per Hour" starts with the amount. */
const PRICE_PATTERN = /^\d+(?:\.\d+)?/;

/**
 * A table row: the type plus flat copies of the nested values, because the property filter and
 * the sorting only read top-level properties.
 */
export type InstanceTypeRow = InstanceTypeSummary & {
  linuxPrice: string | null;
  windowsPrice: string | null;
  susePrice: string | null;
  rhelPrice: string | null;
  ubuntuProPrice: string | null;
  zones: string;
  hypervisor: string | null;
  bareMetal: boolean | null;
  cores: number | null;
  threadsPerCore: number | null;
  sustainedClockSpeedGhz: number | null;
  gpus: number | null;
  maximumNetworkInterfaces: number | null;
  ipv6Support: boolean | null;
  hibernationSupport: boolean | null;
  burstablePerformanceSupport: boolean | null;
  ebsOptimizationSupport: string | null;
  enaSupport: string | null;
};

export function toInstanceTypeRow(type: InstanceTypeSummary): InstanceTypeRow {
  return {
    ...type,
    linuxPrice: type.onDemandPricing.linux,
    windowsPrice: type.onDemandPricing.windows,
    susePrice: type.onDemandPricing.suse,
    rhelPrice: type.onDemandPricing.rhel,
    ubuntuProPrice: type.onDemandPricing.ubuntuPro,
    zones: type.availabilityZones.join(', '),
    hypervisor: type.details.hypervisor,
    bareMetal: type.details.bareMetal,
    cores: type.details.cores,
    threadsPerCore: type.details.threadsPerCore,
    sustainedClockSpeedGhz: type.details.sustainedClockSpeedGhz,
    gpus: type.details.gpus,
    maximumNetworkInterfaces: type.details.maximumNetworkInterfaces,
    ipv6Support: type.details.ipv6Support,
    hibernationSupport: type.details.hibernationSupport,
    burstablePerformanceSupport: type.details.burstablePerformanceSupport,
    ebsOptimizationSupport: type.details.ebsOptimizationSupport,
    enaSupport: type.details.enaSupport,
  };
}

/** The console shows "-" where the export has 0 GB of instance storage. */
export function formatStorage(storageGb: number | null): string {
  return storageGb ? String(storageGb) : MISSING_VALUE;
}

function priceAmount(price: string | null): number {
  const match = price?.match(PRICE_PATTERN);
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY;
}

/** Prices sort by amount; types without a price come last. */
function byPrice(
  field: 'linuxPrice' | 'windowsPrice' | 'susePrice' | 'rhelPrice' | 'ubuntuProPrice',
) {
  return (first: InstanceTypeRow, second: InstanceTypeRow) =>
    priceAmount(first[field]) - priceAmount(second[field]);
}

function property(
  key: keyof InstanceTypeRow,
  propertyLabel: string,
  operators: readonly string[] = TEXT_OPERATORS,
): PropertyFilterProperty {
  return {
    key,
    propertyLabel,
    groupValuesLabel: `${propertyLabel} values`,
    operators: [...operators],
  };
}

export const INSTANCE_TYPE_FILTERING_PROPERTIES: readonly PropertyFilterProperty[] = [
  property('instanceType', 'Instance type'),
  property('family', 'Family'),
  property('freeTierEligible', 'Free tier eligible', ['=', '!=']),
  property('currentGeneration', 'Current generation', ['=', '!=']),
  property('vcpus', 'vCPUs', NUMBER_OPERATORS),
  property('architecture', 'Architecture'),
  property('memoryGiB', 'Memory (GiB)', NUMBER_OPERATORS),
  property('storageType', 'Storage type'),
  property('networkPerformance', 'Network performance'),
  property('zones', 'Availability zones'),
  property('hypervisor', 'Hypervisor'),
];

type Column = TableProps.ColumnDefinition<InstanceTypeRow> & { id: string; header: string };

/** The 10 columns of the captured page, in its order. */
export const DEFAULT_INSTANCE_TYPE_COLUMN_IDS = [
  'instanceType',
  'freeTierEligible',
  'vcpus',
  'architecture',
  'memoryGiB',
  'storageGb',
  'storageType',
  'networkPerformance',
  'windowsPrice',
  'linuxPrice',
] as const;

export const INSTANCE_TYPE_COLUMNS: readonly Column[] = [
  {
    id: 'instanceType',
    width: 170,
    header: 'Instance type',
    cell: (item) => item.instanceType,
    sortingField: 'instanceType',
    isRowHeader: true,
  },
  {
    id: 'freeTierEligible',
    width: 150,
    header: 'Free tier eligible',
    cell: (item) => String(item.freeTierEligible),
    sortingField: 'freeTierEligible',
  },
  {
    id: 'vcpus',
    width: 100,
    header: 'vCPUs',
    cell: (item) => formatValue(item.vcpus),
    sortingField: 'vcpus',
  },
  {
    id: 'architecture',
    width: 130,
    header: 'Architecture',
    cell: (item) => formatValue(item.architecture),
    sortingField: 'architecture',
  },
  {
    id: 'memoryGiB',
    width: 140,
    header: 'Memory (GiB)',
    cell: (item) => formatValue(item.memoryGiB),
    sortingField: 'memoryGiB',
  },
  {
    id: 'storageGb',
    width: 130,
    header: 'Storage (GB)',
    cell: (item) => formatStorage(item.storageGb),
    sortingField: 'storageGb',
  },
  {
    id: 'storageType',
    width: 130,
    header: 'Storage type',
    cell: (item) => formatValue(item.storageType),
    sortingField: 'storageType',
  },
  {
    id: 'networkPerformance',
    width: 190,
    header: 'Network performance',
    cell: (item) => formatValue(item.networkPerformance),
    sortingField: 'networkPerformance',
  },
  {
    id: 'windowsPrice',
    width: 230,
    header: 'On-Demand Windows pricing',
    cell: (item) => formatValue(item.windowsPrice),
    sortingComparator: byPrice('windowsPrice'),
  },
  {
    id: 'linuxPrice',
    width: 220,
    header: 'On-Demand Linux pricing',
    cell: (item) => formatValue(item.linuxPrice),
    sortingComparator: byPrice('linuxPrice'),
  },
  {
    id: 'family',
    width: 110,
    header: 'Family',
    cell: (item) => item.family,
    sortingField: 'family',
  },
  {
    id: 'currentGeneration',
    width: 170,
    header: 'Current generation',
    cell: (item) => String(item.currentGeneration),
    sortingField: 'currentGeneration',
  },
  {
    id: 'susePrice',
    width: 210,
    header: 'On-Demand SUSE pricing',
    cell: (item) => formatValue(item.susePrice),
    sortingComparator: byPrice('susePrice'),
  },
  {
    id: 'rhelPrice',
    width: 210,
    header: 'On-Demand RHEL pricing',
    cell: (item) => formatValue(item.rhelPrice),
    sortingComparator: byPrice('rhelPrice'),
  },
  {
    id: 'ubuntuProPrice',
    width: 240,
    header: 'On-Demand Ubuntu Pro pricing',
    cell: (item) => formatValue(item.ubuntuProPrice),
    sortingComparator: byPrice('ubuntuProPrice'),
  },
  {
    id: 'zones',
    width: 220,
    header: 'Availability zones',
    cell: (item) => formatValue(item.zones),
  },
  {
    id: 'bareMetal',
    width: 120,
    header: 'Bare metal',
    cell: (item) => formatValue(item.bareMetal),
    sortingField: 'bareMetal',
  },
  {
    id: 'hypervisor',
    width: 120,
    header: 'Hypervisor',
    cell: (item) => formatValue(item.hypervisor),
    sortingField: 'hypervisor',
  },
  {
    id: 'cores',
    width: 90,
    header: 'Cores',
    cell: (item) => formatValue(item.cores),
    sortingField: 'cores',
  },
  {
    id: 'threadsPerCore',
    width: 150,
    header: 'Threads per core',
    cell: (item) => formatValue(item.threadsPerCore),
    sortingField: 'threadsPerCore',
  },
  {
    id: 'sustainedClockSpeedGhz',
    width: 230,
    header: 'Sustained clock speed (GHz)',
    cell: (item) => formatValue(item.sustainedClockSpeedGhz),
    sortingField: 'sustainedClockSpeedGhz',
  },
  {
    id: 'gpus',
    width: 90,
    header: 'GPUs',
    cell: (item) => formatValue(item.gpus),
    sortingField: 'gpus',
  },
  {
    id: 'maximumNetworkInterfaces',
    width: 240,
    header: 'Maximum network interfaces',
    cell: (item) => formatValue(item.maximumNetworkInterfaces),
    sortingField: 'maximumNetworkInterfaces',
  },
  {
    id: 'ipv6Support',
    width: 130,
    header: 'IPv6 support',
    cell: (item) => formatValue(item.ipv6Support),
    sortingField: 'ipv6Support',
  },
  {
    id: 'hibernationSupport',
    width: 180,
    header: 'Hibernation support',
    cell: (item) => formatValue(item.hibernationSupport),
    sortingField: 'hibernationSupport',
  },
  {
    id: 'burstablePerformanceSupport',
    width: 250,
    header: 'Burstable performance support',
    cell: (item) => formatValue(item.burstablePerformanceSupport),
    sortingField: 'burstablePerformanceSupport',
  },
  {
    id: 'ebsOptimizationSupport',
    width: 220,
    header: 'EBS optimization support',
    cell: (item) => formatValue(item.ebsOptimizationSupport),
    sortingField: 'ebsOptimizationSupport',
  },
  {
    id: 'enaSupport',
    width: 130,
    header: 'ENA support',
    cell: (item) => formatValue(item.enaSupport),
    sortingField: 'enaSupport',
  },
];

/** The columns with the type name as a link that opens the type's details, as captured. */
export function instanceTypeColumns(onOpen: (row: InstanceTypeRow) => void): Column[] {
  return INSTANCE_TYPE_COLUMNS.map((column) =>
    column.id === 'instanceType'
      ? {
          ...column,
          cell: (item: InstanceTypeRow) => (
            <Link variant="primary" onFollow={() => onOpen(item)}>
              {item.instanceType}
            </Link>
          ),
        }
      : column,
  );
}
