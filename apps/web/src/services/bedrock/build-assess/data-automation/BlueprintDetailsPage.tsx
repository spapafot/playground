import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { EmptyState } from '../../../../components/EmptyState';
import { JsonBlock } from '../../../../components/JsonBlock';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { formatStage } from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import {
  useBlueprint,
  useBlueprintVersions,
  useCreateBlueprintVersion,
  useDeleteBlueprintVersion,
} from '../build-assess-queries';
import type { Blueprint, BlueprintVersion } from '../build-assess-types';
import { DeleteConfirmationModal } from '../components/DeleteConfirmationModal';
import { formatSchema } from './blueprint-form';
import { DeleteBlueprintsModal } from './DeleteBlueprintsModal';
import { isMissingResource } from '../../bedrock-errors';

function VersionSchemaModal({
  blueprintName,
  version,
  onDismiss,
}: {
  blueprintName: string;
  version: BlueprintVersion;
  onDismiss: () => void;
}) {
  return (
    <Modal
      visible
      size="large"
      onDismiss={onDismiss}
      header={`Version ${version.version} schema`}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <JsonBlock
        text={formatSchema(version.schema)}
        label={`${blueprintName} version ${version.version} schema`}
        showCopyButton
      />
    </Modal>
  );
}

function VersionsTable({ blueprint }: { blueprint: Blueprint }) {
  const { data: versions, error, isPending, refetch } = useBlueprintVersions(blueprint.arn);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteVersion = useDeleteBlueprintVersion();
  const [selectedVersion, setSelectedVersion] = useState<string | null>(null);
  // Looked up in the current list, which a refresh may have changed
  const selected = versions?.find(({ version }) => version === selectedVersion) ?? null;
  const [viewed, setViewed] = useState<BlueprintVersion | null>(null);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingVersion, setDeletingVersion] = useState<BlueprintVersion | null>(null);

  function confirmDelete(): void {
    if (!deletingVersion) return;
    const version = deletingVersion.version;
    deleteVersion.mutate(
      { arn: blueprint.arn, version },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Version ${version} of blueprint ${blueprint.name} deleted.`,
          });
          setSelectedVersion(null);
        },
        onError: (mutationError) =>
          reportError(mutationError, `Failed to delete version ${version}`),
        onSettled: () => setDeletingVersion(null),
      },
    );
  }

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="versions" onRetry={() => void refetch()} />
    );
  }

  return (
    <>
      <Table
        variant="container"
        items={versions ?? []}
        trackBy="version"
        loading={isPending}
        loadingText="Loading versions"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) =>
          setSelectedVersion(detail.selectedItems[0]?.version ?? null)
        }
        ariaLabels={{
          selectionGroupLabel: 'Version selection',
          itemSelectionLabel: (_selection, version) => `Select version ${version.version}`,
          tableLabel: 'Versions',
        }}
        header={
          <Header
            counter={`(${versions?.length ?? 0})`}
            actions={
              <Button
                disabled={!selected}
                ariaLabel="Delete version"
                onClick={() => setDeletingVersion(selected)}
              >
                Delete
              </Button>
            }
          >
            Versions
          </Header>
        }
        empty={
          <EmptyState
            title="No versions"
            description="Create a version to keep a copy of the current schema."
          />
        }
        columnDefinitions={[
          {
            id: 'version',
            header: 'Version',
            cell: (version) => (
              <Button variant="inline-link" onClick={() => setViewed(version)}>
                {`Version ${version.version}`}
              </Button>
            ),
            isRowHeader: true,
          },
          { id: 'className', header: 'Class', cell: (version) => version.className ?? EMPTY_VALUE },
          {
            id: 'description',
            header: 'Description',
            cell: (version) => version.description ?? EMPTY_VALUE,
          },
          {
            id: 'lastModifiedAt',
            header: 'Last modified',
            cell: (version) => formatDateTime(version.lastModifiedAt),
          },
        ]}
      />
      {viewed && (
        <VersionSchemaModal
          blueprintName={blueprint.name}
          version={viewed}
          onDismiss={() => setViewed(null)}
        />
      )}
      {deletingVersion && (
        <DeleteConfirmationModal
          title={`Delete version ${deletingVersion.version}?`}
          isDeleting={deleteVersion.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setDeletingVersion(null)}
        >
          Delete version <b>{deletingVersion.version}</b> of the blueprint <b>{blueprint.name}</b>?
          You can&apos;t undo this action.
        </DeleteConfirmationModal>
      )}
    </>
  );
}

function BlueprintContent({ blueprint }: { blueprint: Blueprint }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Blueprint details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Blueprint name', value: blueprint.name },
            { label: 'Blueprint ID', value: blueprint.id },
            {
              label: 'Blueprint ARN',
              value: <CopyableValue label="Blueprint ARN" value={blueprint.arn} />,
            },
            { label: 'Modality', value: blueprint.type ?? EMPTY_VALUE },
            { label: 'Class', value: blueprint.className ?? EMPTY_VALUE },
            { label: 'Description', value: blueprint.description ?? EMPTY_VALUE },
            { label: 'Stage', value: formatStage(blueprint.stage) },
            { label: 'Latest version', value: blueprint.latestVersion ?? EMPTY_VALUE },
            { label: 'Created On', value: formatDateTime(blueprint.createdAt) },
            { label: 'Last modified', value: formatDateTime(blueprint.lastModifiedAt) },
          ]}
        />
      </Container>
      <Container header={<Header variant="h2">Schema</Header>}>
        <JsonBlock
          text={formatSchema(blueprint.schema)}
          label={`${blueprint.name} schema`}
          showCopyButton
        />
      </Container>
      <VersionsTable blueprint={blueprint} />
    </SpaceBetween>
  );
}

/** Built without a capture. */
export function BlueprintDetailsPage() {
  const { blueprintArn = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: blueprint, error, isPending, refetch } = useBlueprint(blueprintArn);
  const createVersion = useCreateBlueprintVersion();
  const [isDeleting, setIsDeleting] = useState(false);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Blueprint not found"
        message={`Blueprint ${blueprintArn} does not exist in the emulator.`}
        backHref={buildAssessPaths.blueprints}
        backText="Go to Custom output setup"
      />
    );
  }

  function createNewVersion(current: Blueprint): void {
    createVersion.mutate(current.arn, {
      onSuccess: (version) =>
        notify({
          type: 'success',
          content: `Version ${version.version} of blueprint ${current.name} created.`,
        }),
      onError: (mutationError) => reportError(mutationError, 'Failed to create version'),
    });
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="blueprint"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !blueprint) return <LoadingState text="Loading blueprint" />;
    return <BlueprintContent blueprint={blueprint} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            blueprint && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                <Button
                  loading={createVersion.isPending}
                  onClick={() => createNewVersion(blueprint)}
                >
                  Create version
                </Button>
                <Button
                  variant="primary"
                  onClick={() => navigate(buildAssessPaths.editBlueprint(blueprint.arn))}
                >
                  Edit schema
                </Button>
              </SpaceBetween>
            )
          }
        >
          {blueprint?.name ?? blueprintArn}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && blueprint && (
        <DeleteBlueprintsModal
          blueprints={[blueprint]}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(buildAssessPaths.blueprints)}
        />
      )}
    </ContentLayout>
  );
}
