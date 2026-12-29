import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatDurationWithUnit } from '../../../utils/duration';
import { agentCorePaths } from '../agentcore-paths';
import { CollapsibleSection } from '../components/CollapsibleSection';
import { networkItems } from '../components/network-values';
import { RoleLink } from '../components/RoleLink';
import { formatList } from '../components/value-lists';
import { identityMemoryPaths } from '../identity-memory/identity-memory-paths';
import { RuntimeStatus } from '../runtime/components/RuntimeStatus';
import { isTransitional } from '../runtime/runtime-format';
import { DeleteHarnessModal } from './DeleteHarnessModal';
import { MEMORY_LABELS } from './harness-form';
import {
  formatInference,
  formatToolResource,
  formatToolType,
  formatTruncation,
  PROVIDER_LABELS,
  resourceId,
} from './harness-format';
import { harnessPaths } from './harness-paths';
import { useHarness } from './harness-queries';
import type {
  Harness,
  HarnessHook,
  HarnessMemory,
  HarnessSkill,
  HarnessTool,
} from './harness-types';
import { HarnessNotFound } from './HarnessNotFound';
import { FAILURE_MODE_LABELS, HOOK_EVENT_LABELS, HOOK_TARGET_LABELS } from './hook-values';
import { SKILL_TYPE_LABELS, skillUrl } from './skill-values';
import './harness-chat.css';
import './harness-form.css';

function HarnessDetails({ harness }: { harness: Harness }) {
  return (
    <CollapsibleSection header="Harness details">
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: harness.name },
          { label: 'Type', value: 'Harness' },
          { label: 'Status', value: <RuntimeStatus status={harness.status} /> },
          { label: 'Harness ID', value: harness.id },
          {
            label: 'Harness ARN',
            value: harness.arn ? (
              <CopyableValue label="Harness ARN" value={harness.arn} />
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Created date', value: formatDateTime(harness.createdAt) },
          { label: 'Last updated date', value: formatDateTime(harness.updatedAt) },
          ...(harness.failureReason
            ? [{ label: 'Failure reason', value: harness.failureReason }]
            : []),
        ]}
      />
    </CollapsibleSection>
  );
}

function VersionDetails({ harness }: { harness: Harness }) {
  return (
    <CollapsibleSection header="Version details">
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Version', value: harness.version ?? EMPTY_VALUE },
          { label: 'IAM role', value: <RoleLink roleArn={harness.roleArn} /> },
        ]}
      />
    </CollapsibleSection>
  );
}

function ModelAndPrompt({ harness: { model, systemPrompt, inference } }: { harness: Harness }) {
  return (
    <CollapsibleSection header="Model and system prompt">
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Provider', value: model ? PROVIDER_LABELS[model.provider] : EMPTY_VALUE },
          { label: 'Model', value: model?.modelId ?? EMPTY_VALUE },
          {
            label: 'System prompt',
            value: <div className="agentcore-chat-text">{systemPrompt || EMPTY_VALUE}</div>,
          },
          { label: 'Inference configs', value: formatInference(inference) },
        ]}
      />
    </CollapsibleSection>
  );
}

function MemorySection({ memory }: { memory: HarnessMemory | null }) {
  const type = memory?.type ?? 'DISABLED';
  const memoryId = memory?.arn ? resourceId(memory.arn) : null;
  return (
    <CollapsibleSection header="Memory" count={type === 'DISABLED' ? 0 : 1}>
      {type === 'DISABLED' ? (
        <Box color="text-body-secondary">No memory is configured.</Box>
      ) : (
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Memory type', value: MEMORY_LABELS[type] },
            {
              label: 'Memory ID',
              value: memoryId ? (
                <RouterLink href={identityMemoryPaths.memoryDetails(memoryId)}>
                  {memoryId}
                </RouterLink>
              ) : (
                EMPTY_VALUE
              ),
            },
          ]}
        />
      )}
    </CollapsibleSection>
  );
}

function ToolsTable({ tools }: { tools: HarnessTool[] }) {
  return (
    <CollapsibleSection header="Tools" count={tools.length}>
      <Table
        items={tools}
        variant="embedded"
        ariaLabels={{ tableLabel: 'Tools' }}
        empty="No tools configured"
        columnDefinitions={[
          {
            id: 'name',
            header: 'Tool name',
            cell: (tool) => tool.name ?? EMPTY_VALUE,
            isRowHeader: true,
          },
          { id: 'type', header: 'Type', cell: (tool) => formatToolType(tool.type) },
          { id: 'endpoint', header: 'Tool endpoint', cell: formatToolResource },
        ]}
      />
    </CollapsibleSection>
  );
}

function SkillsTable({ skills }: { skills: HarnessSkill[] }) {
  return (
    <CollapsibleSection
      header="Skills"
      count={skills.length}
      description={
        skills.some(({ type }) => type !== 'S3')
          ? 'The emulator reads only the skills in Amazon S3.'
          : undefined
      }
    >
      <Table
        items={skills}
        variant="embedded"
        wrapLines
        ariaLabels={{ tableLabel: 'Skills' }}
        empty="No skills configured"
        columnDefinitions={[
          { id: 'location', header: 'URL/path', cell: skillUrl, isRowHeader: true },
          { id: 'source', header: 'Source type', cell: ({ type }) => SKILL_TYPE_LABELS[type] },
          {
            id: 'subdirectory',
            header: 'Subdirectory',
            cell: (skill) => (skill.type === 'GIT' && skill.path) || EMPTY_VALUE,
          },
          {
            id: 'credentials',
            header: 'Credential provider ARN',
            cell: (skill) => (skill.type === 'GIT' && skill.credentialArn) || EMPTY_VALUE,
          },
          {
            id: 'username',
            header: 'User name',
            cell: (skill) => (skill.type === 'GIT' && skill.username) || EMPTY_VALUE,
          },
        ]}
      />
    </CollapsibleSection>
  );
}

/** What the emulator does not do with these hooks. */
function hooksDescription(hooks: HarnessHook[]): string | undefined {
  const sentences = [
    ...(hooks.some(({ event }) => event === 'AFTER_TOOL_CALL')
      ? ['The emulator never runs a hook after a tool call.']
      : []),
    ...(hooks.some(({ target }) => target.type !== 'LAMBDA')
      ? ['The emulator sends nothing to SNS topics and EventBridge event buses.']
      : []),
  ];
  return sentences.join(' ') || undefined;
}

function HooksTable({ hooks }: { hooks: HarnessHook[] }) {
  return (
    <CollapsibleSection
      header="Lifecycle hooks"
      count={hooks.length}
      description={hooksDescription(hooks)}
    >
      <Table
        items={hooks}
        variant="embedded"
        wrapLines
        ariaLabels={{ tableLabel: 'Lifecycle hooks' }}
        empty="No lifecycle hooks configured"
        columnDefinitions={[
          { id: 'event', header: 'Event type', cell: ({ event }) => HOOK_EVENT_LABELS[event] },
          {
            id: 'target-type',
            header: 'Target',
            cell: ({ target }) => HOOK_TARGET_LABELS[target.type],
            minWidth: 110,
          },
          { id: 'name', header: 'Hook name', cell: ({ name }) => name, isRowHeader: true },
          { id: 'target', header: 'Target ARN', cell: ({ target }) => target.arn },
          {
            id: 'timeout',
            header: 'Timeout (seconds)',
            cell: ({ target }) =>
              (target.type === 'LAMBDA' && target.timeoutSeconds) || EMPTY_VALUE,
          },
          {
            id: 'failure-mode',
            header: 'Failure mode decision',
            cell: ({ target }) =>
              target.type === 'LAMBDA' && target.failureMode
                ? FAILURE_MODE_LABELS[target.failureMode]
                : EMPTY_VALUE,
          },
        ]}
      />
    </CollapsibleSection>
  );
}

function AdvancedConfigurations({ harness }: { harness: Harness }) {
  const { allowedTools, maxIterations, maxTokens, timeoutSeconds, truncationStrategy } = harness;
  const parts: { title: string; items: KeyValuePairsProps.Item[] }[] = [
    {
      title: 'Allowed tools',
      items: [
        {
          label: 'Allowed tools',
          value: allowedTools.includes('*') ? 'All tools (*)' : formatList(allowedTools),
        },
      ],
    },
    { title: 'Network', items: networkItems(harness) },
    {
      title: 'Truncation',
      items: [{ label: 'Strategy', value: formatTruncation(truncationStrategy) }],
    },
    {
      title: 'Invocation limits',
      items: [
        { label: 'Max iterations', value: maxIterations ?? EMPTY_VALUE },
        { label: 'Max tokens', value: maxTokens ?? EMPTY_VALUE },
        {
          label: 'Timeout duration',
          value: timeoutSeconds
            ? formatDurationWithUnit(timeoutSeconds).toLowerCase()
            : EMPTY_VALUE,
        },
      ],
    },
  ];
  return (
    <CollapsibleSection header="Advanced configurations">
      <SpaceBetween size="l">
        {parts.map(({ title, items }) => (
          <SpaceBetween key={title} size="s">
            <Header variant="h3">{title}</Header>
            <KeyValuePairs columns={3} items={items} />
          </SpaceBetween>
        ))}
      </SpaceBetween>
    </CollapsibleSection>
  );
}

/** What the console says under the name. */
function Summary({ harness }: { harness: Harness }) {
  return (
    <span className="harness-summary">
      <span>
        Type: <b>Harness</b>
      </span>
      <span className="harness-summary__status">
        Status: <RuntimeStatus status={harness.status} />
      </span>
      <span>
        Last Updated: <b>{formatDateTime(harness.updatedAt)}</b>
      </span>
    </span>
  );
}

/** The console's tab "Configuration" of a harness. */
export function HarnessDetailsPage() {
  const { harnessId = '' } = useParams();
  const navigate = useNavigate();
  const { data: harness, error, refetch } = useHarness(harnessId);
  const [isDeleting, setIsDeleting] = useState(false);
  const isChanging = isTransitional(harness?.status ?? null);

  if (isNotFound(error)) return <HarnessNotFound id={harnessId} />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={harness && <Summary harness={harness} />}
          actions={
            harness && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={isChanging}
                  onClick={() => navigate(harnessPaths.editHarness(harness.id))}
                >
                  Update
                </Button>
                <Button
                  variant="primary"
                  disabled={isChanging}
                  onClick={() => navigate(harnessPaths.testHarness(harness.id))}
                >
                  Test agent
                </Button>
                <ButtonDropdown
                  variant="icon"
                  ariaLabel="More actions"
                  items={[{ id: 'delete', text: 'Delete', disabled: isChanging }]}
                  onItemClick={() => setIsDeleting(true)}
                />
              </SpaceBetween>
            )
          }
        >
          {harness?.name ?? harnessId}
        </Header>
      }
    >
      {harness ? (
        <SpaceBetween size="l">
          <HarnessDetails harness={harness} />
          <VersionDetails harness={harness} />
          <ModelAndPrompt harness={harness} />
          <MemorySection memory={harness.memory} />
          <ToolsTable tools={harness.tools} />
          <SkillsTable skills={harness.skills} />
          <HooksTable hooks={harness.hooks} />
          <AdvancedConfigurations harness={harness} />
        </SpaceBetween>
      ) : error ? (
        <ResourceErrorAlert error={error} resourceLabel="harness" onRetry={() => void refetch()} />
      ) : (
        <LoadingState text="Loading harness" />
      )}
      {isDeleting && harness && (
        <DeleteHarnessModal
          harness={harness}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(agentCorePaths.agents)}
        />
      )}
    </ContentLayout>
  );
}
