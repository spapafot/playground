import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { dialogFailure } from '../../../../components/dialog-failure';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { FormModal } from '../../../../components/FormModal';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import {
  useDeleteWafRuleGroup,
  useSaveWafRuleGroup,
  useSetWafEnabled,
  useTurnOffWafRuleGroups,
} from '../networking-queries';
import type { DistributionSummary } from '../networking-types';
import {
  listedRuleGroups,
  offersWaf,
  ruleGroupBlocker,
  type WafOutsidePlan,
  wafOutsidePlan,
  type WafRuleGroupInfo,
} from '../waf-rule-groups';
import { WafRuleGroupModal } from './WafRuleGroupModal';

const TITLE = 'Web Application Firewall (WAF)';

type OpenDialog =
  | { action: 'disable-waf' }
  | { action: 'turn-off-outside-plan'; toTurnOff: string[]; labels: string[] }
  | { action: 'edit' | 'turn-off'; group: WafRuleGroupInfo }
  | null;

function DisableWafModal({ name, onDismiss }: { name: string; onDismiss: () => void }) {
  const setEnabled = useSetWafEnabled();
  const { notify } = useNotifications();

  function confirm(): void {
    setEnabled.mutate(
      { name, isEnabled: false },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Disabled WAF for ${name}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Disable WAF?"
      saveLabel="Disable WAF"
      saving={setEnabled.isPending}
      error={dialogFailure(setEnabled.error, 'Failed to disable WAF')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      WAF stops inspecting the requests to <strong>{name}</strong>. Its rule groups are turned off
      and their settings are deleted.
    </FormModal>
  );
}

function TurnOffRuleGroupModal({
  name,
  group,
  onDismiss,
}: {
  name: string;
  group: WafRuleGroupInfo;
  onDismiss: () => void;
}) {
  const deleteRuleGroup = useDeleteWafRuleGroup();
  const { notify } = useNotifications();

  function confirm(): void {
    deleteRuleGroup.mutate(
      { name, ruleGroup: group.name },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Turned off ${group.label} for ${name}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header={`Turn off ${group.label}?`}
      saveLabel="Turn off"
      saving={deleteRuleGroup.isPending}
      error={dialogFailure(deleteRuleGroup.error, 'Failed to turn off the rule group')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      The settings of <strong>{group.label}</strong> are deleted. You enter them again when you turn
      it on.
    </FormModal>
  );
}

function TurnOffOutsidePlanModal({
  name,
  toTurnOff,
  labels,
  onDismiss,
}: {
  name: string;
  toTurnOff: string[];
  labels: string[];
  onDismiss: () => void;
}) {
  const turnOff = useTurnOffWafRuleGroups();
  const { notify } = useNotifications();

  function confirm(): void {
    turnOff.mutate(
      { name, ruleGroups: toTurnOff },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Turned off ${labels.join(', ')} for ${name}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Turn off the rule groups that need the largest plan?"
      saveLabel="Turn off"
      saving={turnOff.isPending}
      error={dialogFailure(turnOff.error, 'Failed to turn off the rule groups')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      These rule groups stop blocking requests and their settings are deleted:{' '}
      <strong>{labels.join(', ')}</strong>.
    </FormModal>
  );
}

function RuleGroups({
  distribution,
  onOpenDialog,
}: {
  distribution: DistributionSummary;
  onOpenDialog: (dialog: OpenDialog) => void;
}) {
  const saveRuleGroup = useSaveWafRuleGroup();
  const deleteRuleGroup = useDeleteWafRuleGroup();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { name, bundleId, waf } = distribution;
  const ruleGroups = listedRuleGroups(waf.ruleGroups);
  const isOn = (group: WafRuleGroupInfo) => waf.ruleGroups.some((item) => item.name === group.name);
  // Every change writes the whole list, so one has to end before the next one
  const isSaving = saveRuleGroup.isPending || deleteRuleGroup.isPending;
  // Lightsail refuses to change one while another is on that the plan does not include
  const outsidePlan = wafOutsidePlan(waf, bundleId);

  function changeStatus(group: WafRuleGroupInfo, isNowOn: boolean): void {
    if (group.settingsKind) {
      onOpenDialog({ action: isNowOn ? 'edit' : 'turn-off', group });
      return;
    }
    const onOrOff = isNowOn ? 'on' : 'off';
    const callbacks = {
      onSuccess: () =>
        notify({ type: 'success', content: `Turned ${onOrOff} ${group.label} for ${name}.` }),
      onError: (error: ApiError) => reportError(error, `Failed to turn ${onOrOff} ${group.label}`),
    };
    if (isNowOn) {
      saveRuleGroup.mutate({ name, ruleGroup: group.name, settings: {} }, callbacks);
    } else {
      deleteRuleGroup.mutate({ name, ruleGroup: group.name }, callbacks);
    }
  }

  return (
    <Table
      variant="embedded"
      trackBy="name"
      items={ruleGroups}
      ariaLabels={{ tableLabel: 'WAF rule groups' }}
      header={
        <Header
          variant="h3"
          counter={`(${ruleGroups.length})`}
          description="A request that matches a rule group which is on is blocked."
        >
          WAF rule groups
        </Header>
      }
      columnDefinitions={[
        { id: 'name', header: 'Rule group', isRowHeader: true, cell: ({ label }) => label },
        { id: 'description', header: 'Description', cell: ({ description }) => description },
        {
          id: 'status',
          header: 'Change status',
          cell: (group) => {
            const blocker = isOn(group) ? null : ruleGroupBlocker(group, bundleId);
            return (
              <DoubleClickGuard>
                <Toggle
                  checked={isOn(group)}
                  disabled={isSaving || blocker !== null || outsidePlan !== null}
                  description={blocker ?? undefined}
                  ariaLabel={group.label}
                  onChange={({ detail }) => changeStatus(group, detail.checked)}
                >
                  {isOn(group) ? 'On' : 'Off'}
                </Toggle>
              </DoubleClickGuard>
            );
          },
        },
        {
          id: 'actions',
          header: 'Action',
          cell: (group) =>
            group.settingsKind && isOn(group) && !outsidePlan ? (
              <Button
                variant="icon"
                iconName="edit"
                ariaLabel={`Edit ${group.label}`}
                onClick={() => onOpenDialog({ action: 'edit', group })}
              />
            ) : null,
        },
      ]}
    />
  );
}

/**
 * "Security" (built without a capture): WAF with its rule groups. A plan that was changed outside
 * of this page can leave more on than it includes, and that has to go off first.
 */
export function SecurityTab({ distribution }: { distribution: DistributionSummary }) {
  const setEnabled = useSetWafEnabled();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const closeDialog = () => setDialog(null);
  const { name, bundleId, waf } = distribution;
  const outsidePlan = wafOutsidePlan(waf, bundleId);

  function openTurnOffDialog({ toTurnOff, ruleGroups }: WafOutsidePlan): void {
    if (toTurnOff === 'all') return;
    setDialog({ action: 'turn-off-outside-plan', toTurnOff, labels: ruleGroups });
  }

  function enable(): void {
    setEnabled.mutate(
      { name, isEnabled: true },
      {
        onSuccess: () => notify({ type: 'success', content: `Enabled WAF for ${name}.` }),
        onError: (error) => reportError(error, 'Failed to enable WAF'),
      },
    );
  }

  const action = waf.isEnabled ? (
    <Button onClick={() => setDialog({ action: 'disable-waf' })}>Disable WAF</Button>
  ) : (
    <DoubleClickGuard>
      <Button
        variant="primary"
        loading={setEnabled.isPending}
        disabled={!offersWaf(bundleId)}
        disabledReason="The smallest distribution plan does not include WAF. Change the plan first."
        onClick={enable}
      >
        Enable WAF
      </Button>
    </DoubleClickGuard>
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic={TITLE} />}
          description="Inspects the requests to the distribution and blocks the harmful ones."
          actions={action}
        >
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {outsidePlan && (
          <Alert
            type="warning"
            header="The plan does not include all of this"
            action={
              outsidePlan.toTurnOff !== 'all' && (
                <Button onClick={() => openTurnOffDialog(outsidePlan)}>
                  Turn off these rule groups
                </Button>
              )
            }
          >
            {outsidePlan.toTurnOff === 'all'
              ? 'WAF is on, but the smallest plan does not include it. Lightsail refuses changes of the origin, the caching and WAF until you disable WAF.'
              : `These rule groups need the largest plan: ${outsidePlan.ruleGroups.join(', ')}. Lightsail refuses changes of the origin, the caching and WAF until you turn them off.`}
          </Alert>
        )}
        {waf.isEnabled ? (
          <RuleGroups distribution={distribution} onOpenDialog={setDialog} />
        ) : (
          <Box variant="p">
            WAF is off. After you enable it, turn on the rule groups that fit your application.
          </Box>
        )}
      </SpaceBetween>
      {dialog?.action === 'disable-waf' && <DisableWafModal name={name} onDismiss={closeDialog} />}
      {dialog?.action === 'turn-off-outside-plan' && (
        <TurnOffOutsidePlanModal
          name={name}
          toTurnOff={dialog.toTurnOff}
          labels={dialog.labels}
          onDismiss={closeDialog}
        />
      )}
      {dialog?.action === 'turn-off' && (
        <TurnOffRuleGroupModal name={name} group={dialog.group} onDismiss={closeDialog} />
      )}
      {dialog?.action === 'edit' && dialog.group.settingsKind && (
        <WafRuleGroupModal
          distribution={distribution}
          group={dialog.group}
          settingsKind={dialog.group.settingsKind}
          onDismiss={closeDialog}
        />
      )}
    </Container>
  );
}
