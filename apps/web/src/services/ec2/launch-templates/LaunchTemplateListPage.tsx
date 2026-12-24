import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { type SplitPanelDefinition, useSplitPanel } from '../../../shell/split-panel';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatListDate, formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { spotRequestPaths } from '../spot-requests/spot-requests-paths';
import { launchTemplatePaths } from './launch-template-paths';
import { ownerOf, templateTitle, versionLabel } from './launch-template-format';
import { DeleteLaunchTemplateModal } from './LaunchTemplateModals';
import { useLaunchTemplate, useLaunchTemplates } from './launch-templates-queries';
import type { LaunchTemplateSummary } from './launch-templates-types';
import { LaunchTemplatesLanding } from './LaunchTemplatesLanding';

/** The list rows, with the owner the filter can match. */
interface TemplateRow extends LaunchTemplateSummary {
  owner: string;
}

function LaunchTemplateDetails({ template }: { template: LaunchTemplateSummary }) {
  const detail = useLaunchTemplate(template.launchTemplateId);
  return (
    <SpaceBetween size="l">
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Launch template ID', value: template.launchTemplateId },
          { label: 'Launch template name', value: template.launchTemplateName },
          { label: 'Default version', value: formatValue(template.defaultVersionNumber) },
          { label: 'Latest version', value: formatValue(template.latestVersionNumber) },
          { label: 'Owner', value: ownerOf(template.createdBy) },
          { label: 'Create time', value: formatListDate(template.createTime) },
          { label: 'Created by', value: formatValue(template.createdBy) },
        ]}
      />
      <Table
        variant="embedded"
        header={<Header variant="h3">Versions</Header>}
        items={detail.data?.versions ?? []}
        loading={detail.isPending}
        loadingText="Loading versions"
        trackBy="versionNumber"
        empty={
          detail.error ? (
            <ResourceErrorAlert
              error={detail.error}
              resourceLabel="versions"
              onRetry={() => void detail.refetch()}
            />
          ) : (
            <Box textAlign="center">No versions</Box>
          )
        }
        columnDefinitions={[
          {
            id: 'version',
            header: 'Version',
            cell: (version) => versionLabel(version),
            isRowHeader: true,
          },
          {
            id: 'description',
            header: 'Version description',
            cell: (version) => formatValue(version.versionDescription),
          },
          {
            id: 'createTime',
            header: 'Create time',
            cell: (version) => formatListDate(version.createTime),
          },
          {
            id: 'createdBy',
            header: 'Created by',
            cell: (version) => formatValue(version.createdBy),
          },
        ]}
      />
    </SpaceBetween>
  );
}

export function LaunchTemplateListPage() {
  const navigate = useNavigate();
  const followLink = useFollowLink();
  const templates = useLaunchTemplates();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deletingTemplate, setDeletingTemplate] = useState<LaunchTemplateSummary | null>(null);
  const [taggingTemplate, setTaggingTemplate] = useState<LaunchTemplateSummary | null>(null);
  const rows: TemplateRow[] | undefined = templates.data?.map((template) => ({
    ...template,
    owner: ownerOf(template.createdBy),
  }));
  const collection = useEc2Collection(rows, {
    filteringProperties: [
      {
        key: 'launchTemplateId',
        propertyLabel: 'Launch template ID',
        groupValuesLabel: 'Launch template ID values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'launchTemplateName',
        propertyLabel: 'Launch template name',
        groupValuesLabel: 'Launch template name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'createdBy',
        propertyLabel: 'Created by',
        groupValuesLabel: 'Created by values',
        operators: [':', '='],
      },
      {
        key: 'owner',
        propertyLabel: 'Owner',
        groupValuesLabel: 'Owner values',
        operators: ['=', '!='],
      },
    ],
    filteringPlaceholder: 'Filter launch templates',
    empty: (
      <EmptyState
        title="No launch templates"
        description="You don't have any launch templates in this Region."
        action={
          <Button onClick={() => navigate(ec2Paths.createLaunchTemplate())}>
            Create launch template
          </Button>
        }
      />
    ),
    trackBy: 'launchTemplateId',
    pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'createTime' }, isDescending: true },
  });
  const selected = collection.collectionProps.selectedItems?.[0];
  // The console shows its landing page instead of an empty table; it waits for the dialog that
  // deletes the last template, which would close without its message
  const showsLanding = templates.data?.length === 0 && !deletingTemplate;

  let panel: SplitPanelDefinition | null = {
    header: 'Select a launch template',
    content: <Box color="text-body-secondary">Select a launch template above.</Box>,
  };
  if (showsLanding) panel = null;
  else if (selected) {
    panel = {
      header: templateTitle(selected),
      content: <LaunchTemplateDetails template={selected} />,
    };
  }
  const splitPanel = useSplitPanel(panel);

  if (showsLanding) return <LaunchTemplatesLanding />;

  const launchTemplateId = selected?.launchTemplateId ?? '';
  return (
    <>
      {templates.error && (
        <ResourceErrorAlert
          error={templates.error}
          resourceLabel="launch templates"
          onRetry={() => void templates.refetch()}
        />
      )}
      <Table
        {...collection.collectionProps}
        onSelectionChange={(event) => {
          collection.collectionProps.onSelectionChange?.(event);
          splitPanel.setOpen(true);
        }}
        items={collection.items}
        selectionType="single"
        variant="full-page"
        loading={templates.isPending}
        loadingText="Loading launch templates"
        ariaLabels={{
          selectionGroupLabel: 'Launch template selection',
          itemSelectionLabel: (_selection, template) => `Select ${template.launchTemplateId}`,
        }}
        columnDefinitions={[
          {
            id: 'launchTemplateId',
            header: 'Launch template ID',
            cell: (template) => (
              <RouterLink href={ec2Paths.launchTemplate(template.launchTemplateId)}>
                {template.launchTemplateId}
              </RouterLink>
            ),
            sortingField: 'launchTemplateId',
            isRowHeader: true,
          },
          {
            id: 'launchTemplateName',
            header: 'Launch template name',
            cell: (template) => template.launchTemplateName,
            sortingField: 'launchTemplateName',
          },
          {
            id: 'defaultVersion',
            header: 'Default version',
            cell: (template) => formatValue(template.defaultVersionNumber),
            sortingField: 'defaultVersionNumber',
          },
          {
            id: 'latestVersion',
            header: 'Latest version',
            cell: (template) => formatValue(template.latestVersionNumber),
            sortingField: 'latestVersionNumber',
          },
          {
            id: 'createTime',
            header: 'Create time',
            cell: (template) => formatListDate(template.createTime),
            sortingField: 'createTime',
          },
          {
            id: 'createdBy',
            header: 'Created by',
            cell: (template) => formatValue(template.createdBy),
          },
          { id: 'owner', header: 'Owner', cell: (template) => template.owner },
        ]}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={templates.data ? `(${templates.data.length})` : undefined}
            info={<InfoLink topic="Launch templates" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh launch templates"
                  loading={templates.isFetching && !templates.isPending}
                  onClick={() => void templates.refetch()}
                />
                <ButtonDropdown
                  disabled={!selected}
                  items={[
                    {
                      id: 'launch',
                      text: 'Launch instance from template',
                      href: ec2Paths.launchInstance({ launchTemplateId }),
                    },
                    {
                      id: 'create-version',
                      text: 'Modify template (Create new version)',
                      href: launchTemplatePaths.createVersion(launchTemplateId),
                    },
                    { id: 'delete', text: 'Delete template' },
                    { id: 'tags', text: 'Manage tags' },
                    {
                      id: 'spot-fleet',
                      text: 'Create Spot Fleet',
                      href: spotRequestPaths.createFleet({ launchTemplateId }),
                    },
                    {
                      id: 'auto-scaling-group',
                      text: 'Create Auto Scaling group',
                      href: launchTemplatePaths.createAutoScalingGroup(launchTemplateId),
                    },
                  ]}
                  onItemClick={({ detail }) => {
                    if (detail.id === 'delete') setDeletingTemplate(selected ?? null);
                    if (detail.id === 'tags') setTaggingTemplate(selected ?? null);
                  }}
                  onItemFollow={followLink}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(ec2Paths.createLaunchTemplate())}>
                  Create launch template
                </Button>
              </SpaceBetween>
            }
          >
            Launch templates
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="launch templates"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingTemplate && (
        <DeleteLaunchTemplateModal
          template={deletingTemplate}
          onDismiss={() => setDeletingTemplate(null)}
          onDeleted={() => collection.actions.setSelectedItems([])}
        />
      )}
      {taggingTemplate && (
        <ManageTagsModal
          resourceId={taggingTemplate.launchTemplateId}
          tags={taggingTemplate.tags}
          invalidates={['launch-templates']}
          onDismiss={() => setTaggingTemplate(null)}
        />
      )}
    </>
  );
}
