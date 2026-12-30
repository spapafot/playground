import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadedZone } from '../components/LoadedZone';
import { useSubmittedRows } from '../components/use-submitted-rows';
import { route53Paths } from '../route53-paths';
import { useRecords } from '../route53-queries';
import type { HostedZone } from '../route53-types';
import { RecordFields } from './fields/RecordFields';
import { nextDraftKey, type RecordDraft, validateDraft } from './record-drafts';
import { NEW_RECORD, type RecordFormErrors, type RecordFormValues } from './record-form';
import { RecordsTable } from './RecordsTable';
import { useSubmitRecords } from './use-submit-records';
import { NEW_WIZARD, RecordWizard } from './wizard/RecordWizard';

const TITLE = 'Create record';
const METHODS = [
  {
    title: 'Quick create (recommended for expert users)',
    text: 'Choose this method if you are confident in the process of creating records and know which options you need.',
  },
  {
    title: 'Wizard (recommended for new users)',
    text: 'Choose this method if you need more explanations as you create your record.',
  },
];

/** The errors of each record. Two of them can't be the same record. */
function validateDrafts(drafts: readonly RecordDraft[], zone: HostedZone): RecordFormErrors[] {
  return drafts.map(({ values }, index) =>
    validateDraft(
      values,
      drafts.slice(0, index).map((draft) => draft.values),
      zone,
    ),
  );
}

interface QuickCreateFormProps {
  zone: HostedZone;
  drafts: readonly RecordDraft[];
  onChange: (drafts: readonly RecordDraft[]) => void;
  onSwitchToWizard: () => void;
}

function QuickCreateForm({ zone, drafts, onChange, onSwitchToWizard }: QuickCreateFormProps) {
  const navigate = useNavigate();
  const records = useRecords(zone.id);
  const { submit, isSubmitting, failure } = useSubmitRecords(zone);
  const { isSubmitted, submitRows, forgetRow } = useSubmittedRows();
  const errors = validateDrafts(drafts, zone);

  function changeDraft(key: number, changes: Partial<RecordFormValues>): void {
    onChange(
      drafts.map((draft) =>
        draft.key === key ? { key, values: { ...draft.values, ...changes } } : draft,
      ),
    );
  }

  function removeDraft(key: number): void {
    onChange(drafts.filter((draft) => draft.key !== key));
    forgetRow(key);
  }

  function submitForm(event: FormEvent): void {
    event.preventDefault();
    submitRows(drafts);
    if (errors.some((found) => Object.keys(found).length > 0)) return;
    submit(drafts);
  }

  return (
    <form onSubmit={submitForm} noValidate>
      <Form
        actions={
          <FormActions
            submitLabel="Create records"
            isSubmitting={isSubmitting}
            onCancel={() => navigate(route53Paths.hostedZone(zone.id))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                actions={
                  <Link variant="primary" onFollow={onSwitchToWizard}>
                    Switch to wizard
                  </Link>
                }
              >
                Quick create record
              </Header>
            }
            footer={
              <Box float="right">
                <Button
                  formAction="none"
                  onClick={() =>
                    onChange([...drafts, { key: nextDraftKey(drafts), values: NEW_RECORD }])
                  }
                >
                  Add another record
                </Button>
              </Box>
            }
          >
            <SpaceBetween size="l">
              {drafts.map((draft, index) => (
                <ExpandableSection
                  key={draft.key}
                  defaultExpanded
                  variant="inline"
                  headerText={`Record ${index + 1}`}
                  headerActions={
                    <Button
                      formAction="none"
                      ariaLabel={`Delete record ${index + 1}`}
                      disabled={drafts.length === 1}
                      onClick={() => removeDraft(draft.key)}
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
                    values={draft.values}
                    errors={isSubmitted(draft) ? (errors[index] ?? {}) : {}}
                    onChange={(changes) => changeDraft(draft.key, changes)}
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

function CreationMethods() {
  return (
    <ExpandableSection variant="container" defaultExpanded headerText="Record creation method">
      <ColumnLayout columns={METHODS.length}>
        {METHODS.map(({ title, text }) => (
          <div key={title}>
            <Box variant="awsui-key-label">{title}</Box>
            <Box variant="p">{text}</Box>
          </div>
        ))}
      </ColumnLayout>
    </ExpandableSection>
  );
}

/** Each way keeps its own input, so switching to the other one and back loses nothing. */
function CreateRecord({ zone }: { zone: HostedZone }) {
  const [isWizard, setIsWizard] = useState(false);
  const [quickDrafts, setQuickDrafts] = useState<readonly RecordDraft[]>([
    { key: 0, values: NEW_RECORD },
  ]);
  const [wizardValues, setWizardValues] = useState(NEW_WIZARD);

  if (isWizard) {
    return (
      <RecordWizard
        zone={zone}
        values={wizardValues}
        onChange={setWizardValues}
        onSwitchToQuickCreate={() => setIsWizard(false)}
      />
    );
  }
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic={TITLE} />}>
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <QuickCreateForm
          zone={zone}
          drafts={quickDrafts}
          onChange={setQuickDrafts}
          onSwitchToWizard={() => setIsWizard(true)}
        />
        <ExpandableSection
          headerText="View existing records"
          headerDescription={`The following table lists the existing records in ${zone.name}.`}
          variant="default"
        >
          <RecordsTable zoneId={zone.id} title="Existing records" />
        </ExpandableSection>
      </SpaceBetween>
    </ContentLayout>
  );
}

export function CreateRecordPage() {
  return (
    <LoadedZone>
      {(zone) => (
        <SpaceBetween size="l">
          <CreationMethods />
          <CreateRecord zone={zone} />
        </SpaceBetween>
      )}
    </LoadedZone>
  );
}
