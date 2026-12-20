import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EMPTY_VALUE } from '../../../config';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { IamTagsTab } from '../components/IamTagsTab';
import { useTabParam } from '../components/use-tab-param';
import { formatIamDate } from '../iam-format';
import { iamPaths } from '../iam-paths';
import type { Analyzer } from './access-analyzer-api';
import {
  formatAnalysisType,
  formatZoneOfTrust,
  isExternalAccessAnalyzer,
} from './access-analyzer-format';
import { useAnalyzer, useDeleteAnalyzer, useSetAnalyzerTags } from './access-analyzer-queries';
import { AnalyzerStatus } from './AnalyzerSettingsPage';
import { ArchiveRulesTable } from './ArchiveRulesTable';

const EXTERNAL_TAB_IDS = ['archive-rules', 'tags'];
const OTHER_TAB_IDS = ['tags'];

function AnalyzerPage({ analyzer }: { analyzer: Analyzer }) {
  const navigate = useNavigate();
  const deletion = useDeleteAnalyzer();
  const saveTags = useSetAnalyzerTags(analyzer.name);
  const isExternal = isExternalAccessAnalyzer(analyzer.type);
  const [activeTabId, setActiveTabId] = useTabParam(isExternal ? EXTERNAL_TAB_IDS : OTHER_TAB_IDS);
  const [isDeleting, setIsDeleting] = useState(false);
  const tagsTab = {
    id: 'tags',
    label: 'Tags',
    content: <IamTagsTab tags={analyzer.tags} saveTags={saveTags} />,
  };

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setIsDeleting(true)}>Delete</Button>
              {isExternal && (
                <Button onClick={() => navigate(iamPaths.analyzerFindings(analyzer.name))}>
                  View findings
                </Button>
              )}
            </SpaceBetween>
          }
        >
          {analyzer.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Analyzer details</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'Analysis', value: formatAnalysisType(analyzer.type) },
              { label: 'Zone of trust', value: formatZoneOfTrust(analyzer.type) },
              { label: 'Status', value: <AnalyzerStatus status={analyzer.status} /> },
              { label: 'ARN', value: <CopyableValue label="ARN" value={analyzer.arn} /> },
              { label: 'Created', value: formatIamDate(analyzer.createdAt) },
              {
                label: 'Last resource analyzed',
                value: analyzer.lastResourceAnalyzed ?? EMPTY_VALUE,
              },
              {
                label: 'Last analyzed',
                value: formatIamDate(analyzer.lastResourceAnalyzedAt),
              },
            ]}
          />
        </Container>
        <Tabs
          activeTabId={activeTabId}
          onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
          tabs={
            isExternal
              ? [
                  {
                    id: 'archive-rules',
                    label: 'Archive rules',
                    content: <ArchiveRulesTable analyzerName={analyzer.name} />,
                  },
                  tagsTab,
                ]
              : [tagsTab]
          }
        />
      </SpaceBetween>
      {isDeleting && (
        <DeleteResourceModal
          resourceType="analyzer"
          name={analyzer.name}
          deletion={deletion}
          variables={analyzer.name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(iamPaths.analyzers)}
        >
          Its findings and archive rules are deleted with it.
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}

/** Built without a capture. */
export function AnalyzerDetailPage() {
  const { name = '' } = useParams();
  const { data: analyzer, error, isPending, refetch } = useAnalyzer(name);
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Analyzer not found"
        message={`The analyzer ${name} does not exist.`}
        backHref={iamPaths.analyzers}
        backText="Go to Analyzer settings"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="analyzer" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading analyzer" />;
  return <AnalyzerPage analyzer={analyzer} />;
}
