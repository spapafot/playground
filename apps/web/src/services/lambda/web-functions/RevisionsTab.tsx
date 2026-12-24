import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { lambdaPaths } from '../lambda-paths';
import {
  useDeleteWebRevision,
  type WebFunctionDetail,
  type WebRevisionSummary,
} from './web-functions-api';
import { WebFunctionState } from './WebFunctionState';

export function RevisionsTab({ webFunction }: { webFunction: WebFunctionDetail }) {
  const navigate = useNavigate();
  const deleteRevision = useDeleteWebRevision(webFunction.name);
  const [selectedRevisionId, setSelectedRevisionId] = useState<string | null>(null);
  const selected =
    webFunction.revisions.find((item) => item.revisionId === selectedRevisionId) ?? null;
  const [deleting, setDeleting] = useState<WebRevisionSummary | null>(null);
  const { revisions } = webFunction;

  return (
    <>
      <Table
        items={revisions}
        trackBy="revisionId"
        variant="container"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) =>
          setSelectedRevisionId(detail.selectedItems[0]?.revisionId ?? null)
        }
        ariaLabels={{
          itemSelectionLabel: (_selection, item) => `Select ${item.revisionId}`,
          selectionGroupLabel: 'Revision selection',
        }}
        columnDefinitions={[
          {
            id: 'revisionId',
            header: 'Revision ID',
            cell: (item) => (
              <RouterLink href={lambdaPaths.webRevision(webFunction.name, item.revisionId)}>
                {item.revisionId}
              </RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'description',
            header: 'Description',
            cell: (item) => item.description || EMPTY_VALUE,
          },
          { id: 'state', header: 'State', cell: (item) => <WebFunctionState state={item.state} /> },
          { id: 'reason', header: 'State reason', cell: (item) => item.stateReason ?? EMPTY_VALUE },
          { id: 'createdAt', header: 'Created', cell: (item) => formatDateTime(item.createdAt) },
        ]}
        header={
          <Header
            variant="h2"
            counter={`(${revisions.length})`}
            description="Every revision keeps its own code and settings. A revision that an endpoint serves cannot be deleted."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!selected} onClick={() => setDeleting(selected)}>
                  Delete
                </Button>
                <Button onClick={() => navigate(lambdaPaths.createWebRevision(webFunction.name))}>
                  Create revision
                </Button>
              </SpaceBetween>
            }
          >
            Revisions
          </Header>
        }
        empty={<EmptyState title="No revisions" description="Create a revision to add code." />}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="revision"
          name={deleting.revisionId}
          resourceKey={deleting.revisionId}
          mutation={deleteRevision}
          onDismiss={() => {
            setDeleting(null);
            setSelectedRevisionId(null);
          }}
        />
      )}
    </>
  );
}
