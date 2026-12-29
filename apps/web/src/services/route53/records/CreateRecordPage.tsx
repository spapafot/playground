import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications } from '../../../shell/notifications';
import { LoadedZone } from '../components/LoadedZone';
import { route53Paths } from '../route53-paths';
import { useCreateRecords, useRecords } from '../route53-queries';
import type { HostedZone } from '../route53-types';
import { RecordFields } from './fields/RecordFields';
import {
  NEW_RECORD,
  type RecordFormErrors,
  type RecordFormValues,
  toNewRecord,
  validateRecord,
} from './record-form';
import { recordKey, recordLabel } from './record-names';
import { RecordsTable } from './RecordsTable';

const TITLE = 'Create record';

interface RecordDraft {
  key: number;
  values: RecordFormValues;
}

/** The errors of each record. Two of them can't be the same record. */
function validateDrafts(drafts: readonly RecordDraft[], zone: HostedZone): RecordFormErrors[] {
  const keys = drafts.map(({ values }) => recordKey(toNewRecord(values, zone)));
  return drafts.map(({ values }, index) => {
    const errors = validateRecord(values);
    const isRepeated = keys.indexOf(keys[index] ?? '') < index;
    if (!isRepeated) return errors;
    return values.policy === 'simple'
      ? { subdomain: 'Another record above has the same name and type.', ...errors }
      : { recordId: 'Another record above has the same name, type and record ID.', ...errors };
  });
}

function QuickCreateForm({ zone }: { zone: HostedZone }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const records = useRecords(zone.id);
  const createRecords = useCreateRecords(zone.id);
  const [drafts, setDrafts] = useState<RecordDraft[]>([{ key: 0, values: NEW_RECORD }]);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateDrafts(drafts, zone) : [];
  const zonePath = route53Paths.hostedZone(zone.id);
  const failure = dialogFailure(createRecords.error, 'Failed to create records');

  function changeDraft(key: number, changes: Partial<RecordFormValues>): void {
    setDrafts((current) =>
      current.map((draft) =>
        draft.key === key ? { key, values: { ...draft.values, ...changes } } : draft,
      ),
    );
  }

  function addDraft(): void {
    setDrafts((current) => [
      ...current,
      { key: Math.max(...current.map(({ key }) => key)) + 1, values: NEW_RECORD },
    ]);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (validateDrafts(drafts, zone).some((found) => Object.keys(found).length > 0)) return;
    const newRecords = drafts.map(({ values }) => toNewRecord(values, zone));
    createRecords.mutate(newRecords, {
      onSuccess: () => {
        const [first] = newRecords;
        notify({
          type: 'success',
          content:
            newRecords.length === 1 && first
              ? `The ${recordLabel(first)} was created in ${zone.name}.`
              : `${newRecords.length} records were created in ${zone.name}.`,
        });
        navigate(zonePath);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        actions={
          <FormActions
            submitLabel="Create records"
            isSubmitting={createRecords.isPending}
            onCancel={() => navigate(zonePath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={<Header variant="h2">Quick create record</Header>}
            footer={
              <Box float="right">
                <Button formAction="none" onClick={addDraft}>
                  Add another record
                </Button>
              </Box>
            }
          >
            <SpaceBetween size="l">
              {drafts.map(({ key, values }, index) => (
                <ExpandableSection
                  key={key}
                  defaultExpanded
                  variant="inline"
                  headerText={`Record ${index + 1}`}
                  headerActions={
                    <Button
                      formAction="none"
                      ariaLabel={`Delete record ${index + 1}`}
                      disabled={drafts.length === 1}
                      onClick={() =>
                        setDrafts((current) => current.filter((draft) => draft.key !== key))
                      }
                    >
                      Delete
                    </Button>
                  }
                >
                  <RecordFields
                    columns={2}
                    hasProtection
                    zone={zone}
                    records={records.data ?? []}
                    values={values}
                    errors={errors[index] ?? {}}
                    onChange={(changes) => changeDraft(key, changes)}
                  />
                </ExpandableSection>
              ))}
            </SpaceBetween>
          </Container>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateRecordPage() {
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic={TITLE} />}>
          {TITLE}
        </Header>
      }
    >
      <LoadedZone>
        {(zone) => (
          <SpaceBetween size="l">
            <QuickCreateForm zone={zone} />
            <ExpandableSection
              headerText="View existing records"
              headerDescription={`The following table lists the existing records in ${zone.name}.`}
              variant="default"
            >
              <RecordsTable zoneId={zone.id} title="Existing records" />
            </ExpandableSection>
          </SpaceBetween>
        )}
      </LoadedZone>
    </ContentLayout>
  );
}
