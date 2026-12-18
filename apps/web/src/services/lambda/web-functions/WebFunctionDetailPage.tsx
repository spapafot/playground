import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { QueryState } from '../components/QueryState';
import { ResourceTagsTable } from '../components/ResourceTagsTable';
import { lambdaPaths, TAB_SEARCH_PARAM, type WebFunctionTabId } from '../lambda-paths';
import { EndpointsTab } from './EndpointsTab';
import { ResourcePolicySection } from './ResourcePolicySection';
import { RevisionsTab } from './RevisionsTab';
import { useDeleteWebFunction, useWebFunction, type WebFunctionDetail } from './web-functions-api';
import { WebFunctionState } from './WebFunctionState';

const TAB_IDS: readonly WebFunctionTabId[] = ['endpoints', 'revisions', 'permissions', 'tags'];

function FunctionOverview({ webFunction }: { webFunction: WebFunctionDetail }) {
  return (
    <Container header={<Header variant="h2">Function overview</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'State', value: <WebFunctionState state={webFunction.state} /> },
          { label: 'State reason', value: webFunction.stateReason ?? EMPTY_VALUE },
          { label: 'ARN', value: <CopyableValue label="ARN" value={webFunction.arn} /> },
          { label: 'Created', value: formatDateTime(webFunction.createdAt) },
          { label: 'Last modified', value: formatDateTime(webFunction.updatedAt) },
        ]}
      />
    </Container>
  );
}

function FunctionTabs({ webFunction }: { webFunction: WebFunctionDetail }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get(TAB_SEARCH_PARAM) as WebFunctionTabId | null;
  const activeTabId = requested && TAB_IDS.includes(requested) ? requested : 'endpoints';
  return (
    <Tabs
      activeTabId={activeTabId}
      onChange={({ detail }) =>
        setSearchParams({ [TAB_SEARCH_PARAM]: detail.activeTabId }, { replace: true })
      }
      tabs={[
        {
          id: 'endpoints',
          label: 'Endpoints',
          content: <EndpointsTab webFunction={webFunction} />,
        },
        {
          id: 'revisions',
          label: 'Revisions',
          content: <RevisionsTab webFunction={webFunction} />,
        },
        {
          id: 'permissions',
          label: 'Permissions',
          content: <ResourcePolicySection webFunction={webFunction} />,
        },
        { id: 'tags', label: 'Tags', content: <ResourceTagsTable resourceArn={webFunction.arn} /> },
      ]}
    />
  );
}

export function WebFunctionDetailPage() {
  const { webFunction: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useWebFunction(name);
  const deleteFunction = useDeleteWebFunction();
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <>
      <QueryState
        query={query}
        resourceLabel="Web Function"
        notFound={{
          name: name,
          backHref: lambdaPaths.webFunctions,
          backText: 'Go to Web Functions',
        }}
      >
        {(webFunction) => (
          <SpaceBetween size="l">
            <Header
              variant="h1"
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                  <Button onClick={() => navigate(lambdaPaths.createWebRevision(name))}>
                    Create revision
                  </Button>
                </SpaceBetween>
              }
            >
              {webFunction.name}
            </Header>
            <FunctionOverview webFunction={webFunction} />
            <FunctionTabs webFunction={webFunction} />
          </SpaceBetween>
        )}
      </QueryState>
      {/* Outside QueryState: the refetch after the delete fails, which would close the dialog
          before its success message */}
      {isDeleting && (
        <DeleteResourceModal
          resourceType="Web Function"
          name={name}
          resourceKey={name}
          mutation={deleteFunction}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(lambdaPaths.webFunctions)}
        >
          Permanently delete the Web Function <b>{name}</b> with its endpoints and revisions? You
          can&apos;t undo this action.
        </DeleteResourceModal>
      )}
    </>
  );
}
