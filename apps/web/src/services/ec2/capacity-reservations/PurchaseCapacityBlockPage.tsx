import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { DateTimeField } from '../../../components/DateTimeField';
import {
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  isDateTimeEmpty,
  utcToIso,
  type DateTimeValue,
} from '../../../components/date-time-value';
import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import { InstanceTypeSelect } from '../components/InstanceTypeSelect';
import { formatListDate, formatValue } from '../ec2-format';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { wholeNumberError } from '../shared/whole-number';
import {
  blockDurationError,
  DEFAULT_PLATFORM,
  MAX_BLOCK_INSTANCES,
  RESERVATION_PLATFORMS,
} from './capacity-reservation-rules';
import type { CapacityBlockOffering } from './capacity-reservation-types';
import { capacityReservationsApi } from './capacity-reservations-api';
import { capacityReservationPaths } from './capacity-reservations-paths';
import {
  useCapacityBlockSearch,
  useCapacityReservationChange,
} from './capacity-reservations-queries';

const HOURS_PER_DAY = 24;
/** The accelerated families that AWS sells Capacity Blocks for. */
const BLOCK_INSTANCE_TYPE = /^(?:p4de?|p5(?:e|en)?|p6-[a-z0-9]+|trn\d[a-z]*)\./;
const PLATFORM_OPTIONS = RESERVATION_PLATFORMS.map((platform) => ({
  value: platform,
  label: platform,
}));

function hasCapacityBlocks({ instanceType }: InstanceTypeSummary): boolean {
  return BLOCK_INSTANCE_TYPE.test(instanceType);
}

function formatFee({ upfrontFee, currencyCode }: CapacityBlockOffering): string {
  return upfrontFee ? `${upfrontFee} ${currencyCode ?? ''}`.trim() : '-';
}

/** Search for offerings, choose one, then confirm: a purchase cannot be undone. */
export function PurchaseCapacityBlockPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const search = useCapacityBlockSearch();
  const purchase = useCapacityReservationChange(capacityReservationsApi.purchaseBlock);
  const [instanceType, setInstanceType] = useState<string | null>(null);
  const [count, setCount] = useState('1');
  const [days, setDays] = useState('1');
  const [earliestStart, setEarliestStart] = useState<DateTimeValue>(EMPTY_DATE_TIME);
  const [offering, setOffering] = useState<CapacityBlockOffering | null>(null);
  const [platform, setPlatform] = useState<string>(DEFAULT_PLATFORM);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  const errors = {
    instanceType: instanceType ? null : 'Select an instance type.',
    count: wholeNumberError(count, 1, MAX_BLOCK_INSTANCES),
    days: blockDurationError(days),
    earliestStart:
      isDateTimeEmpty(earliestStart) || isDateTimeComplete(earliestStart)
        ? null
        : 'Enter a date and a time, or leave both empty.',
  };
  const tagErrors = validateTags(tags);
  const shown = (error: string | null) => (hasSearched ? error : undefined);

  /** The offerings belong to one search, so a changed field takes them away. */
  function change(update: () => void): void {
    update();
    setOffering(null);
    search.reset();
  }

  function find(): void {
    setHasSearched(true);
    setOffering(null);
    if (!instanceType || Object.values(errors).some(Boolean)) return;
    search.mutate({
      instanceType,
      instanceCount: Number(count),
      durationHours: Number(days) * HOURS_PER_DAY,
      earliestStartDate: isDateTimeComplete(earliestStart) ? utcToIso(earliestStart) : undefined,
    });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (offering && !tagErrors.some(Boolean)) setIsConfirming(true);
  }

  function buy(): void {
    if (!offering) return;
    purchase.mutate(
      {
        offeringId: offering.offeringId,
        platform,
        tags: tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
      },
      {
        onSuccess: ({ capacityReservationId }) => {
          notify({
            type: 'success',
            content: `Successfully purchased a Capacity Block as Capacity Reservation ${capacityReservationId}`,
          });
          navigate(capacityReservationPaths.list);
        },
        onError: () => setIsConfirming(false),
      },
    );
  }

  return (
    <>
      <form onSubmit={submit}>
        <Form
          errorText={purchase.error?.message}
          header={
            <Header
              variant="h1"
              info={<InfoLink topic="Purchase Capacity Blocks for ML" />}
              description="Reserve accelerated instances for a future start date and a fixed duration, for example for a training run."
            >
              Purchase Capacity Blocks for ML
            </Header>
          }
          actions={
            <FormActions
              submitLabel="Purchase Capacity Block"
              isSubmitting={purchase.isPending}
              isSubmitDisabled={!search.data?.length}
              onCancel={() => navigate(capacityReservationPaths.list)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Capacity attributes</Header>}>
              <SpaceBetween size="l">
                <ColumnLayout columns={2}>
                  <FormField
                    label="Instance type"
                    controlId="block-instance-type"
                    errorText={shown(errors.instanceType)}
                  >
                    <InstanceTypeSelect
                      controlId="block-instance-type"
                      selectedType={instanceType}
                      isOffered={hasCapacityBlocks}
                      onChange={(value) => change(() => setInstanceType(value))}
                    />
                  </FormField>
                  <FormField
                    label="Total capacity"
                    constraintText={`1 to ${MAX_BLOCK_INSTANCES} instances.`}
                    errorText={shown(errors.count)}
                  >
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={count}
                      onChange={({ detail }) => change(() => setCount(detail.value))}
                    />
                  </FormField>
                  <FormField
                    label="Duration (days)"
                    constraintText="1 to 14 days, or a multiple of 7 up to 182 days."
                    errorText={shown(errors.days)}
                  >
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={days}
                      onChange={({ detail }) => change(() => setDays(detail.value))}
                    />
                  </FormField>
                  <DateTimeField
                    label="Earliest start date and time - optional"
                    constraintText="The time zone is UTC."
                    value={earliestStart}
                    errorText={shown(errors.earliestStart)}
                    onChange={(value) => change(() => setEarliestStart(value))}
                  />
                </ColumnLayout>
                <Button formAction="none" loading={search.isPending} onClick={find}>
                  Find Capacity Blocks
                </Button>
                {search.error && <Alert type="error">{search.error.message}</Alert>}
              </SpaceBetween>
            </Container>
            {search.data && (
              <Table
                items={search.data}
                trackBy="offeringId"
                selectionType="single"
                selectedItems={offering ? [offering] : []}
                onSelectionChange={({ detail }) => setOffering(detail.selectedItems[0] ?? null)}
                ariaLabels={{
                  selectionGroupLabel: 'Capacity Block selection',
                  itemSelectionLabel: (_selection, item) =>
                    `Select the offering in ${item.availabilityZone} from ${formatListDate(item.startDate)}`,
                }}
                header={
                  <Header
                    variant="h2"
                    counter={`(${search.data.length})`}
                    description={
                      hasSubmitted && !offering ? 'Select a Capacity Block to purchase.' : undefined
                    }
                  >
                    Recommended Capacity Blocks
                  </Header>
                }
                columnDefinitions={[
                  {
                    id: 'start',
                    header: 'Start date',
                    cell: (item) => formatListDate(item.startDate),
                    isRowHeader: true,
                  },
                  { id: 'end', header: 'End date', cell: (item) => formatListDate(item.endDate) },
                  {
                    id: 'zone',
                    header: 'Availability Zone',
                    cell: (item) => formatValue(item.availabilityZone),
                  },
                  { id: 'count', header: 'Total capacity', cell: (item) => item.instanceCount },
                  { id: 'fee', header: 'Upfront price', cell: formatFee },
                ]}
                empty={
                  <EmptyState
                    title="No Capacity Blocks"
                    description="No Capacity Block matches these attributes. Try another start date."
                  />
                }
              />
            )}
            {offering && (
              <Container header={<Header variant="h2">Capacity Block details</Header>}>
                <SpaceBetween size="l">
                  <FormField label="Platform" controlId="block-platform">
                    <Select
                      controlId="block-platform"
                      options={PLATFORM_OPTIONS}
                      selectedOption={
                        PLATFORM_OPTIONS.find((option) => option.value === platform) ?? null
                      }
                      onChange={({ detail }) =>
                        setPlatform(detail.selectedOption.value ?? DEFAULT_PLATFORM)
                      }
                    />
                  </FormField>
                  <FormField label="Tags - optional" stretch>
                    <TagsEditor
                      tags={tags}
                      keyErrors={hasSubmitted ? tagErrors : {}}
                      onChange={setTags}
                    />
                  </FormField>
                </SpaceBetween>
              </Container>
            )}
          </SpaceBetween>
        </Form>
      </form>
      {isConfirming && offering && (
        <TypedConfirmationModal
          visible
          title="Purchase Capacity Block"
          confirmationText="confirm"
          fieldLabel={'To purchase the Capacity Block, type "confirm" in the field.'}
          confirmLabel="Purchase"
          loading={purchase.isPending}
          onConfirm={buy}
          onDismiss={() => setIsConfirming(false)}
        >
          Purchase {offering.instanceCount} {formatValue(offering.instanceType)} in{' '}
          {formatValue(offering.availabilityZone)} for {formatFee(offering)}? You cannot change or
          cancel a Capacity Block. It stays in the emulator until its end date or the next reset.
        </TypedConfirmationModal>
      )}
    </>
  );
}
