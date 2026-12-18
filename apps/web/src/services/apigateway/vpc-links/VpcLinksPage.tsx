import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { apigatewayPaths } from '../apigateway-paths';
import { validateVpcLinkDescription, validateVpcLinkName } from './vpc-link-form-model';
import {
  useDeleteVpcLink,
  useHttpVpcLinks,
  useRestVpcLinks,
  useUpdateVpcLink,
} from './vpc-links-queries';
import type { HttpVpcLink, RestVpcLink, VpcLinkKind } from './vpc-links-types';

/** The modal keeps its link, so it outlives the row the refreshed list drops. */
interface LinkRef {
  kind: VpcLinkKind;
  id: string;
  name: string;
  description: string;
}
type OpenModal = { action: 'delete' | 'edit'; link: LinkRef } | null;

const STATUS_TYPES: Record<string, StatusIndicatorProps.Type> = {
  AVAILABLE: 'success',
  PENDING: 'pending',
  DELETING: 'in-progress',
  FAILED: 'error',
  INACTIVE: 'stopped',
};

function LinkStatus({ status }: { status: string | null }) {
  if (!status) return <>{EMPTY_VALUE}</>;
  const label = `${status.charAt(0)}${status.slice(1).toLowerCase()}`;
  return <StatusIndicator type={STATUS_TYPES[status] ?? 'info'}>{label}</StatusIndicator>;
}

function EditVpcLinkModal({ link, onDismiss }: { link: LinkRef; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const update = useUpdateVpcLink(link.kind);
  const [name, setName] = useState(link.name);
  const [description, setDescription] = useState(link.description);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = validateVpcLinkName(name, []);
  const descriptionError = validateVpcLinkDescription(description);

  function save(): void {
    setHasSubmitted(true);
    if (nameError || descriptionError) return;
    update.mutate(
      { id: link.id, name: name.trim(), description },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully updated VPC link ${name.trim()}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to update VPC link ${link.name}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Edit VPC link"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={update.isPending} onClick={save}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Name" errorText={hasSubmitted ? nameError : undefined}>
          <Input value={name} ariaLabel="Name" onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        {link.kind === 'rest' && (
          <FormField
            label={
              <>
                Description - <i>optional</i>
              </>
            }
            errorText={hasSubmitted ? descriptionError : undefined}
          >
            <Textarea
              value={description}
              ariaLabel="Description"
              onChange={({ detail }) => setDescription(detail.value)}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Modal>
  );
}

function LinkActions({
  kind,
  selected,
  onOpen,
}: {
  kind: VpcLinkKind;
  selected: LinkRef | undefined;
  onOpen: (modal: OpenModal) => void;
}) {
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <Button
        ariaLabel={`Delete ${kind === 'rest' ? 'REST' : 'HTTP'} VPC link`}
        disabled={!selected}
        onClick={() => selected && onOpen({ action: 'delete', link: selected })}
      >
        Delete
      </Button>
      <Button
        ariaLabel={`Edit ${kind === 'rest' ? 'REST' : 'HTTP'} VPC link`}
        disabled={!selected}
        onClick={() => selected && onOpen({ action: 'edit', link: selected })}
      >
        Edit
      </Button>
    </SpaceBetween>
  );
}

function restRef(link: RestVpcLink): LinkRef {
  return { kind: 'rest', id: link.id, name: link.name, description: link.description ?? '' };
}

function httpRef(link: HttpVpcLink): LinkRef {
  return { kind: 'http', id: link.id, name: link.name, description: '' };
}

/** Built without a capture: VPC links of REST APIs and of HTTP APIs in two tables. */
export function VpcLinksPage() {
  const navigate = useNavigate();
  const restLinks = useRestVpcLinks();
  const httpLinks = useHttpVpcLinks();
  const deleteRest = useDeleteVpcLink('rest');
  const deleteHttp = useDeleteVpcLink('http');
  const [modal, setModal] = useState<OpenModal>(null);
  const createButton = (
    <Button variant="primary" onClick={() => navigate(apigatewayPaths.createVpcLink)}>
      Create VPC link
    </Button>
  );

  return (
    <ContentLayout
      header={
        <Header variant="h1" actions={createButton}>
          VPC links
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ResourceTable<RestVpcLink>
          title="VPC links for REST APIs"
          variant="container"
          query={restLinks}
          isSelectable
          getKey={(link) => link.id}
          getName={(link) => link.name}
          getSearchTexts={(link) => [link.name, link.id]}
          columnDefinitions={[
            {
              id: 'name',
              header: 'Name',
              cell: (link) => link.name,
              sortingField: 'name',
              isRowHeader: true,
            },
            { id: 'id', header: 'ID', cell: (link) => link.id },
            { id: 'status', header: 'Status', cell: (link) => <LinkStatus status={link.status} /> },
            {
              id: 'target',
              header: 'Target NLB',
              cell: (link) => link.targetArns.join(', ') || EMPTY_VALUE,
            },
            {
              id: 'description',
              header: 'Description',
              cell: (link) => link.description || EMPTY_VALUE,
            },
          ]}
          emptyTitle="No VPC links"
          emptyDescription="REST APIs reach a network load balancer in a VPC through a VPC link."
          renderActions={(selected) => (
            <LinkActions kind="rest" selected={selected && restRef(selected)} onOpen={setModal} />
          )}
        />
        <ResourceTable<HttpVpcLink>
          title="VPC links for HTTP APIs"
          variant="container"
          query={httpLinks}
          isSelectable
          getKey={(link) => link.id}
          getName={(link) => link.name}
          getSearchTexts={(link) => [link.name, link.id]}
          columnDefinitions={[
            {
              id: 'name',
              header: 'Name',
              cell: (link) => link.name,
              sortingField: 'name',
              isRowHeader: true,
            },
            { id: 'id', header: 'ID', cell: (link) => link.id },
            { id: 'status', header: 'Status', cell: (link) => <LinkStatus status={link.status} /> },
            { id: 'subnets', header: 'Subnets', cell: (link) => link.subnetIds.join(', ') },
            {
              id: 'groups',
              header: 'Security groups',
              cell: (link) => link.securityGroupIds.join(', ') || EMPTY_VALUE,
            },
            {
              id: 'created',
              header: 'Created',
              cell: (link) => formatDateTime(link.createdDate),
            },
          ]}
          emptyTitle="No VPC links"
          emptyDescription="HTTP APIs reach private load balancers and services through a VPC link."
          renderActions={(selected) => (
            <LinkActions kind="http" selected={selected && httpRef(selected)} onOpen={setModal} />
          )}
        />
      </SpaceBetween>
      {modal?.action === 'edit' && (
        <EditVpcLinkModal link={modal.link} onDismiss={() => setModal(null)} />
      )}
      {modal?.action === 'delete' && (
        <DeleteResourceModal
          resourceType="VPC link"
          name={modal.link.name}
          deletion={modal.link.kind === 'rest' ? deleteRest : deleteHttp}
          variables={modal.link.id}
          onDismiss={() => setModal(null)}
        >
          Integrations that use the VPC link stop working.
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}
