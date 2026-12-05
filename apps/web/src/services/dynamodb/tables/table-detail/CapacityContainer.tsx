import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { useFollowLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatBillingMode } from '../../dynamodb-format';
import { dynamodbPaths } from '../../dynamodb-paths';
import type { TableDetail } from '../../dynamodb-types';

const UNITS_COLUMNS = 2;

function formatUnits(units: number | null): string {
  return units === null ? EMPTY_VALUE : String(units);
}

export function CapacityContainer({ table }: { table: TableDetail }) {
  const followLink = useFollowLink();
  const isProvisioned = table.billingMode === 'PROVISIONED';

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Read/write capacity" />}
          description="The read/write capacity mode controls how you are charged for read and write throughput and how you manage capacity."
          actions={
            <Button href={dynamodbPaths.editCapacity(table.name)} onFollow={followLink}>
              Edit
            </Button>
          }
        >
          Read/write capacity
        </Header>
      }
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={1}
          items={[{ label: 'Capacity mode', value: formatBillingMode(table.billingMode) }]}
        />
        <KeyValuePairs
          columns={UNITS_COLUMNS}
          items={
            isProvisioned
              ? [
                  { label: 'Read capacity units', value: formatUnits(table.readCapacity) },
                  { label: 'Write capacity units', value: formatUnits(table.writeCapacity) },
                ]
              : [
                  { label: 'Maximum read request units', value: EMPTY_VALUE },
                  { label: 'Maximum write request units', value: EMPTY_VALUE },
                ]
          }
        />
      </SpaceBetween>
    </Container>
  );
}
