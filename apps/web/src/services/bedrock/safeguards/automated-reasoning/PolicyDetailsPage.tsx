import Badge from '@cloudscape-design/components/badge';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tabs from '@cloudscape-design/components/tabs';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { downloadTextFile } from '../../../../utils/download-text-file';
import { isMissingResource } from '../../bedrock-errors';
import { buildStatus } from '../safeguards-format';
import { safeguardsPaths } from '../safeguards-paths';
import {
  policyKeys,
  useBuildWorkflows,
  usePolicy,
  usePolicyDefinition,
} from '../safeguards-queries';
import type { BuildWorkflow, Policy, PolicyDefinition } from '../safeguards-types';
import { AddAnnotationModal } from './annotations/AddAnnotationModal';
import { useAnnotations } from './annotations/annotations-queries';
import { AnnotationsTab } from './annotations/AnnotationsTab';
import { DeletePolicyModal } from './DeletePolicyModal';
import { EditDefinitionModal } from './EditDefinitionModal';
import { policyBuildsOf, useUnbuiltDefinition } from './policy-builds';
import { definitionText } from './policy-form';
import { PolicyTab } from './policy/PolicyTab';
import { PolicyDetailsTab } from './PolicyDetailsTab';
import { PolicyVersionsTable } from './PolicyVersionsTable';
import { StartBuildModal } from './StartBuildModal';
import { PolicyTestsTab } from './tests/PolicyTestsTab';
import { UnbuiltDefinitionAlert } from './UnbuiltDefinitionAlert';

const TAB_PARAM = 'tab';
/** The first one opens without a parameter in the address. */
const TAB_IDS = ['policy', 'tests', 'annotations', 'versions', 'details'];
const NO_BUILDS: BuildWorkflow[] = [];

type OpenDialog = 'definition' | 'delete' | 'source' | 'annotation';

interface PolicyHeaderProps {
  title: string;
  /** Undefined while the policy is read. */
  policy: Policy | undefined;
  /** The working draft, undefined while it is read. */
  definition: PolicyDefinition | undefined;
  annotationCount: number;
  /** The build that the policy page shows the findings of. */
  latest: BuildWorkflow | undefined;
  /** The newest build of all. */
  newest: BuildWorkflow | undefined;
  onOpen: (dialog: OpenDialog) => void;
}

/** "Edit definition" and the items of "Refine policy" are Playground's own. */
function PolicyHeader({
  title,
  policy,
  definition,
  annotationCount,
  latest,
  newest,
  onOpen,
}: PolicyHeaderProps) {
  const newestStatus =
    newest && newest.status !== 'COMPLETED' ? buildStatus(newest.status) : undefined;
  return (
    <SpaceBetween size="xxs">
      <Header
        variant="h1"
        actions={
          policy && (
            <SpaceBetween direction="horizontal" size="xs">
              <ButtonDropdown
                items={[
                  {
                    id: 'export',
                    text: 'Export',
                    secondaryText: 'Export policy definitions as JSON',
                    disabled: !definition,
                  },
                  {
                    id: 'definition',
                    text: 'Edit definition',
                    secondaryText: 'Change the policy definitions as JSON',
                  },
                ]}
                onItemClick={({ detail }) => {
                  if (detail.id !== 'export') onOpen('definition');
                  else if (definition) {
                    downloadTextFile(
                      `${policy.name}.json`,
                      definitionText(definition),
                      'application/json',
                    );
                  }
                }}
              >
                Actions
              </ButtonDropdown>
              <ButtonDropdown
                items={[
                  { id: 'source', text: 'Add source content' },
                  {
                    id: 'annotation',
                    text: 'Add annotation',
                    disabled: !latest,
                    disabledReason: 'Annotations belong to a completed build.',
                  },
                ]}
                onItemClick={({ detail }) => onOpen(detail.id as OpenDialog)}
              >
                {annotationCount > 0 ? `Refine policy (${annotationCount})` : 'Refine policy'}
              </ButtonDropdown>
            </SpaceBetween>
          )
        }
      >
        {title}
      </Header>
      {(latest || newestStatus) && (
        <SpaceBetween direction="horizontal" size="xs">
          {latest && <Badge>Active Build</Badge>}
          {newestStatus && (
            <StatusIndicator type={newestStatus.type}>
              {`Last build: ${newestStatus.label}`}
            </StatusIndicator>
          )}
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

/** One Automated Reasoning policy (docs/screens/bedrock-safeguards.md). */
export function PolicyDetailsPage() {
  const { policyId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: policy, error, isPending, refetch } = usePolicy(policyId);
  const { data: definition } = usePolicyDefinition(policyId);
  const builds = useBuildWorkflows(policyId);
  const [dialog, setDialog] = useState<OpenDialog>();
  const { running, latest } = policyBuildsOf(builds.data ?? NO_BUILDS);
  const endedCount = builds.data && builds.data.length - running.length;
  const unbuilt = useUnbuiltDefinition(policyId, builds.data);
  const annotations = useAnnotations(policyId, latest?.id);
  const lastEndedCount = useRef(endedCount);
  const closeDialog = () => setDialog(undefined);

  // A finished build can change the definition and its hash, also while another one still runs
  useEffect(() => {
    const last = lastEndedCount.current;
    lastEndedCount.current = endedCount;
    if (last === undefined || endedCount === undefined || endedCount <= last) return;
    void queryClient.invalidateQueries({ queryKey: policyKeys.policy(policyId) });
  }, [endedCount, policyId, queryClient]);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Policy not found"
        message={`No Automated Reasoning policy has the ID ${policyId}.`}
        backHref={safeguardsPaths.policies}
        backText="View policies"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="policy" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !policy) return <LoadingState text="Loading policy" />;
    const requestedTab = searchParams.get(TAB_PARAM) ?? '';
    return (
      <SpaceBetween size="l">
        {unbuilt && (
          <UnbuiltDefinitionAlert
            policyId={policy.id}
            unbuilt={unbuilt}
            isBuildRunning={running.length > 0}
          />
        )}
        <Tabs
          ariaLabel="Policy"
          activeTabId={TAB_IDS.includes(requestedTab) ? requestedTab : TAB_IDS[0]}
          onChange={({ detail }) =>
            setSearchParams(
              detail.activeTabId === TAB_IDS[0] ? {} : { [TAB_PARAM]: detail.activeTabId },
            )
          }
          tabs={[
            {
              id: 'policy',
              label: 'Policy',
              content: <PolicyTab policy={policy} builds={builds.data ?? NO_BUILDS} />,
            },
            {
              id: 'tests',
              label: 'Tests',
              content: <PolicyTestsTab policyId={policy.id} buildList={builds} />,
            },
            {
              id: 'annotations',
              label: 'Annotations',
              content: (
                <AnnotationsTab
                  policyId={policy.id}
                  build={latest}
                  rules={definition?.rules ?? []}
                />
              ),
            },
            {
              id: 'versions',
              label: 'Saved Versions',
              content: <PolicyVersionsTable policy={policy} />,
            },
            {
              id: 'details',
              label: 'Details',
              content: (
                <PolicyDetailsTab
                  policy={policy}
                  builds={builds}
                  onDelete={() => setDialog('delete')}
                />
              ),
            },
          ]}
        />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <PolicyHeader
          title={policy?.name ?? policyId}
          policy={policy}
          definition={definition}
          annotationCount={annotations.data?.annotations.length ?? 0}
          latest={latest}
          newest={builds.data?.[0]}
          onOpen={setDialog}
        />
      }
    >
      {renderContent()}
      {dialog === 'definition' && policy && (
        <EditDefinitionModal policy={policy} onDismiss={closeDialog} />
      )}
      {dialog === 'source' && <StartBuildModal policyId={policyId} onDismiss={closeDialog} />}
      {dialog === 'annotation' && latest && (
        <AddAnnotationModal
          policyId={policyId}
          workflowId={latest.id}
          rules={definition?.rules ?? []}
          onDismiss={closeDialog}
        />
      )}
      {dialog === 'delete' && policy && (
        <DeletePolicyModal
          policy={policy}
          onDismiss={closeDialog}
          onDeleted={() => navigate(safeguardsPaths.policies)}
        />
      )}
    </ContentLayout>
  );
}
