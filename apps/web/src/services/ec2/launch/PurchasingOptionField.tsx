import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import type { SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DateTimeField } from '../../../components/DateTimeField';
import { InfoLink } from '../../../components/InfoLink';
import {
  withPurchasingOption,
  withSpotRequestType,
  type PurchasingOption,
  type SpotDraft,
  type SpotDraftErrors,
  type SpotInterruptionBehavior,
  type SpotRequestType,
} from './launch-advanced';
import { ErrorOpenedSection } from '../../../components/ErrorOpenedSection';
import type { LaunchFormMode } from './launch-draft';
import { ChoiceField, DONT_INCLUDE_LABEL } from './launch-fields';

const NO_OPTION_NOTE =
  "If you don't select a purchasing option, your instance launches as an On-Demand Instance by default";
const AUTO_SCALING_NOTE =
  'If Spot is selected you will not be able to create an Auto Scaling group that spans across multiple pricing options and instance types';

const SPOT_ITEM = {
  value: 'spot',
  label: 'Spot instances',
  description: 'Request Spot Instances at the Spot price, capped at the On-Demand price',
};
const INTERRUPTIBLE_ITEM = {
  value: 'interruptible-capacity-reservation',
  label: 'Interruptible Capacity Reservations',
  description: 'Launch instances for your interruptible Capacity Reservations',
};
const CAPACITY_BLOCK_ITEM = {
  value: 'capacity-block',
  label: 'Capacity Blocks',
  description: 'Launch instances for your Capacity Blocks',
};

const REQUEST_TYPE_OPTIONS: SelectProps.Option[] = [
  { value: 'one-time', label: 'One-time', description: 'Ends with its instance' },
  {
    value: 'persistent',
    label: 'Persistent',
    description: 'Launches the instance again after an interruption',
  },
];
const TERMINATE_OPTION: SelectProps.Option = { value: 'terminate', label: 'Terminate' };
const INTERRUPTION_OPTIONS: SelectProps.Option[] = [
  TERMINATE_OPTION,
  { value: 'stop', label: 'Stop' },
  { value: 'hibernate', label: 'Hibernate' },
];

interface PurchasingOptionFieldProps {
  mode: LaunchFormMode;
  option: PurchasingOption;
  spot: SpotDraft | null;
  /** Whether AWS sells Capacity Blocks of the chosen instance type. */
  offersCapacityBlocks: boolean;
  onOptionChange: (changes: ReturnType<typeof withPurchasingOption>) => void;
  onSpotChange: (spot: SpotDraft) => void;
  errors: SpotDraftErrors | undefined;
  autoScalingGuidance: boolean;
}

/** "Purchasing option", with "Customize Spot Instance options" once Spot is chosen. */
export function PurchasingOptionField({
  mode,
  option,
  spot,
  offersCapacityBlocks,
  onOptionChange,
  onSpotChange: onChange,
  errors,
  autoScalingGuidance,
}: PurchasingOptionFieldProps) {
  const isPersistent = spot?.requestType === 'persistent';
  return (
    <SpaceBetween size="s">
      <FormField
        label="Purchasing option"
        info={<InfoLink topic="Purchasing option" />}
        constraintText={autoScalingGuidance ? AUTO_SCALING_NOTE : undefined}
        stretch
      >
        <RadioGroup
          ariaLabel="Purchasing option"
          value={option}
          items={[
            mode === 'template'
              ? { value: 'none', label: DONT_INCLUDE_LABEL }
              : { value: 'none', label: 'None', description: NO_OPTION_NOTE },
            ...(offersCapacityBlocks || option === 'capacity-block' ? [CAPACITY_BLOCK_ITEM] : []),
            INTERRUPTIBLE_ITEM,
            SPOT_ITEM,
          ]}
          onChange={({ detail }) =>
            onOptionChange(withPurchasingOption(detail.value as PurchasingOption))
          }
        />
      </FormField>
      {spot && (
        <ErrorOpenedSection
          headerText="Customize Spot Instance options"
          hasErrors={Object.keys(errors ?? {}).length > 0}
        >
          <SpaceBetween size="m">
            <FormField
              label="Maximum price (per instance/hour)"
              controlId="launch-spot-price"
              constraintText="In US dollars. Leave empty for no maximum: the On-Demand price is the cap."
              errorText={errors?.maxPrice}
            >
              <Input
                controlId="launch-spot-price"
                inputMode="decimal"
                placeholder="0.05"
                value={spot.maxPrice}
                invalid={Boolean(errors?.maxPrice)}
                onChange={({ detail }) => onChange({ ...spot, maxPrice: detail.value.trim() })}
              />
            </FormField>
            <ChoiceField
              mode={mode}
              label="Request type"
              controlId="launch-spot-type"
              value={spot.requestType}
              options={REQUEST_TYPE_OPTIONS}
              onChange={(value) =>
                onChange(withSpotRequestType(spot, value as SpotRequestType | null))
              }
            />
            {isPersistent && (
              <DateTimeField
                label="Valid to"
                value={spot.validUntil}
                constraintText="In UTC. Leave empty for no request expiry date."
                errorText={errors?.validUntil}
                onChange={(validUntil) => onChange({ ...spot, validUntil })}
              />
            )}
            <ChoiceField
              mode={mode}
              label="Interruption behavior"
              controlId="launch-spot-interruption"
              value={spot.interruptionBehavior}
              options={isPersistent ? INTERRUPTION_OPTIONS : [TERMINATE_OPTION]}
              constraintText={
                isPersistent ? undefined : 'Stop and Hibernate need a persistent request.'
              }
              onChange={(value) =>
                onChange({
                  ...spot,
                  interruptionBehavior: value as SpotInterruptionBehavior | null,
                })
              }
            />
          </SpaceBetween>
        </ErrorOpenedSection>
      )}
    </SpaceBetween>
  );
}
