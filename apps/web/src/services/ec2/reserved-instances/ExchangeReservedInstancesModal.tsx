import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { useNotifications } from '../../../shell/notifications';
import { formatListDate } from '../ec2-format';
import { ActionModal } from '../network-interfaces/ActionModal';
import { OFFERING_COLUMNS } from './offering-columns';
import { OfferingSearchForm } from './OfferingSearchForm';
import { reservedInstancesApi } from './reserved-instances-api';
import {
  useExchangeQuote,
  useOfferingSearch,
  useReservedInstancesChange,
} from './reserved-instances-queries';
import { describeOffering, formatPriceText } from './reserved-instances-rules';
import type {
  ExchangeQuote,
  ReservationWorth,
  ReservedInstances,
  ReservedInstancesOffering,
} from './reserved-instances-types';

const WORTH_ROWS: { label: string; key: keyof ReservationWorth }[] = [
  { label: 'Hourly price', key: 'hourlyPrice' },
  { label: 'Remaining upfront value', key: 'remainingUpfrontValue' },
  { label: 'Remaining total value', key: 'remainingTotalValue' },
];

function QuoteReview({
  quote,
  offering,
}: {
  quote: ExchangeQuote;
  offering: ReservedInstancesOffering;
}) {
  return (
    <SpaceBetween size="m">
      {!quote.isValidExchange && (
        <Alert type="error" header="This exchange cannot be made">
          {quote.validationFailureReason}
        </Alert>
      )}
      <Box>
        New Reserved Instances: {quote.instanceCount} x {describeOffering(offering)}, until{' '}
        {formatListDate(quote.expiresAt)}.
      </Box>
      <Table
        variant="embedded"
        items={WORTH_ROWS}
        trackBy="key"
        header={<Header variant="h3">Value of the exchange</Header>}
        columnDefinitions={[
          { id: 'label', header: 'Value', cell: (row) => row.label, isRowHeader: true },
          {
            id: 'current',
            header: 'Current',
            cell: (row) => formatPriceText(quote.currentValue[row.key], quote.currencyCode),
          },
          {
            id: 'new',
            header: 'New',
            cell: (row) => formatPriceText(quote.newValue[row.key], quote.currencyCode),
          },
        ]}
      />
      <Box>
        <Box variant="awsui-key-label">Payment due</Box>
        <Box>{formatPriceText(quote.paymentDue, quote.currencyCode)}</Box>
      </Box>
      <Alert type="warning">
        EC2 retires the current Reserved Instances. The new ones cannot be removed until the
        emulator is reset.
      </Alert>
    </SpaceBetween>
  );
}

interface ExchangeReservedInstancesModalProps {
  reservedInstances: readonly ReservedInstances[];
  onDismiss: () => void;
}

/** Find an offering, review what the exchange costs, then make it. */
export function ExchangeReservedInstancesModal({
  reservedInstances,
  onDismiss,
}: ExchangeReservedInstancesModalProps) {
  const { notify } = useNotifications();
  const search = useOfferingSearch();
  const quote = useExchangeQuote();
  const exchange = useReservedInstancesChange(reservedInstancesApi.exchange);
  const [offering, setOffering] = useState<ReservedInstancesOffering | null>(null);
  const selected = search.data?.find((item) => item.offeringId === offering?.offeringId) ?? null;
  const input = {
    reservedInstancesIds: reservedInstances.map((reserved) => reserved.reservedInstancesId),
    offeringId: selected?.offeringId ?? '',
  };

  if (quote.data && offering) {
    return (
      <ActionModal
        header="Exchange Reserved Instances"
        confirmLabel="Exchange"
        size="large"
        loading={exchange.isPending}
        confirmDisabled={!quote.data.isValidExchange}
        error={exchange.error}
        onDismiss={onDismiss}
        onConfirm={() =>
          exchange.mutate(input, {
            onSuccess: () => {
              notify({
                type: 'success',
                content: 'Successfully exchanged your Reserved Instances',
              });
              onDismiss();
            },
          })
        }
      >
        <QuoteReview quote={quote.data} offering={offering} />
      </ActionModal>
    );
  }

  return (
    <ActionModal
      header="Exchange Reserved Instances"
      confirmLabel="Review"
      size="max"
      loading={quote.isPending}
      confirmDisabled={!selected}
      error={quote.error}
      onConfirm={() => quote.mutate(input)}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <Box>
          Find a Convertible offering to exchange{' '}
          {reservedInstances.length === 1
            ? 'the selected Reserved Instances'
            : `the ${reservedInstances.length} selected purchases`}{' '}
          for. The new Reserved Instances must have the same value or more.
        </Box>
        <OfferingSearchForm
          search={search}
          submitLabel="Find offering"
          offeringClass="convertible"
        />
        {search.data && (
          <Table
            variant="embedded"
            items={search.data}
            trackBy="offeringId"
            selectionType="single"
            selectedItems={selected ? [selected] : []}
            onSelectionChange={({ detail }) => setOffering(detail.selectedItems[0] ?? null)}
            ariaLabels={{
              selectionGroupLabel: 'Offering selection',
              itemSelectionLabel: (_selection, item) => `Select ${describeOffering(item)}`,
            }}
            header={
              <Header variant="h3" counter={`(${search.data.length})`}>
                Offerings
              </Header>
            }
            columnDefinitions={OFFERING_COLUMNS}
            empty={
              <EmptyState
                title="No offerings"
                description="No Reserved Instances match these details."
              />
            }
          />
        )}
      </SpaceBetween>
    </ActionModal>
  );
}
