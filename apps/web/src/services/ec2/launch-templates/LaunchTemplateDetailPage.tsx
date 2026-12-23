import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { formatDetailDate, formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { spotRequestPaths } from '../spot-requests/spot-requests-paths';
import { launchTemplatePaths } from './launch-template-paths';
import { ownerOf, templateTitle, versionLabel } from './launch-template-format';
import {
  DeleteLaunchTemplateModal,
  DeleteTemplateVersionModal,
  SetDefaultVersionModal,
} from './LaunchTemplateModals';
import { LaunchTemplateVersionContent } from './LaunchTemplateVersionContent';
import { useLaunchTemplate } from './launch-templates-queries';
import type { LaunchTemplateDetail } from './launch-templates-types';

type OpenModal = 'delete' | 'tags' | null;

/** The version is the one shown when the dialog opened: a refresh can take it off the page. */
interface VersionDialog {
  action: 'set-default' | 'delete-version';
  versionNumber: number;
}

const DEFAULT_VERSION_REASON = 'The default version cannot be deleted.';
const ALREADY_DEFAULT_REASON = 'This version is already the default version.';

interface TemplateDetailContentProps {
  template: LaunchTemplateDetail;
  isRefreshing: boolean;
  onRefresh: () => void;
}

function TemplateDetailContent({ template, isRefreshing, onRefresh }: TemplateDetailContentProps) {
  const navigate = useNavigate();
  const followLink = useFollowLink();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [versionDialog, setVersionDialog] = useState<VersionDialog | null>(null);
  const [chosenVersion, setChosenVersion] = useState<number | null>(null);
  const defaultVersion = template.versions.find((version) => version.defaultVersion);
  // A version deleted elsewhere falls back to the default one
  const version =
    template.versions.find((candidate) => candidate.versionNumber === chosenVersion) ??
    defaultVersion ??
    template.versions[0];
  const versionNumber = version?.versionNumber;
  const isDefault = version?.defaultVersion ?? false;
  const versionOptions = template.versions.map((candidate) => ({
    value: String(candidate.versionNumber),
    label: versionLabel(candidate),
    description: candidate.versionDescription ?? undefined,
  }));
  const close = () => setOpenModal(null);
  const closeVersionDialog = () => setVersionDialog(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh launch template"
                loading={isRefreshing}
                onClick={onRefresh}
              />
              <Button onClick={() => setOpenModal('delete')}>Delete template</Button>
              <ButtonDropdown
                items={[
                  {
                    id: 'launch',
                    text: 'Launch instance from template',
                    href: ec2Paths.launchInstance({
                      launchTemplateId: template.launchTemplateId,
                      version: versionNumber === undefined ? undefined : String(versionNumber),
                    }),
                  },
                  {
                    id: 'create-version',
                    text: 'Modify template (Create new version)',
                    href: launchTemplatePaths.createVersion(template.launchTemplateId, {
                      sourceVersion: versionNumber,
                    }),
                  },
                  {
                    id: 'set-default',
                    text: 'Set default version',
                    disabled: isDefault || !version,
                    disabledReason: isDefault ? ALREADY_DEFAULT_REASON : undefined,
                  },
                  {
                    id: 'delete-version',
                    text: 'Delete template version',
                    disabled: isDefault || !version,
                    disabledReason: isDefault ? DEFAULT_VERSION_REASON : undefined,
                  },
                  { id: 'tags', text: 'Manage tags' },
                  {
                    id: 'spot-fleet',
                    text: 'Create Spot Fleet',
                    href: spotRequestPaths.createFleet({
                      launchTemplateId: template.launchTemplateId,
                      version: versionNumber === undefined ? undefined : String(versionNumber),
                    }),
                  },
                  {
                    id: 'auto-scaling-group',
                    text: 'Create Auto Scaling group',
                    href: launchTemplatePaths.createAutoScalingGroup(
                      template.launchTemplateId,
                      versionNumber,
                    ),
                  },
                ]}
                onItemClick={({ detail }) => {
                  if (detail.id === 'tags') setOpenModal('tags');
                  if (
                    versionNumber !== undefined &&
                    (detail.id === 'set-default' || detail.id === 'delete-version')
                  ) {
                    setVersionDialog({ action: detail.id, versionNumber });
                  }
                }}
                onItemFollow={followLink}
              >
                Actions
              </ButtonDropdown>
            </SpaceBetween>
          }
        >
          {templateTitle(template)}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Launch template details</Header>}>
          <KeyValuePairs
            columns={4}
            items={[
              {
                label: 'Launch template ID',
                value: (
                  <CopyableValue label="Launch template ID" value={template.launchTemplateId} />
                ),
              },
              { label: 'Launch template name', value: template.launchTemplateName },
              { label: 'Default version', value: formatValue(template.defaultVersionNumber) },
              { label: 'Owner', value: ownerOf(template.createdBy) },
            ]}
          />
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <Select
                  ariaLabel="Version"
                  selectedOption={
                    versionOptions.find((option) => option.value === String(versionNumber)) ?? null
                  }
                  options={versionOptions}
                  onChange={({ detail }) => setChosenVersion(Number(detail.selectedOption.value))}
                />
              }
            >
              Launch template version details
            </Header>
          }
        >
          {version ? (
            <SpaceBetween size="l">
              <KeyValuePairs
                columns={4}
                items={[
                  { label: 'Version', value: versionLabel(version) },
                  { label: 'Version description', value: formatValue(version.versionDescription) },
                  { label: 'Date created', value: formatDetailDate(version.createTime) },
                  { label: 'Created by', value: formatValue(version.createdBy) },
                ]}
              />
              <LaunchTemplateVersionContent data={version.data} />
            </SpaceBetween>
          ) : (
            <Box textAlign="center">No versions</Box>
          )}
        </Container>
      </SpaceBetween>
      {openModal === 'delete' && (
        <DeleteLaunchTemplateModal
          template={template}
          onDismiss={close}
          onDeleted={() => navigate(ec2Paths.launchTemplates)}
        />
      )}
      {versionDialog?.action === 'set-default' && (
        <SetDefaultVersionModal
          template={template}
          versionNumber={versionDialog.versionNumber}
          onDismiss={closeVersionDialog}
        />
      )}
      {versionDialog?.action === 'delete-version' && (
        <DeleteTemplateVersionModal
          template={template}
          versionNumber={versionDialog.versionNumber}
          onDismiss={closeVersionDialog}
          onDeleted={() => setChosenVersion(null)}
        />
      )}
      {openModal === 'tags' && (
        <ManageTagsModal
          resourceId={template.launchTemplateId}
          tags={template.tags}
          invalidates={['launch-templates']}
          onDismiss={close}
        />
      )}
    </ContentLayout>
  );
}

export function LaunchTemplateDetailPage() {
  const launchTemplateId = useParams().launchTemplateId ?? '';
  const template = useLaunchTemplate(launchTemplateId);

  if (template.error && isNotFound(template.error)) {
    return (
      <NotFoundState
        title="Launch template not found"
        message={`The launch template ${launchTemplateId} does not exist in this Region.`}
        backHref={ec2Paths.launchTemplates}
        backText="Launch templates"
      />
    );
  }
  if (template.error) {
    return (
      <ResourceErrorAlert
        error={template.error}
        resourceLabel="the launch template"
        onRetry={() => void template.refetch()}
      />
    );
  }
  if (!template.data) return <LoadingState text="Loading launch template" />;
  return (
    <TemplateDetailContent
      template={template.data}
      isRefreshing={template.isFetching}
      onRefresh={() => void template.refetch()}
    />
  );
}
