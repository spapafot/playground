import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { EmptyState } from '../../../../components/EmptyState';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import {
  describeStandardOutput,
  formatProjectType,
  formatStage,
  projectStatus,
} from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import {
  useBlueprints,
  useDataAutomationTags,
  useProject,
  useSetDataAutomationTags,
} from '../build-assess-queries';
import type { Project, ProjectBlueprint } from '../build-assess-types';
import { ResourceTags } from '../../components/ResourceTags';
import { StatusCell } from '../../components/StatusCell';
import { DeleteProjectModal } from './DeleteProjectModal';
import { ProjectLibrary } from './libraries/ProjectLibrary';
import { isMissingResource } from '../../bedrock-errors';

const FILE_TYPES = [
  { key: 'document', label: 'Document' },
  { key: 'image', label: 'Image' },
  { key: 'video', label: 'Video' },
  { key: 'audio', label: 'Audio' },
] as const;

function StandardOutputSummary({ project }: { project: Project }) {
  const lines = describeStandardOutput(project.standardOutput);
  return (
    <Container header={<Header variant="h2">Standard output</Header>}>
      <ColumnLayout columns={FILE_TYPES.length} variant="text-grid">
        {FILE_TYPES.map((fileType) => (
          <SpaceBetween key={fileType.key} size="xxs">
            <Box variant="awsui-key-label">{fileType.label}</Box>
            {lines[fileType.key].length === 0 ? (
              <Box>{EMPTY_VALUE}</Box>
            ) : (
              lines[fileType.key].map((line) => <Box key={line}>{line}</Box>)
            )}
          </SpaceBetween>
        ))}
      </ColumnLayout>
    </Container>
  );
}

function CustomOutputTable({ blueprints }: { blueprints: readonly ProjectBlueprint[] }) {
  const { data: accountBlueprints, isPending } = useBlueprints();
  const byArn = new Map((accountBlueprints ?? []).map((blueprint) => [blueprint.arn, blueprint]));
  return (
    <Table
      variant="container"
      items={[...blueprints]}
      // A blueprint can be there twice, in two versions
      trackBy={({ arn, version }) => `${arn}:${version ?? ''}`}
      loading={isPending && blueprints.length > 0}
      loadingText="Loading blueprints"
      header={<Header counter={`(${blueprints.length})`}>Custom output blueprints</Header>}
      empty={<EmptyState title="No blueprints" description="This project has no custom output." />}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (item) => {
            const blueprint = byArn.get(item.arn);
            return blueprint ? (
              <RouterLink href={buildAssessPaths.blueprint(item.arn)}>{blueprint.name}</RouterLink>
            ) : (
              item.id
            );
          },
          isRowHeader: true,
        },
        {
          id: 'type',
          header: 'Modality',
          cell: (item) => byArn.get(item.arn)?.type ?? EMPTY_VALUE,
        },
        { id: 'id', header: 'Blueprint Id', cell: (item) => item.id },
        { id: 'version', header: 'Version', cell: (item) => item.version ?? EMPTY_VALUE },
        { id: 'stage', header: 'Stage', cell: (item) => formatStage(item.stage) },
      ]}
    />
  );
}

function ProjectTags({ arn }: { arn: string }) {
  return (
    <ResourceTags
      query={useDataAutomationTags('projects', arn)}
      mutation={useSetDataAutomationTags('projects', arn)}
      resourceLabel="project"
    />
  );
}

function ProjectContent({ project }: { project: Project }) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Project details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Project name', value: project.name },
            { label: 'Project ID', value: project.id },
            {
              label: 'Project ARN',
              value: <CopyableValue label="Project ARN" value={project.arn} />,
            },
            { label: 'Description', value: project.description ?? EMPTY_VALUE },
            { label: 'Status', value: <StatusCell status={projectStatus(project.status)} /> },
            { label: 'Stage', value: formatStage(project.stage) },
            { label: 'Project type', value: formatProjectType(project.type) },
            { label: 'Created', value: formatDateTime(project.createdAt) },
            { label: 'Last modified', value: formatDateTime(project.lastModifiedAt) },
          ]}
        />
      </Container>
      <StandardOutputSummary project={project} />
      <CustomOutputTable blueprints={project.blueprints} />
      <ProjectLibrary project={project} />
      <ProjectTags arn={project.arn} />
    </SpaceBetween>
  );
}

/** Built without a capture. The page refreshes by itself while the project is in progress. */
export function ProjectDetailsPage() {
  const { projectArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: project, error, isPending, refetch } = useProject(projectArn);
  const [isDeleting, setIsDeleting] = useState(false);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Project not found"
        message={`Project ${projectArn} does not exist in the emulator.`}
        backHref={buildAssessPaths.projects}
        backText="Go to Projects"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="project" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !project) return <LoadingState text="Loading project" />;
    return <ProjectContent project={project} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            project && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button onClick={() => setIsDeleting(true)}>Delete</Button>
                <Button
                  variant="primary"
                  onClick={() => navigate(buildAssessPaths.editProject(project.arn))}
                >
                  Edit
                </Button>
              </SpaceBetween>
            )
          }
        >
          {project?.name ?? projectArn}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && project && (
        <DeleteProjectModal
          project={project}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(buildAssessPaths.projects)}
        />
      )}
    </ContentLayout>
  );
}
