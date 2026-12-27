import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  type DateTimeValue,
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  utcToIso,
} from '../../../components/date-time-value';
import { DateTimeField } from '../../../components/DateTimeField';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { parseWholeNumber } from '../../../utils/duration';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { formatEngine, SERVED_ENGINES } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useOrderableInstanceClasses } from '../rds-queries';
import type { ServedEngine } from '../rds-types';
import {
  CAPACITY_NAME_CONSTRAINT,
  capacityNameError,
  countError,
  END_ITEMS,
  type EndChoice,
  endDateError,
} from './reservations-format';
import { useCreateCapacityReservation } from './reservations-queries';

const DEFAULT_ENGINE: ServedEngine = 'postgres';
/** Serverless databases have no instances to reserve. */
const SERVERLESS_CLASS = 'db.serverless';
const ENGINE_OPTIONS = SERVED_ENGINES.map((engine) => ({
  value: engine,
  label: formatEngine(engine),
}));

/** Built without a capture, from console conventions and the terms of the API. */
export function CreateCapacityReservationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const create = useCreateCapacityReservation();
  const [name, setName] = useState('');
  const [engine, setEngine] = useState<ServedEngine>(DEFAULT_ENGINE);
  const [instanceClass, setInstanceClass] = useState<string | null>(null);
  const [zones, setZones] = useState<readonly string[]>([]);
  const [capacity, setCapacity] = useState('1');
  const [ends, setEnds] = useState<EndChoice>('unlimited');
  const [endDate, setEndDate] = useState<DateTimeValue>(EMPTY_DATE_TIME);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const classes = useOrderableInstanceClasses(engine);

  const classOptions = (classes.data ?? [])
    .filter((item) => item.instanceClass !== SERVERLESS_CLASS)
    .map((item) => ({ value: item.instanceClass, label: item.instanceClass }));
  const zoneOptions = (
    classes.data?.find((item) => item.instanceClass === instanceClass)?.availabilityZones ?? []
  ).map((zone) => ({ value: zone, label: zone }));
  const endsAt = ends === 'limited' && isDateTimeComplete(endDate) ? utcToIso(endDate) : null;

  const errors = {
    name: capacityNameError(name),
    instanceClass: instanceClass ? null : 'Choose a DB instance class.',
    zones: zones.length > 0 ? null : 'Choose at least one Availability Zone.',
    capacity: countError(capacity),
    endDate: ends === 'limited' ? endDateError(endsAt, new Date()) : null,
  };
  const tagErrors = validateTags(tags);
  const shown = (error: string | null) => (hasSubmitted ? error : null);

  function chooseEngine(value: ServedEngine): void {
    setEngine(value);
    // Each engine has its own classes, and each class its own zones
    chooseClass(null);
  }

  function chooseClass(value: string | null): void {
    setInstanceClass(value);
    setZones([]);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean) || tagErrors.some(Boolean) || !instanceClass) return;
    create.mutate(
      {
        name,
        engine,
        instanceClass,
        capacityPerZone: parseWholeNumber(capacity) ?? 1,
        availabilityZones: [...zones],
        ...(endsAt && { endDate: endsAt }),
        tags,
      },
      {
        onSuccess: (reservation) => {
          notify({ type: 'success', content: `Successfully created ${reservation.name}.` });
          navigate(rdsPaths.capacityReservation(reservation.id));
        },
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        errorText={create.error?.message}
        header={
          <Header variant="h1" info={<InfoLink topic="Capacity reservations" />}>
            Create capacity reservation
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create capacity reservation"
            // Until the page is gone: a cancelled reservation stays listed and keeps its name
            isSubmitting={create.isPending || create.isSuccess}
            onCancel={() => navigate(rdsPaths.capacityReservations)}
          />
        }
      >
        <SpaceBetween size="l">
          <Alert type="info">
            The emulator keeps the reservation, but DB instances do not use its capacity.
          </Alert>
          <Container header={<Header variant="h2">Reservation details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                controlId="capacity-name"
                constraintText={CAPACITY_NAME_CONSTRAINT}
                errorText={shown(errors.name)}
              >
                <Input
                  controlId="capacity-name"
                  value={name}
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
              <FormField label="Engine" controlId="capacity-engine">
                <Select
                  controlId="capacity-engine"
                  options={ENGINE_OPTIONS}
                  selectedOption={ENGINE_OPTIONS.find((option) => option.value === engine) ?? null}
                  onChange={({ detail }) =>
                    chooseEngine((detail.selectedOption.value ?? DEFAULT_ENGINE) as ServedEngine)
                  }
                />
              </FormField>
              <FormField
                label="DB instance class"
                controlId="capacity-class"
                errorText={shown(errors.instanceClass)}
              >
                <Select
                  controlId="capacity-class"
                  filteringType="auto"
                  options={classOptions}
                  selectedOption={
                    classOptions.find((option) => option.value === instanceClass) ?? null
                  }
                  placeholder="Choose a DB instance class"
                  empty="No DB instance classes"
                  onChange={({ detail }) => chooseClass(detail.selectedOption.value ?? null)}
                  {...lookupStatusProps(classes, 'Loading DB instance classes')}
                />
              </FormField>
              <FormField
                label="Availability Zones"
                description="A Multi-AZ DB instance needs at least two. You cannot change them later."
                controlId="capacity-zones"
                errorText={shown(errors.zones)}
              >
                <Multiselect
                  controlId="capacity-zones"
                  disabled={instanceClass === null}
                  options={zoneOptions}
                  selectedOptions={zoneOptions.filter((option) => zones.includes(option.value))}
                  placeholder="Choose Availability Zones"
                  empty="No Availability Zones"
                  deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
                  onChange={({ detail }) =>
                    setZones(detail.selectedOptions.map((option) => option.value ?? ''))
                  }
                />
              </FormField>
              <FormField
                label="Capacity per Availability Zone"
                description="The number of DB instances to reserve in each Availability Zone."
                controlId="capacity-count"
                errorText={shown(errors.capacity)}
              >
                <Input
                  controlId="capacity-count"
                  type="number"
                  inputMode="numeric"
                  value={capacity}
                  onChange={({ detail }) => setCapacity(detail.value)}
                />
              </FormField>
              <FormField label="Capacity reservation ends">
                <RadioGroup
                  ariaLabel="Capacity reservation ends"
                  value={ends}
                  items={END_ITEMS}
                  onChange={({ detail }) => setEnds(detail.value as EndChoice)}
                />
              </FormField>
              {ends === 'limited' && (
                <DateTimeField
                  label="End date and time"
                  constraintText="The time zone is UTC."
                  value={endDate}
                  errorText={shown(errors.endDate)}
                  onChange={setEndDate}
                />
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2">
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor tags={tags} keyErrors={hasSubmitted ? tagErrors : {}} onChange={setTags} />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
