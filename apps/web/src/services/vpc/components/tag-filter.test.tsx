import type { PropertyFilterQuery } from '@cloudscape-design/collection-hooks';
import Table from '@cloudscape-design/components/table';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { TAG_FILTER_PROPERTY, useTagFilterRows } from './tag-filter';

interface Gateway {
  id: string;
  vpcId: string | null;
  tags: { key: string; value: string }[];
}

const GATEWAYS: Gateway[] = [
  { id: 'igw-a', vpcId: 'vpc-default', tags: [] },
  { id: 'igw-b', vpcId: 'vpc-app', tags: [{ key: 'team', value: 'payments' }] },
];

// The VPC lists give every property ":" so free text searches it, plus the Tag property
const PROPERTIES = [
  { key: 'id', propertyLabel: 'ID', groupValuesLabel: 'ID values', operators: [':', '=', '!='] },
  {
    key: 'vpcId',
    propertyLabel: 'VPC ID',
    groupValuesLabel: 'VPC ID values',
    operators: [':', '=', '!='],
  },
  TAG_FILTER_PROPERTY,
];

function freeText(value: string): PropertyFilterQuery {
  return { operation: 'and', tokens: [{ operator: ':', value }] };
}

function GatewayTable({ query }: { query: PropertyFilterQuery }) {
  const rows = useTagFilterRows(GATEWAYS);
  const { items, collectionProps } = useEc2Collection(rows, {
    filteringProperties: PROPERTIES,
    filteringPlaceholder: 'Find internet gateways by attribute or tag',
    empty: 'No gateways',
    trackBy: 'id',
    defaultQuery: query,
  });
  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={[{ id: 'id', header: 'ID', cell: (row) => row.id }]}
    />
  );
}

describe('useTagFilterRows', () => {
  it('should let free text match a VPC ID', () => {
    // Act
    render(<GatewayTable query={freeText('vpc-default')} />);

    // Assert
    expect(screen.getByText('igw-a')).toBeInTheDocument();
    expect(screen.queryByText('igw-b')).not.toBeInTheDocument();
  });

  it('should let free text match a tag value', () => {
    // Act
    render(<GatewayTable query={freeText('payments')} />);

    // Assert
    expect(screen.getByText('igw-b')).toBeInTheDocument();
    expect(screen.queryByText('igw-a')).not.toBeInTheDocument();
  });

  it('should match the Tag property as "key: value"', () => {
    // Act
    render(
      <GatewayTable
        query={{
          operation: 'and',
          tokens: [{ propertyKey: 'tagValues', operator: '=', value: 'team: payments' }],
        }}
      />,
    );

    // Assert
    expect(screen.getByText('igw-b')).toBeInTheDocument();
    expect(screen.queryByText('igw-a')).not.toBeInTheDocument();
  });
});
