import Alert from '@cloudscape-design/components/alert';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { DateTimeField } from '../../../components/DateTimeField';
import {
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  utcToIso,
  type DateTimeValue,
} from '../../../components/date-time-value';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { AvailabilityZoneSelect } from '../components/AvailabilityZoneSelect';
import { InstanceTypeSelect } from '../components/InstanceTypeSelect';
import { validateEc2Tags } from '../shared/ec2-tags';
import { useInstanceTypes } from '../shared/instance-types-queries';
import { NO_BILLING_TEXT } from '../shared/no-billing';
import { wholeNumberError } from '../shared/whole-number';
import {
  DEFAULT_PLATFORM,
  endDateError,
  MAX_RESERVED_INSTANCES,
  MAX_START_DAYS,
  MIN_COMMITMENT_DAYS,
  MIN_START_DAYS,
  RESERVATION_PLATFORMS,
  startDateError,
} from './capacity-reservation-rules';
import type { InstanceMatchCriteria } from './capacity-reservation-types';
import { capacityReservationsApi } from './capacity-reservations-api';
import { capacityReservationPaths } from './capacity-reservations-paths';
import { useCapacityReservationChange } from './capacity-reservations-queries';
import { ELIGIBILITY_ITEMS, END_ITEMS, type EndChoice } from './reservation-form-options';

const MAX_COMMITMENT_DAYS = 1095;
const INCOMPLETE_DATE = 'Enter a date and a time.';
const TIME_ZONE_TEXT = 'The time zone is UTC.';

const PLATFORM_OPTIONS = RESERVATION_PLATFORMS.map((platform) => ({
  value: platform,
  label: platform,
}));
const TENANCY_OPTIONS = [
  { value: 'default', label: 'Default', description: 'Shared hardware' },
  { value: 'dedicated', label: 'Dedicated', description: 'Single-tenant hardware' },
];
const START_ITEMS = [
  { value: 'now', label: 'Immediately' },
  {
    value: 'future',
    label: 'At a specific time',
    description: `${MIN_START_DAYS} to ${MAX_START_DAYS} days from now, with a commitment.`,
  },
];

export function CreateCapacityReservationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const create = useCapacityReservationChange(capacityReservationsApi.create);
  const instanceTypes = useInstanceTypes();
  const [instanceType, setInstanceType] = useState<string | null>(null);
  const [platform, setPlatform] = useState<string>(DEFAULT_PLATFORM);
  const [zone, setZone] = useState<string | null>(null);
  const [tenancy, setTenancy] = useState('default');
  const [count, setCount] = useState('1');
  const [starts, setStarts] = useState('now');
  const [startDate, setStartDate] = useState<DateTimeValue>(EMPTY_DATE_TIME);
  const [commitmentDays, setCommitmentDays] = useState(String(MIN_COMMITMENT_DAYS));
  const [ends, setEnds] = useState<EndChoice>('unlimited');
  const [endDate, setEndDate] = useState<DateTimeValue>(EMPTY_DATE_TIME);
  const [criteria, setCriteria] = useState<InstanceMatchCriteria>('open');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);

  const isFuture = starts === 'future';
  const type = instanceTypes.data?.instanceTypes.find((item) => item.instanceType === instanceType);
  const startsAt = isFuture && isDateTimeComplete(startDate) ? utcToIso(startDate) : undefined;
  const endsAt = ends === 'limited' && isDateTimeComplete(endDate) ? utcToIso(endDate) : undefined;
  const commitmentError = isFuture
    ? wholeNumberError(commitmentDays, MIN_COMMITMENT_DAYS, MAX_COMMITMENT_DAYS)
    : null;
  const future =
    startsAt && !commitmentError
      ? { startDate: startsAt, commitmentDays: Number(commitmentDays) }
      : null;

  const errors = {
    instanceType: instanceType ? null : 'Select an instance type.',
    zone: zone ? null : 'Select an Availability Zone.',
    count: wholeNumberError(count, 1, MAX_RESERVED_INSTANCES),
    startDate: isFuture ? (startsAt ? startDateError(startsAt) : INCOMPLETE_DATE) : null,
    commitment: commitmentError,
    endDate: ends === 'limited' ? (endsAt ? endDateError(endsAt, future) : INCOMPLETE_DATE) : null,
  };
  const tagErrors = validateEc2Tags(tags);
  const shown = (error: string | null) => (hasSubmitted ? error : undefined);

  function chooseType(value: string): void {
    setInstanceType(value);
    const zones = instanceTypes.data?.instanceTypes.find(
      (item) => item.instanceType === value,
    )?.availabilityZones;
    if (zone && zones && !zones.includes(zone)) setZone(null);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!instanceType || !zone) return;
    if (Object.values(errors).some(Boolean) || tagErrors.some(Boolean)) return;
    create.mutate(
      {
        instanceType,
        platform,
        availabilityZone: zone,
        tenancy,
        instanceCount: Number(count),
        // EC2 takes only targeted for a future date
        instanceMatchCriteria: isFuture ? 'targeted' : criteria,
        ...(future ?? {}),
        endDate: endsAt,
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: ({ capacityReservationId }) => {
          notify({
            type: 'success',
            content: `Successfully created Capacity Reservation ${capacityReservationId}`,
          });
          navigate(capacityReservationPaths.list);
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        errorText={create.error?.message}
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create Capacity Reservation" />}
            description="Reserve capacity for your instances in one Availability Zone for any duration."
          >
            Create Capacity Reservation
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={create.isPending}
            onCancel={() => navigate(capacityReservationPaths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Instance details</Header>}>
            <SpaceBetween size="l">
              <ColumnLayout columns={2}>
                <FormField
                  label="Instance type"
                  controlId="reservation-instance-type"
                  errorText={shown(errors.instanceType)}
                >
                  <InstanceTypeSelect
                    controlId="reservation-instance-type"
                    selectedType={instanceType}
                    onChange={chooseType}
                  />
                </FormField>
                <FormField label="Platform" controlId="reservation-platform">
                  <Select
                    controlId="reservation-platform"
                    options={PLATFORM_OPTIONS}
                    selectedOption={
                      PLATFORM_OPTIONS.find((option) => option.value === platform) ?? null
                    }
                    onChange={({ detail }) =>
                      setPlatform(detail.selectedOption.value ?? DEFAULT_PLATFORM)
                    }
                  />
                </FormField>
                <FormField
                  label="Availability Zone"
                  description="The zones that offer the instance type."
                  controlId="reservation-zone"
                  errorText={shown(errors.zone)}
                >
                  <AvailabilityZoneSelect
                    controlId="reservation-zone"
                    selectedZone={zone}
                    zoneNames={type?.availabilityZones}
                    onChange={setZone}
                  />
                </FormField>
                <FormField
                  label="Tenancy"
                  description="The tenancy of the instances that use the reservation."
                  controlId="reservation-tenancy"
                >
                  <Select
                    controlId="reservation-tenancy"
                    options={TENANCY_OPTIONS}
                    selectedOption={
                      TENANCY_OPTIONS.find((option) => option.value === tenancy) ?? null
                    }
                    onChange={({ detail }) => setTenancy(detail.selectedOption.value ?? 'default')}
                  />
                </FormField>
              </ColumnLayout>
              <FormField
                label="Total capacity"
                description="The number of instances to reserve capacity for."
                errorText={shown(errors.count)}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  value={count}
                  onChange={({ detail }) => setCount(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Reservation details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Capacity Reservation starts">
                <RadioGroup
                  value={starts}
                  items={START_ITEMS}
                  onChange={({ detail }) => setStarts(detail.value)}
                />
              </FormField>
              {isFuture && (
                <DateTimeField
                  label="Start date and time"
                  constraintText={TIME_ZONE_TEXT}
                  value={startDate}
                  errorText={shown(errors.startDate)}
                  onChange={setStartDate}
                />
              )}
              {isFuture && (
                <FormField
                  label="Commitment duration (days)"
                  description="The shortest time that you keep the reservation after it is delivered."
                  constraintText={`At least ${MIN_COMMITMENT_DAYS} days.`}
                  errorText={shown(errors.commitment)}
                >
                  <Input
                    type="number"
                    inputMode="numeric"
                    value={commitmentDays}
                    onChange={({ detail }) => setCommitmentDays(detail.value)}
                  />
                </FormField>
              )}
              <FormField label="Capacity Reservation ends">
                <RadioGroup
                  value={ends}
                  items={END_ITEMS}
                  onChange={({ detail }) => setEnds(detail.value as EndChoice)}
                />
              </FormField>
              {ends === 'limited' && (
                <DateTimeField
                  label="End date and time"
                  constraintText={TIME_ZONE_TEXT}
                  value={endDate}
                  errorText={shown(errors.endDate)}
                  onChange={setEndDate}
                />
              )}
              <FormField label="Instance eligibility">
                <RadioGroup
                  value={isFuture ? 'targeted' : criteria}
                  items={ELIGIBILITY_ITEMS.map((item) => ({
                    ...item,
                    disabled: isFuture && item.value === 'open',
                  }))}
                  onChange={({ detail }) => setCriteria(detail.value as InstanceMatchCriteria)}
                />
              </FormField>
              {isFuture && (
                <Alert type="info">
                  EC2 assesses a future-dated request first. You pay for the committed instances
                  until the commitment ends, also when you cancel the reservation. {NO_BILLING_TEXT}
                </Alert>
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
