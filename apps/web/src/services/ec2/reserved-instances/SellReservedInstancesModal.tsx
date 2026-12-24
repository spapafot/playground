import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { formatValue } from '../ec2-format';
import { ActionModal } from '../network-interfaces/ActionModal';
import { wholeNumberError } from '../shared/whole-number';
import { reservedInstancesApi } from './reserved-instances-api';
import { useReservedInstancesChange } from './reserved-instances-queries';
import { linearPrice, monthsRemaining, priceError } from './reserved-instances-rules';
import type { ReservedInstances } from './reserved-instances-types';

interface SellReservedInstancesModalProps {
  reservedInstances: ReservedInstances;
  onDismiss: () => void;
}

/** Lists Standard Reserved Instances in the marketplace, with a price for each month left. */
export function SellReservedInstancesModal({
  reservedInstances,
  onDismiss,
}: SellReservedInstancesModalProps) {
  const { notify } = useNotifications();
  const list = useReservedInstancesChange(reservedInstancesApi.createListing);
  const [months] = useState(() => monthsRemaining(reservedInstances));
  const [count, setCount] = useState(String(reservedInstances.instanceCount));
  const [firstPrice, setFirstPrice] = useState('');
  /** Prices typed for a later month; the others follow the first one. */
  const [customPrices, setCustomPrices] = useState<Record<number, string>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const laterMonths = Array.from({ length: months - 1 }, (_, index) => months - 1 - index);
  const priceOf = (monthsLeft: number): string =>
    customPrices[monthsLeft] ?? linearPrice(firstPrice, months, monthsLeft);
  const countError = wholeNumberError(count, 1, reservedInstances.instanceCount);
  const firstPriceError = priceError(firstPrice);
  const hasLaterError = laterMonths.some((monthsLeft) => priceError(priceOf(monthsLeft)) !== null);

  function submit(): void {
    setHasSubmitted(true);
    if (countError || firstPriceError || hasLaterError) return;
    list.mutate(
      {
        reservedInstancesId: reservedInstances.reservedInstancesId,
        instanceCount: Number(count),
        priceSchedules: [
          { term: months, price: Number(firstPrice) },
          ...laterMonths.map((term) => ({ term, price: Number(priceOf(term)) })),
        ],
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Successfully listed your Reserved Instances' });
          onDismiss();
        },
      },
    );
  }

  return (
    <ActionModal
      header="Sell Reserved Instances"
      confirmLabel="List Reserved Instances"
      loading={list.isPending}
      error={list.error}
      onConfirm={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>
          Configure the listing of {formatValue(reservedInstances.instanceType)} in the Reserved
          Instance Marketplace. Nobody buys from the emulator, so a listing stays active until you
          cancel it.
        </Box>
        <FormField
          label="Number of instances to sell"
          constraintText={`1 to ${reservedInstances.instanceCount}.`}
          errorText={hasSubmitted ? countError : undefined}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={count}
            onChange={({ detail }) => setCount(detail.value)}
          />
        </FormField>
        <FormField
          label="Upfront price per instance (USD)"
          description={`For the current month, with ${months} ${months === 1 ? 'month' : 'months'} of the term left.`}
          errorText={hasSubmitted ? firstPriceError : undefined}
        >
          <Input
            inputMode="decimal"
            value={firstPrice}
            onChange={({ detail }) => setFirstPrice(detail.value)}
          />
        </FormField>
        {laterMonths.length > 0 && (
          <ExpandableSection
            headerText="Prices of the following months"
            headerDescription="By default the price falls by the same amount every month."
          >
            <Table
              variant="embedded"
              items={laterMonths}
              trackBy={String}
              columnDefinitions={[
                {
                  id: 'months',
                  header: 'Months remaining',
                  cell: (monthsLeft) => monthsLeft,
                  isRowHeader: true,
                },
                {
                  id: 'price',
                  header: 'Upfront price (USD)',
                  cell: (monthsLeft) => (
                    <Input
                      inputMode="decimal"
                      ariaLabel={`Upfront price with ${monthsLeft} months remaining`}
                      value={priceOf(monthsLeft)}
                      invalid={hasSubmitted && priceError(priceOf(monthsLeft)) !== null}
                      onChange={({ detail }) =>
                        setCustomPrices({ ...customPrices, [monthsLeft]: detail.value })
                      }
                    />
                  ),
                },
              ]}
              footer={<Button onClick={() => setCustomPrices({})}>Reset</Button>}
            />
          </ExpandableSection>
        )}
        {hasSubmitted && !firstPriceError && hasLaterError && (
          <Box color="text-status-error">
            Enter an amount for each of the following months, with at most two decimals.
          </Box>
        )}
      </SpaceBetween>
    </ActionModal>
  );
}
