import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { DEFAULT_REGION } from '../../../config';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import type { PurchaseForm, PurchaseFormErrors, ReservedDeployment } from './purchase-form';
import {
  DEPLOYMENT_LABELS,
  formatTerm,
  OFFERING_TYPES,
  RESERVED_ID_CONSTRAINT,
} from './reservations-format';
import { useReservedProducts } from './reservations-queries';
import type { ReservedOffering } from './reservations-types';

const REGION_NAME = 'US East (N. Virginia)';
const DEPLOYMENTS: readonly ReservedDeployment[] = ['multi', 'single'];

function toOptions(values: readonly string[]) {
  return values.map((value) => ({ value, label: value }));
}

interface ReserveInstanceStepProps {
  form: PurchaseForm;
  offerings: UseQueryResult<ReservedOffering[], ApiError>;
  /** null until the user has tried to go on. */
  errors: PurchaseFormErrors | null;
  onChange: (changes: Partial<PurchaseForm>) => void;
}

/** Step 1 of a purchase: the terms, which name exactly one offering. */
export function ReserveInstanceStep({
  form,
  offerings,
  errors,
  onChange,
}: ReserveInstanceStepProps) {
  const products = useReservedProducts();
  const productOfferings = offerings.data ?? [];
  const classOptions = toOptions([...new Set(productOfferings.map((item) => item.instanceClass))]);
  const termOptions = [...new Set(productOfferings.map((item) => item.durationSeconds))]
    .sort((left, right) => left - right)
    .map((seconds) => ({ value: String(seconds), label: formatTerm(seconds) }));
  const offeringTypeOptions = toOptions(OFFERING_TYPES);
  const hasNoProduct = form.product === null;

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="To use an Amazon RDS reserved DB instance, you need to have a DB instance created with the same specifications as the reserved DB instance."
        >
          Reserved DB instance options
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Engine Type"
          description="The type of DB engine used by the reserved instance."
          controlId="reserved-product"
          errorText={errors?.product}
        >
          <Select
            controlId="reserved-product"
            filteringType="auto"
            options={toOptions(products.data ?? [])}
            selectedOption={form.product ? { value: form.product, label: form.product } : null}
            placeholder="Choose an engine"
            empty="No engines"
            onChange={({ detail }) =>
              // The classes on offer differ per engine
              onChange({ product: detail.selectedOption.value ?? null, instanceClass: null })
            }
            {...lookupStatusProps(products, 'Loading engines')}
          />
        </FormField>
        <FormField
          label="DB instance class"
          controlId="reserved-class"
          errorText={errors?.instanceClass}
        >
          <Select
            controlId="reserved-class"
            filteringType="auto"
            disabled={hasNoProduct}
            options={classOptions}
            selectedOption={
              classOptions.find((option) => option.value === form.instanceClass) ?? null
            }
            placeholder="Choose an instance class"
            empty="No instance classes"
            onChange={({ detail }) => onChange({ instanceClass: detail.selectedOption.value })}
            {...lookupStatusProps(offerings, 'Loading instance classes')}
          />
        </FormField>
        <FormField label="Deployment options" errorText={errors?.deployment}>
          <RadioGroup
            ariaLabel="Deployment options"
            value={form.deployment}
            items={DEPLOYMENTS.map((value) => ({ value, label: DEPLOYMENT_LABELS[value] }))}
            onChange={({ detail }) => onChange({ deployment: detail.value as ReservedDeployment })}
          />
        </FormField>
        <FormField label="Term" controlId="reserved-term" errorText={errors?.durationSeconds}>
          <Select
            controlId="reserved-term"
            disabled={hasNoProduct}
            options={termOptions}
            selectedOption={
              termOptions.find((option) => option.value === String(form.durationSeconds)) ?? null
            }
            placeholder="Choose a purchase term"
            empty="No terms"
            onChange={({ detail }) =>
              onChange({ durationSeconds: Number(detail.selectedOption.value) })
            }
            {...lookupStatusProps(offerings, 'Loading terms')}
          />
        </FormField>
        <FormField
          label="Offering type"
          description="Pricing options offered by RDS reserved instance."
          controlId="reserved-offering-type"
          errorText={errors?.offeringType}
        >
          <Select
            controlId="reserved-offering-type"
            options={offeringTypeOptions}
            selectedOption={
              offeringTypeOptions.find((option) => option.value === form.offeringType) ?? null
            }
            placeholder="Choose an option"
            onChange={({ detail }) => onChange({ offeringType: detail.selectedOption.value })}
          />
        </FormField>
        <div>
          <Box variant="awsui-key-label">Region</Box>
          <Box>
            {REGION_NAME} {DEFAULT_REGION}
          </Box>
          <Box variant="small">The Region that contains all the reserved DB instances.</Box>
        </div>
        <FormField
          label="Number of DB instances"
          description="Specify the number of DB instances you wish to reserve with this order."
          controlId="reserved-count"
          errorText={errors?.count}
        >
          <Input
            controlId="reserved-count"
            type="number"
            inputMode="numeric"
            value={form.count}
            onChange={({ detail }) => onChange({ count: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <span>
              Reserved (ID) - <i>optional</i>
            </span>
          }
          description="Optional tag to track your reservation"
          constraintText={RESERVED_ID_CONSTRAINT}
          controlId="reserved-id"
          errorText={errors?.reservedInstanceId}
        >
          <Input
            controlId="reserved-id"
            value={form.reservedInstanceId}
            placeholder="Enter ID"
            onChange={({ detail }) => onChange({ reservedInstanceId: detail.value.trim() })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
