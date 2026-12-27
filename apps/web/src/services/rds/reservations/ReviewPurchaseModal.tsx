import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { EMPTY_VALUE } from '../../../config';
import { formatPrice, formatTerm } from './reservations-format';
import type { PurchaseReservedInstanceInput, ReservedOffering } from './reservations-types';

interface ReviewPurchaseModalProps {
  offering: ReservedOffering;
  input: PurchaseReservedInstanceInput;
  isPurchasing: boolean;
  error: ApiError | null;
  onPurchase: () => void;
  onDismiss: () => void;
}

/** The last step of a purchase that nobody can take back. Mount it only while it is open. */
export function ReviewPurchaseModal({
  offering,
  input,
  isPurchasing,
  error,
  onPurchase,
  onDismiss,
}: ReviewPurchaseModalProps) {
  const [isAcknowledged, setAcknowledged] = useState(false);
  const { currencyCode, fixedPrice, hourlyPrice } = offering;

  return (
    <FormModal
      header="Review purchase"
      saveLabel="Purchase"
      saveDisabled={!isAcknowledged}
      saving={isPurchasing}
      error={dialogFailure(error, 'Failed to purchase the reserved DB instance')}
      onSave={onPurchase}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Product description', value: offering.productDescription },
            { label: 'DB instance class', value: offering.instanceClass },
            {
              label: 'Deployment option',
              value: offering.multiAZ ? 'Multi-AZ DB instance' : 'Single-AZ DB instance',
            },
            { label: 'Term', value: formatTerm(offering.durationSeconds) },
            { label: 'Offering type', value: offering.offeringType },
            { label: 'Number of DB instances', value: String(input.instanceCount) },
            { label: 'Reservation ID', value: input.reservedInstanceId ?? EMPTY_VALUE },
            {
              label: 'Total one-time payment',
              value: formatPrice(fixedPrice * input.instanceCount, currencyCode),
            },
            {
              label: 'Total hourly charge',
              value: formatPrice(hourlyPrice * input.instanceCount, currencyCode),
            },
          ]}
        />
        <Alert type="warning" header="A purchase cannot be canceled">
          On AWS you pay real money for the whole term, whether a DB instance uses the reservation
          or not. The emulator bills nothing, and nothing changes for your DB instances. The
          reservation cannot be deleted from the list until the emulator is reset.
        </Alert>
        <Checkbox
          checked={isAcknowledged}
          onChange={({ detail }) => setAcknowledged(detail.checked)}
        >
          I acknowledge that this purchase costs money on AWS, and that it cannot be canceled or
          deleted.
        </Checkbox>
      </SpaceBetween>
    </FormModal>
  );
}
