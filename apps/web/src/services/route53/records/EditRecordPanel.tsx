import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useEffect, useMemo, useState, type FormEvent } from 'react';

import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { saveFailure } from '../../../api/use-loaded-state';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { errorsOfChanges } from '../../../utils/edited-form';
import { route53Keys, useRecords, useUpdateRecord } from '../route53-queries';
import type { DnsRecord, HostedZone, RecordInput } from '../route53-types';
import { RecordFields } from './fields/RecordFields';
import {
  describeRecordValues,
  ERROR_SOURCES,
  othersWithSameTtl,
  reapplyRecord,
  toFormValues,
  toRecordInput,
  validateRecord,
} from './record-form';
import { isZoneRecord, recordKey, recordLabel } from './record-names';

const REMOVED_MESSAGE =
  'This record was deleted since you opened it. Copy what you need and cancel. To have it again, create a new record.';

interface EditRecordPanelProps {
  zone: HostedZone;
  record: DnsRecord;
  /** Tells the page whether there is input that would be lost. */
  onTouched: (isTouched: boolean) => void;
  onCancel: () => void;
  onSaved: (record: RecordInput) => void;
}

interface EditRecordFormProps extends Omit<EditRecordPanelProps, 'record'> {
  openedKey: string;
  /** All records of the zone, as they were read when the form opened. */
  openedWith: DnsRecord[];
}

function EditRecordForm({
  zone,
  openedKey,
  openedWith,
  onTouched,
  onCancel,
  onSaved,
}: EditRecordFormProps) {
  const { notify } = useNotifications();
  const updateRecord = useUpdateRecord(zone.id);
  const findRecord = (records: DnsRecord[]) =>
    records.find((record) => recordKey(record) === openedKey);
  // The record that the form was opened with stands in for one that was deleted meanwhile
  const [firstRecord] = useState(() => findRecord(openedWith));
  const { state, opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    route53Keys.records(zone.id),
    openedWith,
    (records) => toFormValues((findRecord(records) ?? firstRecord) as DnsRecord, zone),
    { reapply: reapplyRecord, describe: describeRecordValues },
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isTouched = !isSameValue(values, opened);
  useEffect(() => onTouched(isTouched), [onTouched, isTouched]);

  const stored = findRecord(state);
  const record = (stored ?? firstRecord) as DnsRecord;
  const currentErrors = errorsOfChanges(
    validateRecord(values, record),
    values,
    opened,
    ERROR_SOURCES,
  );
  const failure = saveFailure(updateRecord.error, 'Failed to update record');
  const ttlGroup = othersWithSameTtl(values, record, state, zone);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(currentErrors).length > 0) return;
    if (!isTouched) {
      onCancel();
      return;
    }
    const input = toRecordInput(values, zone, { record, values: opened });
    updateRecord.mutate(
      { loaded: record, record: input, loadedGroup: input.ttl === record.ttl ? [] : ttlGroup },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The ${recordLabel(input)} was updated.` });
          onSaved(input);
        },
        onError: (error) => reloadAfter(error),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <SpaceBetween size="l">
        <RecordFields
          columns={1}
          zone={zone}
          records={state}
          values={values}
          errors={hasSubmitted ? currentErrors : {}}
          hasFixedIdentity={isZoneRecord(record, zone)}
          ttlDescription={
            ttlGroup.length > 0 &&
            `The weighted records of one name and type have the same TTL. A new TTL applies to all ${ttlGroup.length + 1} records.`
          }
          onChange={change}
        />
        {failure && <DialogError error={failure} />}
        {hasChanged &&
          (stored ? (
            <ChangedFieldsAlert
              setting={
                isSameValue(record, firstRecord) ? 'The group of weighted records' : 'The record'
              }
              replaced={replaced}
            />
          ) : (
            <Alert type="warning">{REMOVED_MESSAGE}</Alert>
          ))}
        <Box float="right">
          <FormActions
            submitLabel="Save"
            isSubmitting={updateRecord.isPending}
            isSubmitDisabled={!stored}
            onCancel={onCancel}
          />
        </Box>
      </SpaceBetween>
    </form>
  );
}

/** Edits one record in the side panel. It starts from the records as they are now. */
export function EditRecordPanel({ record, ...props }: EditRecordPanelProps) {
  const query = useRecords(props.zone.id);
  const openedWith = freshData(query);
  const openedKey = useMemo(() => recordKey(record), [record]);

  if (query.error && !openedWith) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="record"
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!openedWith) return <LoadingState text="Loading record" />;
  return <EditRecordFormOrRemoved {...props} openedKey={openedKey} openedWith={openedWith} />;
}

function EditRecordFormOrRemoved(props: EditRecordFormProps) {
  const [exists] = useState(() =>
    props.openedWith.some((record) => recordKey(record) === props.openedKey),
  );
  return exists ? <EditRecordForm {...props} /> : <Alert type="warning">{REMOVED_MESSAGE}</Alert>;
}
