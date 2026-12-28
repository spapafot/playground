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
import Tiles from '@cloudscape-design/components/tiles';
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
import { firstFreeName } from '../../../utils/first-free-name';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import {
  CLASS_FILTERS,
  type ClassFilter,
  classesForFilter,
  classFiltersFor,
  ENGINE_TYPE_LABELS,
  instanceClassOption,
  preferredClass,
} from '../create/create-format';
import { SERVED_ENGINES } from '../rds-format';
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
import { useCapacityReservations, useCreateCapacityReservation } from './reservations-queries';

const DEFAULT_ENGINE: ServedEngine = 'aurora-postgresql';
const DEFAULT_NAME_PREFIX = 'capacity-reservation-';
const ENGINE_ITEMS = SERVED_ENGINES.map((engine) => ({
  value: engine,
  label: ENGINE_TYPE_LABELS[engine],
}));

export function CreateCapacityReservationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const create = useCreateCapacityReservation();
  const reservations = useCapacityReservations();
  const [editedName, setEditedName] = useState<string | null>(null);
  const [engine, setEngine] = useState<ServedEngine>(DEFAULT_ENGINE);
  const [chosenFilter, setChosenFilter] = useState<ClassFilter | null>(null);
  const [chosenClass, setChosenClass] = useState<string | null>(null);
  const [chosenZones, setChosenZones] = useState<readonly string[]>([]);
  const [capacity, setCapacity] = useState('1');
  const [ends, setEnds] = useState<EndChoice>('unlimited');
  const [endDate, setEndDate] = useState<DateTimeValue>(EMPTY_DATE_TIME);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const classes = useOrderableInstanceClasses(engine);

  // The name of a cancelled reservation stays taken
  const name =
    editedName ??
    firstFreeName(
      DEFAULT_NAME_PREFIX,
      (reservations.data ?? []).map((reservation) => reservation.name),
    );
  const filters = classFiltersFor(engine).filter(
    (item) => !classes.data || classesForFilter(classes.data, item, engine).length > 0,
  );
  const filter = filters.find((item) => item === chosenFilter) ?? filters[0];
  const listedClasses = filter ? classesForFilter(classes.data ?? [], filter, engine) : [];
  const classOptions = listedClasses.map((item) => instanceClassOption(item.instanceClass));
  const instanceClass =
    chosenClass ??
    (filter && listedClasses.length > 0 ? preferredClass(listedClasses, filter) : '');
  const zoneOptions = (
    listedClasses.find((item) => item.instanceClass === instanceClass)?.availabilityZones ?? []
  ).map((zone) => ({ value: zone, label: zone }));
  // Each class has its own zones, so a zone that the new class lacks is not chosen any more
  const zones = zoneOptions.map(({ value }) => value).filter((zone) => chosenZones.includes(zone));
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

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some(Boolean) || tagErrors.some(Boolean)) return;
    create.mutate(
      {
        name,
        engine,
        instanceClass,
        capacityPerZone: parseWholeNumber(capacity) ?? 1,
        availabilityZones: zones,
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
          <Header
            variant="h1"
            info={<InfoLink topic="Capacity reservations" />}
            description="When you create a capacity reservation, it sets aside specified capacity and charges the On-Demand rate for the instance type."
          >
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
            The emulator bills nothing. It keeps the reservation, but DB instances do not use its
            capacity.
          </Alert>
          <Container header={<Header variant="h2">Engine options</Header>}>
            <FormField label="Engine type" info={<InfoLink topic="Engine type" />} stretch>
              <Tiles
                ariaLabel="Engine type"
                value={engine}
                columns={4}
                items={ENGINE_ITEMS}
                onChange={({ detail }) => {
                  setEngine(detail.value as ServedEngine);
                  setChosenFilter(null);
                  setChosenClass(null);
                }}
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The DB instance configuration options below are limited to those supported by the engine that you selected above."
              >
                Instance configuration
              </Header>
            }
          >
            <SpaceBetween size="m">
              <FormField label="DB instance class" info={<InfoLink topic="DB instance class" />}>
                <RadioGroup
                  ariaLabel="Instance class filter"
                  value={filter ?? null}
                  items={filters.map((item) => ({ value: item, label: CLASS_FILTERS[item].label }))}
                  onChange={({ detail }) => {
                    setChosenFilter(detail.value as ClassFilter);
                    setChosenClass(null);
                  }}
                />
              </FormField>
              <FormField controlId="capacity-class" errorText={shown(errors.instanceClass)}>
                <Select
                  controlId="capacity-class"
                  ariaLabel="DB instance class"
                  filteringType="auto"
                  triggerVariant="option"
                  options={classOptions}
                  selectedOption={
                    classOptions.find((option) => option.value === instanceClass) ?? null
                  }
                  placeholder="Choose a DB instance class"
                  empty="No instance classes found"
                  onChange={({ detail }) => setChosenClass(detail.selectedOption.value ?? null)}
                  {...lookupStatusProps(classes, 'Loading instance classes')}
                />
              </FormField>
              <Alert type="warning" header="Editing restricted during reservation">
                You can&apos;t change the engine option or instance class while you have an active
                capacity reservation. These settings remain locked for the duration of the
                reservation.
              </Alert>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Capacity reservation details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="DB capacity reservation name"
                description="Enter a unique name to identify your capacity reservation."
                controlId="capacity-name"
                constraintText={CAPACITY_NAME_CONSTRAINT}
                errorText={shown(errors.name)}
                stretch
              >
                <Input
                  controlId="capacity-name"
                  value={name}
                  onChange={({ detail }) => setEditedName(detail.value)}
                />
              </FormField>
              <FormField
                label="Availability Zones"
                description="Select one or more Availability Zones your capacity reservation will be compatible with."
                controlId="capacity-zones"
                errorText={shown(errors.zones)}
              >
                <Multiselect
                  controlId="capacity-zones"
                  options={zoneOptions}
                  selectedOptions={zoneOptions.filter((option) => zones.includes(option.value))}
                  placeholder="Choose AZs"
                  empty="No Availability Zones"
                  deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
                  onChange={({ detail }) =>
                    setChosenZones(detail.selectedOptions.map((option) => option.value ?? ''))
                  }
                />
              </FormField>
              <FormField
                label="Reserved capacity per AZ"
                description="Enter the number of capacity reservations you need per availability zone."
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
              <FormField
                label="Capacity reservation ends"
                description="Select when you want your capacity reservation to end."
                stretch
              >
                <Tiles
                  ariaLabel="Capacity reservation ends"
                  value={ends}
                  columns={2}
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
              <Header variant="h2" description="A tag consists of a case-sensitive key-value pair.">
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
