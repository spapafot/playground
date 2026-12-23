import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { AvailabilityZoneSelect } from '../components/AvailabilityZoneSelect';
import { lookupStatusProps } from '../components/network-select-status';
import { useOfferedInstanceTypes, type useOfferingSearch } from './reserved-instances-queries';
import { PAYMENT_OPTIONS, RESERVED_PLATFORMS, TERMS } from './reserved-instances-rules';
import type { OfferingClass } from './reserved-instances-types';

const ANY: SelectProps.Option = { value: '', label: 'Any' };
const PLATFORM_OPTIONS = RESERVED_PLATFORMS.map((value) => ({ value, label: value }));
const CLASS_OPTIONS: SelectProps.Option[] = [
  ANY,
  { value: 'standard', label: 'Standard' },
  { value: 'convertible', label: 'Convertible' },
];
const TERM_OPTIONS: SelectProps.Option[] = [
  ANY,
  ...TERMS.map(({ seconds, label }) => ({ value: String(seconds), label })),
];
const PAYMENT_CHOICES: SelectProps.Option[] = [
  ANY,
  ...PAYMENT_OPTIONS.map((value) => ({ value, label: value })),
];

interface ChoiceProps {
  label: string;
  options: SelectProps.Option[];
  value: string;
  onChange: (value: string) => void;
}

function Choice({ label, options, value, onChange }: ChoiceProps) {
  return (
    <FormField label={label}>
      <Select
        options={options}
        selectedOption={options.find((option) => option.value === value) ?? null}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}

interface OfferingSearchFormProps {
  search: ReturnType<typeof useOfferingSearch>;
  submitLabel: string;
  /** Fixes the class, for an exchange, which gives Convertible Reserved Instances only. */
  offeringClass?: OfferingClass;
}

/** The fields that narrow down the offerings of Reserved Instances, and the search button. */
export function OfferingSearchForm({
  search,
  submitLabel,
  offeringClass: fixedClass,
}: OfferingSearchFormProps) {
  const types = useOfferedInstanceTypes();
  const [reservesCapacity, setReservesCapacity] = useState(false);
  const [zone, setZone] = useState<string | null>(null);
  const [platform, setPlatform] = useState<string>(RESERVED_PLATFORMS[0]);
  const [offeringClass, setOfferingClass] = useState('');
  const [instanceType, setInstanceType] = useState<string | null>(null);
  const [term, setTerm] = useState('');
  const [payment, setPayment] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const typeOptions = (types.data ?? []).map((value) => ({ value, label: value }));

  function run(): void {
    setHasSearched(true);
    if (!instanceType) return;
    search.mutate({
      instanceType,
      platform,
      scope: reservesCapacity ? 'Availability Zone' : 'Region',
      offeringClass: fixedClass ?? ((offeringClass || undefined) as OfferingClass | undefined),
      offeringType: payment || undefined,
      termSeconds: term ? Number(term) : undefined,
      availabilityZone: reservesCapacity ? (zone ?? undefined) : undefined,
    });
  }

  return (
    <SpaceBetween size="m">
      <Checkbox
        checked={reservesCapacity}
        onChange={({ detail }) => setReservesCapacity(detail.checked)}
      >
        Only show offerings that reserve capacity
      </Checkbox>
      <ColumnLayout columns={3}>
        <Choice
          label="Platform"
          options={PLATFORM_OPTIONS}
          value={platform}
          onChange={setPlatform}
        />
        {!fixedClass && (
          <Choice
            label="Offering class"
            options={CLASS_OPTIONS}
            value={offeringClass}
            onChange={setOfferingClass}
          />
        )}
        <FormField
          label="Instance type"
          constraintText="The emulator sells Reserved Instances for previous-generation types only."
          errorText={hasSearched && !instanceType ? 'Select an instance type.' : undefined}
        >
          <Select
            filteringType="auto"
            placeholder="Select an instance type"
            empty="No instance types found"
            options={typeOptions}
            selectedOption={typeOptions.find((option) => option.value === instanceType) ?? null}
            onChange={({ detail }) => setInstanceType(detail.selectedOption.value ?? null)}
            {...lookupStatusProps(types, 'Loading instance types')}
          />
        </FormField>
        <Choice label="Term" options={TERM_OPTIONS} value={term} onChange={setTerm} />
        <Choice
          label="Payment option"
          options={PAYMENT_CHOICES}
          value={payment}
          onChange={setPayment}
        />
        {reservesCapacity && (
          <FormField label="Availability Zone" controlId="reserved-zone">
            <AvailabilityZoneSelect
              controlId="reserved-zone"
              allowNoPreference
              selectedZone={zone}
              onChange={setZone}
            />
          </FormField>
        )}
      </ColumnLayout>
      <Button loading={search.isPending} onClick={run}>
        {submitLabel}
      </Button>
      {search.error && <Alert type="error">{search.error.message}</Alert>}
    </SpaceBetween>
  );
}
