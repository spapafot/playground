import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DateTimeField } from '../../../components/DateTimeField';
import {
  fromIso,
  isDateTimeComplete,
  utcToIso,
  type DateTimeValue,
} from '../../../components/date-time-value';
import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { formatDetailDate, formatValue } from '../ec2-format';
import { ActionModal } from '../network-interfaces/ActionModal';
import { validateEc2Tags } from '../shared/ec2-tags';
import { NO_BILLING_TEXT } from '../shared/no-billing';
import { wholeNumberError } from '../shared/whole-number';
import {
  canReceiveCapacity,
  endDateError,
  isCommitted,
  MAX_CAPACITY_CHANGE,
  MAX_RESERVED_INSTANCES,
  usedInstanceCount,
} from './capacity-reservation-rules';
import type {
  CapacityReservationSummary,
  InstanceMatchCriteria,
  ModifyCapacityReservationInput,
} from './capacity-reservation-types';
import { capacityReservationsApi } from './capacity-reservations-api';
import {
  useCapacityReservationChange,
  useCapacityReservations,
} from './capacity-reservations-queries';
import { ELIGIBILITY_ITEMS, END_ITEMS, type EndChoice } from './reservation-form-options';

interface ReservationModalProps {
  reservation: CapacityReservationSummary;
  onDismiss: () => void;
}

/** "Edit" of a Capacity Reservation; only what changed is sent. */
export function ModifyCapacityReservationModal({ reservation, onDismiss }: ReservationModalProps) {
  const { notify } = useNotifications();
  const { capacityReservationId: id, totalInstanceCount: total } = reservation;
  const [count, setCount] = useState(String(total));
  const [ends, setEnds] = useState<EndChoice>(reservation.endDate ? 'limited' : 'unlimited');
  const [endDate, setEndDate] = useState<DateTimeValue>(() => fromIso(reservation.endDate));
  const [criteria, setCriteria] = useState(reservation.instanceMatchCriteria);
  const change = useCapacityReservationChange((input: ModifyCapacityReservationInput) =>
    capacityReservationsApi.modify(id, input),
  );
  const used = usedInstanceCount(reservation);
  const committed = isCommitted(reservation);
  const smallest = committed ? total : Math.max(1, used);

  const newEndDate = ends === 'limited' && isDateTimeComplete(endDate) ? utcToIso(endDate) : null;
  const countError = wholeNumberError(
    count,
    Math.max(smallest, total - MAX_CAPACITY_CHANGE),
    total + MAX_CAPACITY_CHANGE,
  );
  let endError: string | null = null;
  if (ends === 'limited') {
    endError = newEndDate ? endDateError(newEndDate, null) : 'Enter a date and a time.';
    if (newEndDate && reservation.commitment?.endDate && committed) {
      const isTooEarly = Date.parse(newEndDate) < Date.parse(reservation.commitment.endDate);
      endError ??= isTooEarly ? 'The end date must be after the commitment duration.' : null;
    }
  }
  const input: ModifyCapacityReservationInput = {
    ...(Number(count) !== total && { instanceCount: Number(count) }),
    ...(fromIso(newEndDate).date + fromIso(newEndDate).time !==
      fromIso(reservation.endDate).date + fromIso(reservation.endDate).time && {
      endDate: newEndDate,
    }),
    ...(criteria !== reservation.instanceMatchCriteria && {
      instanceMatchCriteria: criteria as InstanceMatchCriteria,
    }),
  };

  function submit(): void {
    change.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully modified Capacity Reservation ${id}` });
        onDismiss();
      },
    });
  }

  return (
    <ActionModal
      header="Edit Capacity Reservation"
      confirmLabel="Save"
      loading={change.isPending}
      error={change.error}
      confirmDisabled={Boolean(countError || endError) || Object.keys(input).length === 0}
      onConfirm={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Capacity Reservation ID">
          <Box>{id}</Box>
        </FormField>
        <FormField
          label="Total capacity"
          description="The number of instances to reserve capacity for."
          constraintText={
            committed
              ? 'The capacity cannot go down before the commitment ends.'
              : `${used} of ${total} instances are in use.`
          }
          errorText={countError}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={count}
            onChange={({ detail }) => setCount(detail.value)}
          />
        </FormField>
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
            constraintText="The time zone is UTC."
            value={endDate}
            errorText={endError}
            onChange={setEndDate}
          />
        )}
        <FormField
          label="Instance eligibility"
          constraintText={
            used > 0 && 'The eligibility can change only while no instance uses the reservation.'
          }
        >
          <RadioGroup
            value={criteria}
            items={ELIGIBILITY_ITEMS.map((item) => ({ ...item, disabled: used > 0 }))}
            onChange={({ detail }) => setCriteria(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </ActionModal>
  );
}

/** "Split Capacity Reservation": takes free capacity out into a new reservation. */
export function SplitCapacityReservationModal({ reservation, onDismiss }: ReservationModalProps) {
  const { notify } = useNotifications();
  const { capacityReservationId: id, availableInstanceCount: available } = reservation;
  const [count, setCount] = useState('1');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const split = useCapacityReservationChange(
    (input: Parameters<typeof capacityReservationsApi.split>[1]) =>
      capacityReservationsApi.split(id, input),
  );
  const countError = wholeNumberError(count, 1, available - 1);
  const tagErrors = validateEc2Tags(tags);

  function submit(): void {
    setHasSubmitted(true);
    if (countError || tagErrors.some(Boolean)) return;
    split.mutate(
      {
        instanceCount: Number(count),
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: ({ capacityReservationId }) => {
          notify({
            type: 'success',
            content: `Successfully split ${count} of ${id} into Capacity Reservation ${capacityReservationId}`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <ActionModal
      header="Split Capacity Reservation"
      confirmLabel="Split"
      loading={split.isPending}
      error={split.error}
      onConfirm={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Source Capacity Reservation">
          <Box>{id}</Box>
        </FormField>
        <FormField
          label="Quantity to split"
          description="The capacity moves to a new Capacity Reservation with the same settings."
          constraintText={`${available} instances are available. At least one stays in the source.`}
          errorText={countError}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={count}
            onChange={({ detail }) => setCount(detail.value)}
          />
        </FormField>
        <FormField label="Tags of the new Capacity Reservation" stretch>
          <TagsEditor tags={tags} keyErrors={hasSubmitted ? tagErrors : {}} onChange={setTags} />
        </FormField>
      </SpaceBetween>
    </ActionModal>
  );
}

/** "Move capacity" to a reservation with the same instance type, platform, zone and tenancy. */
export function MoveCapacityModal({ reservation, onDismiss }: ReservationModalProps) {
  const { notify } = useNotifications();
  const { capacityReservationId: id, availableInstanceCount: available } = reservation;
  const reservations = useCapacityReservations();
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [count, setCount] = useState('1');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const move = useCapacityReservationChange(
    (input: Parameters<typeof capacityReservationsApi.move>[1]) =>
      capacityReservationsApi.move(id, input),
  );
  const countError = wholeNumberError(count, 1, available);
  const options = (reservations.data ?? [])
    .filter((destination) => canReceiveCapacity(reservation, destination))
    .map((destination) => ({
      value: destination.capacityReservationId,
      label: destination.name ?? destination.capacityReservationId,
      description: `${destination.capacityReservationId}, ${destination.availableInstanceCount} of ${destination.totalInstanceCount} available`,
    }));

  function submit(): void {
    setHasSubmitted(true);
    if (countError || !destinationId) return;
    move.mutate(
      { destinationId, instanceCount: Number(count) },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Successfully moved capacity from ${id} to ${destinationId}`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <ActionModal
      header="Move capacity"
      confirmLabel="Move"
      loading={move.isPending}
      error={move.error}
      onConfirm={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Source Capacity Reservation">
          <Box>{id}</Box>
        </FormField>
        <FormField
          label="Destination Capacity Reservation"
          description="It must have the same instance type, platform, Availability Zone, tenancy and end type."
          errorText={hasSubmitted && !destinationId ? 'Select a Capacity Reservation.' : undefined}
          controlId="move-destination"
        >
          <Select
            controlId="move-destination"
            placeholder="Select a Capacity Reservation"
            empty="No matching Capacity Reservations"
            statusType={reservations.isPending ? 'loading' : 'finished'}
            loadingText="Loading Capacity Reservations"
            options={options}
            selectedOption={options.find((option) => option.value === destinationId) ?? null}
            onChange={({ detail }) => setDestinationId(detail.selectedOption.value ?? null)}
          />
        </FormField>
        <FormField
          label="Quantity to move"
          constraintText={`${available} instances are available.`}
          errorText={countError}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={count}
            onChange={({ detail }) => setCount(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </ActionModal>
  );
}

/**
 * "Manage interruptible capacity": lends free capacity to an interruptible reservation, which
 * others use until it is taken back. 0 takes everything back.
 */
export function InterruptibleCapacityModal({ reservation, onDismiss }: ReservationModalProps) {
  const { notify } = useNotifications();
  const { capacityReservationId: id, interruptibleAllocation: allocation } = reservation;
  const lent = allocation?.targetInstanceCount ?? 0;
  const [count, setCount] = useState(String(allocation ? lent : 1));
  const change = useCapacityReservationChange((instanceCount: number) =>
    capacityReservationsApi.setInterruptibleCapacity(id, instanceCount),
  );
  const largest = Math.min(reservation.availableInstanceCount + lent, MAX_RESERVED_INSTANCES);
  const countError = wholeNumberError(count, allocation ? 0 : 1, largest);

  function submit(): void {
    change.mutate(Number(count), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully changed the interruptible capacity of ${id}`,
        });
        onDismiss();
      },
    });
  }

  return (
    <ActionModal
      header="Manage interruptible capacity"
      confirmLabel="Save"
      loading={change.isPending}
      error={change.error}
      confirmDisabled={Boolean(countError) || (allocation !== null && Number(count) === lent)}
      onConfirm={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Source Capacity Reservation">
          <Box>{id}</Box>
        </FormField>
        <FormField
          label="Interruptible instances"
          description="This capacity moves to an interruptible Capacity Reservation. You can take it back at any time, which interrupts the instances that use it."
          constraintText={`Up to ${largest} instances.${allocation ? ' Enter 0 to take all of it back.' : ''}`}
          errorText={countError}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={count}
            onChange={({ detail }) => setCount(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </ActionModal>
  );
}

/**
 * "Cancel reservation". Inside the commitment of a future-dated reservation EC2 asks
 * for a quote first, which says what is still charged.
 */
export function CancelCapacityReservationModal({ reservation, onDismiss }: ReservationModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { capacityReservationId: id } = reservation;
  const quote = useCapacityReservationChange(() =>
    capacityReservationsApi.createCancellationQuote(id),
  );
  const cancel = useCapacityReservationChange((quoteId: string | undefined) =>
    capacityReservationsApi.cancel(id, quoteId),
  );
  const quoteFailure = dialogFailure(quote.error, 'Failed to create the cancellation quote');
  const needsQuote = isCommitted(reservation);
  const used = usedInstanceCount(reservation);

  function submit(): void {
    cancel.mutate(quote.data?.quoteId, {
      onSuccess: () =>
        notify({ type: 'success', content: `Successfully cancelled Capacity Reservation ${id}` }),
      onError: (error) => reportError(error, `Failed to cancel Capacity Reservation ${id}`),
      onSettled: onDismiss,
    });
  }

  return (
    <ActionModal
      header="Cancel reservation"
      confirmLabel="Cancel reservation"
      dismissLabel="Keep"
      loading={cancel.isPending}
      confirmDisabled={needsQuote && !quote.data}
      onConfirm={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Are you sure that you want to cancel the Capacity Reservation <b>{id}</b>? Its capacity is
          released.
          {used > 0 && ' The instances that use it keep running outside the reservation.'}
        </Box>
        {needsQuote && (
          <Alert
            type="warning"
            header="This Capacity Reservation is inside its commitment duration"
            action={
              !quote.data && (
                <Button loading={quote.isPending} onClick={() => quote.mutate(undefined)}>
                  Get cancellation quote
                </Button>
              )
            }
          >
            You are charged until the commitment ends. Get a quote with the terms before you cancel.{' '}
            {NO_BILLING_TEXT}
          </Alert>
        )}
        {quoteFailure && <DialogError error={quoteFailure} />}
        {quote.data && (
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'Quote ID', value: quote.data.quoteId },
              { label: 'Quote expires', value: formatDetailDate(quote.data.expirationTime) },
              {
                label: 'Committed instances',
                value: formatValue(quote.data.committedInstanceCount),
              },
              { label: 'Charged hours', value: formatValue(quote.data.chargeHours) },
              { label: 'Charges end', value: formatDetailDate(quote.data.chargeEndDate) },
            ]}
          />
        )}
      </SpaceBetween>
    </ActionModal>
  );
}
