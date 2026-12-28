import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EMPTY_VALUE } from '../../../config';
import { parseWholeNumber } from '../../../utils/duration';
import type { PurchaseForm } from './purchase-form';
import { DEPLOYMENT_LABELS, formatPrice, formatTerm } from './reservations-format';
import type { ReservedOffering } from './reservations-types';

interface ReviewPurchaseStepProps {
  form: PurchaseForm;
  offering: ReservedOffering;
  isAcknowledged: boolean;
  /** After a try to purchase without the acknowledgement. */
  showError: boolean;
  onAcknowledge: (isAcknowledged: boolean) => void;
  onEdit: () => void;
}

/** Step 2 of a purchase that nobody can take back (built without a capture). */
export function ReviewPurchaseStep({
  form,
  offering,
  isAcknowledged,
  showError,
  onAcknowledge,
  onEdit,
}: ReviewPurchaseStepProps) {
  const { currencyCode, fixedPrice, hourlyPrice } = offering;
  const instanceCount = parseWholeNumber(form.count) ?? 1;
  const price = (amount: number) => formatPrice(amount, currencyCode);

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button ariaLabel="Edit reserved DB instance options" onClick={onEdit}>
                Edit
              </Button>
            }
          >
            Reserved DB instance options
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Engine Type', value: offering.productDescription },
            { label: 'DB instance class', value: offering.instanceClass },
            {
              label: 'Deployment options',
              value: DEPLOYMENT_LABELS[offering.multiAZ ? 'multi' : 'single'],
            },
            { label: 'Term', value: formatTerm(offering.durationSeconds) },
            { label: 'Offering type', value: offering.offeringType },
            { label: 'Number of DB instances', value: String(instanceCount) },
            { label: 'Reserved (ID)', value: form.reservedInstanceId || EMPTY_VALUE },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Pricing details</Header>}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'One-time payment (per DB instance)', value: price(fixedPrice) },
            { label: 'Hourly charge (per DB instance)', value: price(hourlyPrice) },
            { label: 'Total one-time payment', value: price(fixedPrice * instanceCount) },
            { label: 'Total hourly charge', value: price(hourlyPrice * instanceCount) },
          ]}
        />
      </Container>
      <Alert type="warning" header="A purchase cannot be canceled">
        On AWS you pay real money for the whole term, whether a DB instance uses the reservation or
        not. The emulator bills nothing, and nothing changes for your DB instances. The reservation
        cannot be deleted from the list until the emulator is reset.
      </Alert>
      <FormField
        errorText={showError && !isAcknowledged ? 'Acknowledge the cost to continue.' : null}
      >
        <Checkbox checked={isAcknowledged} onChange={({ detail }) => onAcknowledge(detail.checked)}>
          I acknowledge that this purchase costs money on AWS, and that it cannot be canceled or
          deleted.
        </Checkbox>
      </FormField>
    </SpaceBetween>
  );
}
