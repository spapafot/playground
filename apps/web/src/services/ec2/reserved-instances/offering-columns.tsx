import type { TableProps } from '@cloudscape-design/components/table';

import { formatStateLabel, formatValue } from '../ec2-format';
import { effectiveRate, formatPrice, termLabel } from './reserved-instances-rules';
import type { ReservedInstancesOffering } from './reserved-instances-types';

/** What an offering is, for the search results of a purchase and of an exchange. */
export const OFFERING_COLUMNS: TableProps.ColumnDefinition<ReservedInstancesOffering>[] = [
  {
    id: 'instanceType',
    header: 'Instance type',
    cell: (offering) => formatValue(offering.instanceType),
    isRowHeader: true,
  },
  {
    id: 'zone',
    header: 'Availability Zone',
    cell: (offering) => formatValue(offering.availabilityZone),
  },
  { id: 'term', header: 'Term', cell: (offering) => termLabel(offering.termSeconds) },
  {
    id: 'rate',
    header: 'Effective rate',
    cell: (offering) => formatPrice(effectiveRate(offering), offering.currencyCode),
  },
  {
    id: 'upfront',
    header: 'Upfront price',
    cell: (offering) => formatPrice(offering.fixedPrice, offering.currencyCode),
  },
  {
    id: 'hourly',
    header: 'Hourly rate',
    cell: (offering) => formatPrice(offering.hourlyPrice, offering.currencyCode),
  },
  {
    id: 'payment',
    header: 'Payment option',
    cell: (offering) => formatValue(offering.offeringType),
  },
  {
    id: 'class',
    header: 'Offering class',
    cell: (offering) => formatStateLabel(offering.offeringClass),
  },
];
