import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { lambdaPaths } from '../lambda-paths';
import { authTypeLabel, deploymentLabel, formatWeights } from './web-format';
import {
  useDeleteWebEndpoint,
  type WebEndpointSummary,
  type WebFunctionDetail,
} from './web-functions-api';
import { WebFunctionState } from './WebFunctionState';

export function EndpointsTab({ webFunction }: { webFunction: WebFunctionDetail }) {
  const navigate = useNavigate();
  const deleteEndpoint = useDeleteWebEndpoint(webFunction.name);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const selected = webFunction.endpoints.find((item) => item.name === selectedName) ?? null;
  const [deleting, setDeleting] = useState<WebEndpointSummary | null>(null);
  const { endpoints } = webFunction;

  return (
    <>
      <Table
        items={endpoints}
        trackBy="name"
        variant="container"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedName(detail.selectedItems[0]?.name ?? null)}
        ariaLabels={{
          itemSelectionLabel: (_selection, item) => `Select ${item.name}`,
          selectionGroupLabel: 'Endpoint selection',
        }}
        columnDefinitions={[
          { id: 'name', header: 'Name', cell: (item) => item.name, isRowHeader: true },
          {
            id: 'url',
            header: 'URL',
            cell: (item) =>
              item.url ? (
                <Link external href={item.url}>
                  {item.url}
                </Link>
              ) : (
                EMPTY_VALUE
              ),
          },
          { id: 'auth', header: 'Auth type', cell: (item) => authTypeLabel(item.authType) },
          {
            id: 'deployment',
            header: 'Deployment',
            cell: (item) => deploymentLabel(item.autoDeploymentMode),
          },
          {
            id: 'weights',
            header: 'Revision weights',
            cell: (item) => formatWeights(item.revisionWeights) || EMPTY_VALUE,
          },
          { id: 'state', header: 'State', cell: (item) => <WebFunctionState state={item.state} /> },
        ]}
        header={
          <Header
            variant="h2"
            counter={`(${endpoints.length})`}
            description="Each endpoint serves the function on its own HTTPS address."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!selected} onClick={() => setDeleting(selected)}>
                  Delete
                </Button>
                <Button
                  disabled={!selected}
                  onClick={() =>
                    selected &&
                    navigate(lambdaPaths.editWebEndpoint(webFunction.name, selected.name))
                  }
                >
                  Edit
                </Button>
                <Button onClick={() => navigate(lambdaPaths.createWebEndpoint(webFunction.name))}>
                  Create endpoint
                </Button>
              </SpaceBetween>
            }
          >
            Endpoints
          </Header>
        }
        empty={
          <EmptyState
            title="No endpoints"
            description="Create an endpoint to serve the function."
          />
        }
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="endpoint"
          name={deleting.name}
          resourceKey={deleting.name}
          mutation={deleteEndpoint}
          onDismiss={() => {
            setDeleting(null);
            setSelectedName(null);
          }}
        />
      )}
    </>
  );
}
