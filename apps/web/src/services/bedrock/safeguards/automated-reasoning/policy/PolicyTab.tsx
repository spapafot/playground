import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { buildTypeLabel } from '../../safeguards-format';
import { useBuildResults, usePolicyDefinition } from '../../safeguards-queries';
import type { BuildWorkflow, Policy } from '../../safeguards-types';
import { useAnnotations } from '../annotations/annotations-queries';
import { policyBuildsOf } from '../policy-builds';
import { SaveVersionButton } from '../SaveVersionButton';
import { DefinitionItems } from './DefinitionItems';
import { SourceContent } from './SourceContent';

type PolicyView = 'source' | 'definitions';

interface PolicyTabProps {
  policy: Policy;
  /** The newest one first; empty while they are read. */
  builds: readonly BuildWorkflow[];
}

/** The "Policy" tab of a policy (docs/screens/bedrock-safeguards.md). */
export function PolicyTab({ policy, builds }: PolicyTabProps) {
  const [view, setView] = useState<PolicyView>('definitions');
  const definition = usePolicyDefinition(policy.id);
  const { latest } = policyBuildsOf(builds);
  const results = useBuildResults(policy.id, latest?.id ?? '', latest !== undefined);
  const annotations = useAnnotations(policy.id, latest?.id);
  const annotationList = annotations.data?.annotations;

  function renderDefinitions() {
    if (definition.error) {
      return (
        <ResourceErrorAlert
          error={definition.error}
          resourceLabel="definition"
          onRetry={() => void definition.refetch()}
        />
      );
    }
    if (definition.isPending) return <LoadingState text="Loading definition" />;
    return (
      <DefinitionItems
        policyId={policy.id}
        definition={definition.data}
        qualityReport={results.data?.qualityReport}
        annotations={annotationList ?? []}
      />
    );
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" actions={<SaveVersionButton policy={policy} />}>
            Policy Overview
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Last build type', value: buildTypeLabel(builds[0]?.type ?? '') },
            { label: 'Last updated', value: formatDateTime(policy.updatedAt) },
            {
              label: 'Unapplied annotations',
              value: latest ? (annotationList?.length ?? EMPTY_VALUE) : 0,
            },
          ]}
        />
      </Container>
      <SegmentedControl
        label="Content of the policy"
        selectedId={view}
        options={[
          { id: 'source', text: 'Source content', iconName: 'file' },
          { id: 'definitions', text: 'Definitions', iconName: 'list-view' },
        ]}
        onChange={({ detail }) => setView(detail.selectedId as PolicyView)}
      />
      {view === 'definitions' ? (
        renderDefinitions()
      ) : (
        <SourceContent
          policyId={policy.id}
          build={builds.find(({ status, documentName }) => status === 'COMPLETED' && documentName)}
        />
      )}
    </SpaceBetween>
  );
}
