import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { parseWholeNumber } from '../../../utils/duration';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { rdsPaths } from '../rds-paths';
import {
  countError,
  findOffering,
  formatPrice,
  formatTerm,
  NO_BILLING_TEXT,
  RESERVED_ID_CONSTRAINT,
  reservedInstanceIdError,
} from './reservations-format';
import {
  usePurchaseReservedInstance,
  useReservedOfferings,
  useReservedProducts,
} from './reservations-queries';
import type { PurchaseReservedInstanceInput } from './reservations-types';
import { ReviewPurchaseModal } from './ReviewPurchaseModal';

const ONE_YEAR_SECONDS = 31_536_000;
const DEPLOYMENT_ITEMS = [
  { value: 'single', label: 'Single-AZ DB instance' },
  { value: 'multi', label: 'Multi-AZ DB instance' },
];
// From no payment at the start to the whole price at the start
const OFFERING_TYPES = ['No Upfront', 'Partial Upfront', 'All Upfront'] as const;
const OFFERING_TYPE_ITEMS = OFFERING_TYPES.map((type) => ({ value: type, label: type }));

function toOptions(values: readonly string[]) {
  return values.map((value) => ({ value, label: value }));
}

/** Built without a capture: the fields follow the steps in the RDS user guide. */
export function PurchaseReservedInstancePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const purchase = usePurchaseReservedInstance();
  const products = useReservedProducts();
  const [product, setProduct] = useState<string | null>(null);
  const [instanceClass, setInstanceClass] = useState<string | null>(null);
  const [deployment, setDeployment] = useState('single');
  const [durationSeconds, setDurationSeconds] = useState(ONE_YEAR_SECONDS);
  const [offeringType, setOfferingType] = useState<string>(OFFERING_TYPES[0]);
  const [reservedInstanceId, setReservedInstanceId] = useState('');
  const [count, setCount] = useState('1');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isReviewing, setReviewing] = useState(false);
  // From the click until the page is gone: a second purchase would cost twice, and nobody can
  // delete it. The purchase itself is over before the list page has loaded
  const [isPurchasing, setPurchasing] = useState(false);
  const offerings = useReservedOfferings(product);

  const productOfferings = offerings.data ?? [];
  const classOptions = toOptions([...new Set(productOfferings.map((item) => item.instanceClass))]);
  const terms = [...new Set(productOfferings.map((item) => item.durationSeconds))];
  const termItems = (terms.length > 0 ? terms.sort((a, b) => a - b) : [ONE_YEAR_SECONDS]).map(
    (seconds) => ({ value: String(seconds), label: formatTerm(seconds) }),
  );
  const offering = findOffering(productOfferings, {
    instanceClass,
    multiAZ: deployment === 'multi',
    durationSeconds,
    offeringType,
  });
  const instanceCount = countError(count) === null ? (parseWholeNumber(count) ?? 0) : 0;
  const hasNoOffering = Boolean(offerings.data) && instanceClass !== null && !offering;

  const errors = {
    product: product ? null : 'Choose a product description.',
    instanceClass: instanceClass ? null : 'Choose a DB instance class.',
    offering: hasNoOffering ? 'RDS has no offering with these terms. Choose other terms.' : null,
    reservedInstanceId: reservedInstanceIdError(reservedInstanceId),
    count: countError(count),
  };
  const tagErrors = validateTags(tags);
  const shown = (error: string | null) => (hasSubmitted ? error : null);

  function chooseProduct(value: string | null): void {
    setProduct(value);
    // The classes on offer differ per product
    setInstanceClass(null);
  }

  function review(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean) || tagErrors.some(Boolean) || !offering) return;
    purchase.reset();
    setReviewing(true);
  }

  function submit(input: PurchaseReservedInstanceInput): void {
    if (isPurchasing) return;
    setPurchasing(true);
    purchase.mutate(input, {
      onSuccess: (reservation) => {
        notify({
          type: 'success',
          content: `Successfully purchased ${reservation.reservedInstanceId}.`,
        });
        navigate(rdsPaths.reservedInstances);
      },
      onError: () => setPurchasing(false),
    });
  }

  const input: PurchaseReservedInstanceInput | null = offering
    ? {
        offeringId: offering.offeringId,
        ...(reservedInstanceId && { reservedInstanceId }),
        instanceCount,
        tags,
      }
    : null;

  return (
    <>
      <form onSubmit={review} noValidate>
        <Form
          header={
            <Header variant="h1" info={<InfoLink topic="Reserved instances" />}>
              Purchase Reserved DB Instance
            </Header>
          }
          actions={
            <FormActions
              submitLabel="Review purchase"
              isSubmitting={false}
              onCancel={() => navigate(rdsPaths.reservedInstances)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Options</Header>}>
              <SpaceBetween size="l">
                <FormField
                  label="Product description"
                  description="The DB engine and the license of the DB instances."
                  controlId="reserved-product"
                  errorText={shown(errors.product)}
                >
                  <Select
                    controlId="reserved-product"
                    filteringType="auto"
                    options={toOptions(products.data ?? [])}
                    selectedOption={product ? { value: product, label: product } : null}
                    placeholder="Choose a product description"
                    empty="No products"
                    onChange={({ detail }) => chooseProduct(detail.selectedOption.value ?? null)}
                    {...lookupStatusProps(products, 'Loading products')}
                  />
                </FormField>
                <FormField
                  label="DB instance class"
                  controlId="reserved-class"
                  errorText={shown(errors.instanceClass)}
                >
                  <Select
                    controlId="reserved-class"
                    filteringType="auto"
                    disabled={product === null}
                    options={classOptions}
                    selectedOption={
                      classOptions.find((option) => option.value === instanceClass) ?? null
                    }
                    placeholder="Choose a DB instance class"
                    empty="No DB instance classes"
                    onChange={({ detail }) => setInstanceClass(detail.selectedOption.value ?? null)}
                    {...lookupStatusProps(offerings, 'Loading DB instance classes')}
                  />
                </FormField>
                <FormField label="Deployment option">
                  <RadioGroup
                    ariaLabel="Deployment option"
                    value={deployment}
                    items={DEPLOYMENT_ITEMS}
                    onChange={({ detail }) => setDeployment(detail.value)}
                  />
                </FormField>
                <FormField label="Term">
                  <RadioGroup
                    ariaLabel="Term"
                    value={String(durationSeconds)}
                    items={termItems}
                    onChange={({ detail }) => setDurationSeconds(Number(detail.value))}
                  />
                </FormField>
                <FormField
                  label="Offering type"
                  description="How much of the price you pay at the start of the term."
                  errorText={shown(errors.offering)}
                >
                  <RadioGroup
                    ariaLabel="Offering type"
                    value={offeringType}
                    items={OFFERING_TYPE_ITEMS}
                    onChange={({ detail }) => setOfferingType(detail.value)}
                  />
                </FormField>
                <FormField
                  label={
                    <span>
                      Reservation ID - <i>optional</i>
                    </span>
                  }
                  description="Helps you to find the purchase later. RDS generates an ID without one."
                  constraintText={RESERVED_ID_CONSTRAINT}
                  controlId="reserved-id"
                  errorText={shown(errors.reservedInstanceId)}
                >
                  <Input
                    controlId="reserved-id"
                    value={reservedInstanceId}
                    onChange={({ detail }) => setReservedInstanceId(detail.value.trim())}
                  />
                </FormField>
                <FormField
                  label="Number of DB instances"
                  controlId="reserved-count"
                  errorText={shown(errors.count)}
                >
                  <Input
                    controlId="reserved-count"
                    type="number"
                    inputMode="numeric"
                    value={count}
                    onChange={({ detail }) => setCount(detail.value)}
                  />
                </FormField>
              </SpaceBetween>
            </Container>
            <Container header={<Header variant="h2">Pricing details</Header>}>
              <SpaceBetween size="m">
                <KeyValuePairs
                  columns={3}
                  items={[
                    {
                      label: 'One-time payment (per DB instance)',
                      value: offering
                        ? formatPrice(offering.fixedPrice, offering.currencyCode)
                        : '-',
                    },
                    {
                      label: 'Hourly charge (per DB instance)',
                      value: offering
                        ? formatPrice(offering.hourlyPrice, offering.currencyCode)
                        : '-',
                    },
                    {
                      label: 'Total one-time payment',
                      value: offering
                        ? formatPrice(offering.fixedPrice * instanceCount, offering.currencyCode)
                        : '-',
                    },
                  ]}
                />
                <Alert type="info">{NO_BILLING_TEXT}</Alert>
              </SpaceBetween>
            </Container>
            <Container
              header={
                <Header variant="h2">
                  Tags - <i>optional</i>
                </Header>
              }
            >
              <TagsEditor
                tags={tags}
                keyErrors={hasSubmitted ? tagErrors : {}}
                onChange={setTags}
              />
            </Container>
          </SpaceBetween>
        </Form>
      </form>
      {isReviewing && offering && input && (
        <ReviewPurchaseModal
          offering={offering}
          input={input}
          isPurchasing={isPurchasing}
          error={purchase.error}
          onPurchase={() => submit(input)}
          onDismiss={() => {
            // A purchase on its way goes through; a second one would buy twice
            if (!isPurchasing) setReviewing(false);
          }}
        />
      )}
    </>
  );
}
