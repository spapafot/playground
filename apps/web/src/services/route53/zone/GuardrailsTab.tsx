import Badge from '@cloudscape-design/components/badge';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Toggle from '@cloudscape-design/components/toggle';
import { useState, type ReactNode } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications } from '../../../shell/notifications';
import type { GuardrailStatuses, HostedZoneDetail } from '../route53-types';
import { useSaveGuardrails } from '../zone-features-queries';
import { FeatureStatus } from './FeatureStatus';
import {
  DELETION_CHECKS,
  type Guardrail,
  isGuardrailOn,
  NAME_SERVER_CHECKS,
  summarizeGuardrails,
  switchedGuardrails,
} from './guardrails';

const NAME_SERVER_TITLE = 'Name server integrity checks';
const DELETION_TITLE = 'Deletion checks';

interface CheckGroup {
  title: string;
  checks: readonly Guardrail[];
}

const NAME_SERVER_GROUP: CheckGroup = { title: NAME_SERVER_TITLE, checks: NAME_SERVER_CHECKS };
const DELETION_GROUP: CheckGroup = { title: DELETION_TITLE, checks: DELETION_CHECKS };

interface EditGuardrailsModalProps {
  zoneId: string;
  group: CheckGroup;
  /** As they were when the dialog opened. */
  statuses: GuardrailStatuses;
  onDismiss: () => void;
}

/** Built without a capture. */
function EditGuardrailsModal({ zoneId, group, statuses, onDismiss }: EditGuardrailsModalProps) {
  const { notify } = useNotifications();
  const saveGuardrails = useSaveGuardrails(zoneId);
  const [current, setCurrent] = useState(statuses);

  function save(): void {
    const switched = switchedGuardrails(statuses, current);
    if (Object.keys(switched).length === 0) {
      onDismiss();
      return;
    }
    saveGuardrails.mutate(switched, {
      onSuccess: () => {
        notify({ type: 'success', content: `The ${group.title.toLowerCase()} were updated.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      size="medium"
      header={`Edit ${group.title.toLowerCase()}`}
      saving={saveGuardrails.isPending}
      error={dialogFailure(saveGuardrails.error, 'Failed to update the checks')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        {group.checks
          .filter(({ isManaged }) => !isManaged)
          .map(({ name, label, description, hasNoEffect }) => (
            <Toggle
              key={name}
              checked={isGuardrailOn(current, name)}
              description={
                hasNoEffect ? `${description} The emulator doesn't run this check.` : description
              }
              onChange={({ detail }) =>
                setCurrent((before) => ({
                  ...before,
                  [name]: detail.checked ? 'ENABLED' : 'DISABLED',
                }))
              }
            >
              {label}
            </Toggle>
          ))}
      </SpaceBetween>
    </FormModal>
  );
}

interface ChecksTableProps {
  group: CheckGroup;
  description: string;
  statuses: GuardrailStatuses;
  actions: ReactNode;
}

function ChecksTable({ group, description, statuses, actions }: ChecksTableProps) {
  const summary = summarizeGuardrails(statuses, group.checks);
  return (
    <Table
      items={[...group.checks]}
      trackBy="name"
      wrapLines
      ariaLabels={{ tableLabel: group.title }}
      header={
        <Header
          variant="h2"
          info={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <Badge color={summary.color}>{summary.text}</Badge>
              <InfoLink topic={group.title} />
            </SpaceBetween>
          }
          description={description}
          actions={actions}
        >
          {group.title}
        </Header>
      }
      columnDefinitions={[
        { id: 'check', header: 'Check', cell: ({ label }) => label, isRowHeader: true, width: 240 },
        {
          id: 'status',
          header: 'Status',
          cell: ({ name }) => <FeatureStatus status={statuses[name] ?? 'DISABLED'} />,
          width: 160,
        },
        {
          id: 'validates',
          header: 'What it validates',
          cell: ({ description: text, isManaged, hasNoEffect }) =>
            isManaged || hasNoEffect ? `${text} The emulator doesn't run this check.` : text,
        },
      ]}
    />
  );
}

interface GuardrailsTabProps {
  zone: HostedZoneDetail;
  onUpgrade: () => void;
}

export function GuardrailsTab({ zone, onUpgrade }: GuardrailsTabProps) {
  const [dialog, setDialog] = useState<{
    group: CheckGroup;
    statuses: GuardrailStatuses;
  } | null>(null);
  const isStandard = zone.tier === 'STANDARD';
  const openEdit = (group: CheckGroup) => setDialog({ group, statuses: zone.guardrails });

  return (
    <SpaceBetween size="l">
      <ChecksTable
        group={NAME_SERVER_GROUP}
        statuses={zone.guardrails}
        description="Block name server (NS) record changes that would break DNS resolution. In AWS, the name server format and NS delegation authority checks are always on."
        actions={
          <Button
            ariaLabel={`Edit ${NAME_SERVER_TITLE}`}
            onClick={() => openEdit(NAME_SERVER_GROUP)}
          >
            Edit
          </Button>
        }
      />
      <ChecksTable
        group={DELETION_GROUP}
        statuses={zone.guardrails}
        description="Block deletion of records and delegations. Available on advanced hosted zones."
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            {isStandard && <Button onClick={onUpgrade}>Upgrade to advanced</Button>}
            <Button
              ariaLabel={`Edit ${DELETION_TITLE}`}
              disabled={isStandard}
              disabledReason={
                isStandard ? 'Upgrade the hosted zone to the advanced tier first.' : undefined
              }
              onClick={() => openEdit(DELETION_GROUP)}
            >
              Edit
            </Button>
          </SpaceBetween>
        }
      />
      {dialog && (
        <EditGuardrailsModal
          zoneId={zone.id}
          group={dialog.group}
          statuses={dialog.statuses}
          onDismiss={() => setDialog(null)}
        />
      )}
    </SpaceBetween>
  );
}
