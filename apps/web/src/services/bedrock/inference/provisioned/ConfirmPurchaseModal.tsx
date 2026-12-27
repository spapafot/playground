import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import type { Purchase } from './purchase-form';
import { COMMITMENT_TERM_LABELS } from './throughput-format';

interface ConfirmPurchaseModalProps {
  purchase: Purchase;
  isPurchasing: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}

/**
 * The note and the checkbox before a purchase. The AWS docs describe both; the texts are
 * Playground's. Mount it only while it is open.
 */
export function ConfirmPurchaseModal({
  purchase,
  isPurchasing,
  onConfirm,
  onDismiss,
}: ConfirmPurchaseModalProps) {
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const term = COMMITMENT_TERM_LABELS[purchase.commitmentTerm];
  return (
    <FormModal
      header="Confirm purchase of Provisioned Throughput"
      saveLabel="Confirm purchase"
      saveDisabled={!isAcknowledged}
      saving={isPurchasing}
      onSave={onConfirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Provisioned Throughput name', value: purchase.name },
            { label: 'Model', value: `${purchase.model.modelName} (${purchase.model.modelId})` },
            { label: 'Commitment term', value: term },
            { label: 'Model units', value: String(purchase.modelUnits) },
          ]}
        />
        <Alert type="warning">
          On AWS, you pay for these model units every hour, whether you use them or not, and you
          can&apos;t delete the Provisioned Throughput before the term ends. The term then starts
          again, until you delete it. The emulator bills nothing, and you can delete it at any time.
        </Alert>
        <Checkbox
          checked={isAcknowledged}
          onChange={({ detail }) => setIsAcknowledged(detail.checked)}
        >
          I acknowledge the commitment term of {term} and its price.
        </Checkbox>
      </SpaceBetween>
    </FormModal>
  );
}
