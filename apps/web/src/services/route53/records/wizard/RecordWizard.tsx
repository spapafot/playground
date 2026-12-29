import type { WizardProps } from '@cloudscape-design/components/wizard';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DialogError } from '../../../../components/DialogError';
import { FormWizard } from '../../../../components/FormWizard';
import { InfoLink } from '../../../../components/InfoLink';
import { useWizardSteps, WIZARD_I18N_STRINGS } from '../../../../components/use-wizard-steps';
import { route53Paths } from '../../route53-paths';
import { useRecords } from '../../route53-queries';
import type { HostedZone, RoutingPolicy } from '../../route53-types';
import { POLICY_OPTIONS } from '../fields/policy-options';
import { nextDraftKey, type RecordDraft } from '../record-drafts';
import { NEW_RECORD, type RecordFormValues } from '../record-form';
import { RecordsTable } from '../RecordsTable';
import { useSubmitRecords } from '../use-submit-records';
import { DefineRecordModal } from './DefineRecordModal';
import { RecordDraftsTable } from './RecordDraftsTable';
import { WIZARD_POLICIES } from './wizard-policies';

const RECORDS_STEP = 1;
const POLICY_TITLE = 'Choose routing policy';
const RECORDS_TITLE = 'Configure records';

export interface WizardValues {
  policy: RoutingPolicy;
  /** Of every policy, so that a look at another policy loses nothing. */
  drafts: readonly RecordDraft[];
}

export const NEW_WIZARD: WizardValues = { policy: 'simple', drafts: [] };

/** The records of a routing policy share name, type and TTL, so the next one starts with them. */
function startValues(
  policy: RoutingPolicy,
  previous: RecordFormValues | undefined,
): RecordFormValues {
  if (policy === 'simple' || !previous) return { ...NEW_RECORD, policy };
  const { subdomain, type, ttl } = previous;
  return { ...NEW_RECORD, policy, subdomain, type, ttl };
}

interface RecordWizardProps {
  zone: HostedZone;
  values: WizardValues;
  onChange: (values: WizardValues) => void;
  onSwitchToQuickCreate: () => void;
}

export function RecordWizard({ zone, values, onChange, onSwitchToQuickCreate }: RecordWizardProps) {
  const navigate = useNavigate();
  const records = useRecords(zone.id);
  const { submit, isSubmitting, failure } = useSubmitRecords(zone);
  const steps = useWizardSteps(() => true, RECORDS_STEP);
  /** The record in the dialog, which is a new one as long as the list doesn't have its key. */
  const [defined, setDefined] = useState<RecordDraft | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { policy } = values;
  const drafts = values.drafts.filter((draft) => draft.values.policy === policy);

  function saveDraft(draft: RecordDraft): void {
    const isListed = values.drafts.some(({ key }) => key === draft.key);
    onChange({
      ...values,
      drafts: isListed
        ? values.drafts.map((current) => (current.key === draft.key ? draft : current))
        : [...values.drafts, draft],
    });
    setDefined(null);
  }

  const wizardSteps: WizardProps.Step[] = [
    {
      title: POLICY_TITLE,
      info: <InfoLink topic={POLICY_TITLE} />,
      description: 'The routing policy determines how Amazon Route 53 responds to queries.',
      content: (
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <Link variant="primary" onFollow={onSwitchToQuickCreate}>
                  Switch to quick create
                </Link>
              }
            >
              Routing policy
            </Header>
          }
        >
          <Tiles
            ariaLabel="Routing policy"
            columns={3}
            value={policy}
            items={POLICY_OPTIONS.map(({ value, label }) => ({
              value,
              label,
              description: WIZARD_POLICIES[value].description,
            }))}
            onChange={({ detail }) =>
              onChange({ ...values, policy: detail.value as RoutingPolicy })
            }
          />
        </Container>
      ),
    },
    {
      title: RECORDS_TITLE,
      info: <InfoLink topic={RECORDS_TITLE} />,
      description: 'You can create multiple records at a time that have the same routing policy.',
      errorText: hasSubmitted && drafts.length === 0 ? 'Define at least one record.' : undefined,
      content: (
        <SpaceBetween size="l">
          <RecordDraftsTable
            zone={zone}
            policy={policy}
            drafts={drafts}
            onDefine={() =>
              setDefined({
                key: nextDraftKey(values.drafts),
                values: startValues(policy, drafts.at(-1)?.values),
              })
            }
            onEdit={setDefined}
            onDelete={(keys) =>
              onChange({
                ...values,
                drafts: values.drafts.filter(({ key }) => !keys.includes(key)),
              })
            }
          />
          {failure && <DialogError error={failure} />}
          <ExpandableSection headerText="Existing records">
            <RecordsTable zoneId={zone.id} title="Existing records" />
          </ExpandableSection>
        </SpaceBetween>
      ),
    },
  ];

  return (
    <>
      <FormWizard
        steps={wizardSteps}
        activeStepIndex={steps.activeStepIndex}
        i18nStrings={WIZARD_I18N_STRINGS}
        submitButtonText="Create records"
        isLoadingNextStep={isSubmitting}
        onNavigate={({ detail }) => steps.navigate(detail.requestedStepIndex)}
        onCancel={() => navigate(route53Paths.hostedZone(zone.id))}
        onSubmit={() => {
          setHasSubmitted(true);
          if (drafts.length > 0) submit(drafts);
        }}
      />
      {defined && (
        <DefineRecordModal
          zone={zone}
          records={records.data ?? []}
          initialValues={defined.values}
          others={drafts.filter(({ key }) => key !== defined.key).map((draft) => draft.values)}
          onDefine={(recordValues) => saveDraft({ key: defined.key, values: recordValues })}
          onDismiss={() => setDefined(null)}
        />
      )}
    </>
  );
}
