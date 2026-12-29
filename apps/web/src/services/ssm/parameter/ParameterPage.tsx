import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ParameterNotFound } from '../components/ParameterNotFound';
import { PublicParameterAlert } from '../components/PublicParameterAlert';
import { DeleteParametersModal } from '../list/DeleteParametersModal';
import {
  isPublicParameter,
  PARAMETER_TAB_TITLES,
  type ParameterTabId,
  readParameterTab,
  ssmPaths,
} from '../ssm-paths';
import { useParameter } from '../ssm-queries';
import type { ParameterDetail } from '../ssm-types';
import { HistoryTab } from './HistoryTab';
import { OverviewTab } from './OverviewTab';
import { TagsTab } from './TagsTab';

function ParameterTabs({ name, parameter }: { name: string; parameter: ParameterDetail }) {
  const { tab } = useParams();
  const navigate = useNavigate();
  return (
    <Tabs
      ariaLabel="Parameter"
      activeTabId={readParameterTab(tab)}
      onChange={({ detail }) =>
        navigate(ssmPaths.parameter(name, detail.activeTabId as ParameterTabId), { replace: true })
      }
      tabs={[
        {
          id: 'overview',
          label: PARAMETER_TAB_TITLES.overview,
          content: <OverviewTab parameter={parameter} />,
        },
        {
          id: 'history',
          label: PARAMETER_TAB_TITLES.history,
          content: <HistoryTab parameterName={name} />,
        },
        { id: 'tags', label: PARAMETER_TAB_TITLES.tags, content: <TagsTab parameterName={name} /> },
      ]}
    />
  );
}

export function ParameterPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const { data: parameter, error, refetch } = useParameter(name);
  const [isDeleting, setIsDeleting] = useState(false);
  const isPublic = isPublicParameter(name);

  if (isNotFound(error)) return <ParameterNotFound name={name} />;

  function renderContent() {
    if (error && !parameter) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="parameter"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!parameter) return <LoadingState text="Loading parameter" />;
    if (!isPublic) return <ParameterTabs name={name} parameter={parameter} />;
    return (
      <SpaceBetween size="l">
        <PublicParameterAlert />
        <OverviewTab parameter={parameter} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            !isPublic && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!parameter}
                  onClick={() => navigate(ssmPaths.editParameter(name))}
                >
                  Edit
                </Button>
                <Button disabled={!parameter} onClick={() => setIsDeleting(true)}>
                  Delete
                </Button>
              </SpaceBetween>
            )
          }
        >
          {name}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && (
        <DeleteParametersModal
          names={[name]}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(ssmPaths.parameters)}
        />
      )}
    </ContentLayout>
  );
}
