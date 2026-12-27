import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_REGION, EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { rdsPaths } from '../rds-paths';
import { formatPrice, formatRemainingDays, formatTerm } from './reservations-format';
import { useReservedInstance } from './reservations-queries';

/** Built without a capture, from console conventions. */
export function ReservedInstanceDetailsPage() {
  const { id = '' } = useParams();
  const { data: reservation, error, isPending, refetch } = useReservedInstance(id);

  if (isPending) return <LoadingState text="Loading reserved instance" />;
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Reserved instance not found"
        message={`The reserved instance ${id} does not exist.`}
        backHref={rdsPaths.reservedInstances}
        backText="Go to Reserved instances"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="reserved instance"
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <SpaceBetween size="l">
      <Header variant="h1">{reservation.reservedInstanceId}</Header>
      <Container header={<Header variant="h2">Details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Reservation ID', value: reservation.reservedInstanceId },
            { label: 'Status', value: <RdsStatusIndicator status={reservation.state} /> },
            { label: 'Quantity', value: reservation.instanceCount },
            { label: 'Product', value: reservation.productDescription },
            { label: 'Class', value: reservation.instanceClass },
            { label: 'Multi AZ', value: reservation.multiAZ ? 'Yes' : 'No' },
            { label: 'Region', value: DEFAULT_REGION },
            { label: 'Start date', value: formatDateTime(reservation.startTime) },
            { label: 'Remaining Days', value: formatRemainingDays(reservation, new Date()) },
            { label: 'Lease ID', value: reservation.leaseId ?? EMPTY_VALUE },
            { label: 'Offering ID', value: reservation.offeringId ?? EMPTY_VALUE },
            {
              label: 'ARN',
              value: reservation.arn ? (
                <CopyableValue label="ARN" value={reservation.arn} />
              ) : (
                EMPTY_VALUE
              ),
            },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Pricing</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Offering type', value: reservation.offeringType },
            { label: 'Term', value: formatTerm(reservation.durationSeconds) },
            {
              label: 'Total one-time payment',
              value: formatPrice(reservation.fixedPrice, reservation.currencyCode),
            },
            {
              label: 'Hourly charge (per DB instance)',
              value: formatPrice(reservation.hourlyPrice, reservation.currencyCode),
            },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}
