import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ec2Paths } from '../ec2-paths';
import { PreviewRulesModal } from './PreviewRulesModal';
import { RulesEditor } from './RulesEditor';
import {
  hasRuleErrors,
  toRuleDraft,
  toRuleInput,
  validateRuleDraft,
  type RuleDraft,
} from './security-group-rules';
import { usePreviewRules, useSaveRules, useSecurityGroup } from './security-groups-queries';
import type {
  RuleChanges,
  RuleDirection,
  RulesEdit,
  SecurityGroupRule,
} from './security-group-types';

const PAGE_TEXT: Record<RuleDirection, { title: string; description: string; section: string }> = {
  inbound: {
    title: 'Edit inbound rules',
    description: "Inbound rules control the incoming traffic that's allowed to reach the instance.",
    section: 'Inbound rules',
  },
  outbound: {
    title: 'Edit outbound rules',
    description:
      "Outbound rules control the outgoing traffic that's allowed to leave the instance.",
    section: 'Outbound rules',
  },
};

/** "Edit inbound rules" and "Edit outbound rules": one rule editor for the whole direction. */
export function EditRulesPage({ direction }: { direction: RuleDirection }) {
  const { groupId = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const group = useSecurityGroup(groupId);
  const saveRules = useSaveRules(groupId, direction);
  const previewRules = usePreviewRules(groupId, direction);
  const [preview, setPreview] = useState<RuleChanges | null>(null);
  const [drafts, setDrafts] = useState<RuleDraft[] | null>(null);
  const [startedFrom, setStartedFrom] = useState<SecurityGroupRule[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const text = PAGE_TEXT[direction];
  const loadedRules =
    direction === 'inbound' ? group.data?.inboundRules : group.data?.outboundRules;

  // The rows start from the rules once they load, and later refetches leave the edits alone
  useEffect(() => {
    if (!loadedRules || drafts !== null) return;
    setDrafts(loadedRules.map((rule) => toRuleDraft(rule)));
    setStartedFrom(loadedRules);
  }, [loadedRules, drafts]);

  function cancel(): void {
    navigate(ec2Paths.securityGroup(groupId));
  }

  /** The edit to send, or null while a rule has an error. */
  function validEdit(): RulesEdit | null {
    if (!drafts) return null;
    setHasSubmitted(true);
    if (drafts.some((draft) => hasRuleErrors(validateRuleDraft(draft, direction)))) return null;
    return { rules: drafts.map(toRuleInput), loaded: startedFrom };
  }

  function showPreview(): void {
    const edit = validEdit();
    if (!edit) return;
    previewRules.mutate(edit, {
      onSuccess: setPreview,
      onError: (error) => reportError(error, 'Failed to preview the changes'),
    });
  }

  function save(): void {
    const edit = validEdit();
    if (!edit || !group.data) return;
    const { groupName } = group.data;
    saveRules.mutate(edit, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `${direction === 'inbound' ? 'Inbound' : 'Outbound'} security group rules successfully modified on security group (${groupId} | ${groupName})`,
        });
        navigate(ec2Paths.securityGroup(groupId));
      },
      onError: (error) => reportError(error, `Failed to modify ${direction} security group rules`),
      onSettled: () => setPreview(null),
    });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    save();
  }

  if (isNotFound(group.error)) {
    return (
      <NotFoundState
        title="Security group not found"
        message={`The security group ${groupId} does not exist in this Region.`}
        backHref={ec2Paths.securityGroups}
        backText="Back to Security Groups"
      />
    );
  }

  return (
    <>
      <form onSubmit={submit}>
        <Form
          header={
            <Header
              variant="h1"
              info={<InfoLink topic={text.title} />}
              description={text.description}
            >
              {text.title}
            </Header>
          }
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" formAction="none" onClick={cancel}>
                Cancel
              </Button>
              <Button
                formAction="none"
                loading={previewRules.isPending}
                disabled={!drafts}
                onClick={showPreview}
              >
                Preview changes
              </Button>
              <Button variant="primary" loading={saveRules.isPending} disabled={!drafts}>
                Save rules
              </Button>
            </SpaceBetween>
          }
        >
          <SpaceBetween size="l">
            {group.error && !isNotFound(group.error) && (
              <ResourceErrorAlert
                error={group.error}
                resourceLabel="security group"
                onRetry={() => void group.refetch()}
              />
            )}
            <Container
              header={
                <Header variant="h2" info={<InfoLink topic={text.section} />}>
                  {text.section}
                </Header>
              }
            >
              {drafts ? (
                <RulesEditor
                  direction={direction}
                  drafts={drafts}
                  onChange={setDrafts}
                  showErrors={hasSubmitted}
                  showRuleIds
                  vpcId={group.data?.vpcId ?? undefined}
                  empty={`This security group has no ${text.section.toLowerCase()}.`}
                />
              ) : (
                <LoadingState text="Loading security group rules" />
              )}
            </Container>
          </SpaceBetween>
        </Form>
      </form>
      {preview && (
        <PreviewRulesModal
          direction={direction}
          changes={preview}
          loading={saveRules.isPending}
          onConfirm={save}
          onDismiss={() => setPreview(null)}
        />
      )}
    </>
  );
}
