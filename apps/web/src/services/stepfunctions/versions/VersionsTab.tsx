import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { StartExecutionModal, type StartExecutionTarget } from '../executions/StartExecutionModal';
import { PropertyFilterTable } from '../PropertyFilterTable';
import { formatTime } from '../stepfunctions-format';
import { stepFunctionsPaths } from '../stepfunctions-paths';
import { useAliases, useDeleteVersion, useVersions } from '../stepfunctions-queries';
import type { Version } from '../stepfunctions-types';
import { PublishVersionModal } from './PublishVersionModal';

/** A version with the texts of its columns, which the filter looks through. */
interface VersionRow extends Version {
  stateMachineName: string;
  number: number;
  aliasNames: string[];
  aliasText: string;
  createdText: string;
  lastExecutedText: string;
  descriptionText: string;
}

const COLUMNS = [
  {
    id: 'version',
    header: 'Version',
    cell: ({ stateMachineName, version }: VersionRow) => (
      <RouterLink href={stepFunctionsPaths.version(stateMachineName, version)}>
        {version}
      </RouterLink>
    ),
    sortingField: 'number',
    isRowHeader: true,
    filter: { key: 'version', label: 'Version' },
  },
  {
    id: 'aliases',
    header: 'Used by alias',
    cell: ({ stateMachineName, aliasNames }: VersionRow) =>
      aliasNames.length > 0 ? (
        <SpaceBetween direction="horizontal" size="xs">
          {aliasNames.map((name) => (
            <RouterLink key={name} href={stepFunctionsPaths.alias(stateMachineName, name)}>
              {name}
            </RouterLink>
          ))}
        </SpaceBetween>
      ) : (
        EMPTY_VALUE
      ),
    sortingField: 'aliasText',
    filter: { key: 'aliasText', label: 'Used by alias' },
  },
  {
    id: 'createdAt',
    header: 'Creation date',
    cell: ({ createdText }: VersionRow) => createdText,
    sortingField: 'createdAt',
    filter: { key: 'createdText', label: 'Creation date' },
  },
  {
    id: 'lastExecutedAt',
    header: 'Last executed date',
    cell: ({ lastExecutedText }: VersionRow) => lastExecutedText,
    sortingField: 'lastExecutedAt',
    filter: { key: 'lastExecutedText', label: 'Last executed date' },
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ descriptionText }: VersionRow) => descriptionText,
    filter: { key: 'descriptionText', label: 'Description' },
  },
] as const;

type OpenDialog = { kind: 'publish' } | { kind: 'delete' | 'start'; version: string };

/** The "Versions" tab. `target` is the state machine that the executions start. */
export function VersionsTab({ target }: { target: StartExecutionTarget }) {
  const { stateMachineName } = target;
  const followLink = useFollowLink();
  const versions = useVersions(stateMachineName);
  const { data: aliases } = useAliases(stateMachineName);
  const deletion = useDeleteVersion(stateMachineName);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const rows = useMemo(
    () =>
      versions.data?.map((version): VersionRow => {
        const aliasNames = (aliases ?? [])
          .filter(({ routes }) => routes.some((route) => route.version === version.version))
          .map(({ name }) => name);
        return {
          ...version,
          stateMachineName,
          number: Number(version.version),
          aliasNames,
          aliasText: aliasNames.join(', '),
          createdText: formatTime(version.createdAt),
          lastExecutedText: formatTime(version.lastExecutedAt),
          descriptionText: version.description || EMPTY_VALUE,
        };
      }),
    [versions.data, aliases, stateMachineName],
  );
  const closeDialog = () => setDialog(null);
  const publishButton = (variant?: 'primary') => (
    <Button variant={variant} onClick={() => setDialog({ kind: 'publish' })}>
      Publish new version
    </Button>
  );

  return (
    <SpaceBetween size="m">
      <ExpandableSection variant="container" headerText="How versions work" defaultExpanded>
        A version is an immutable snapshot of your state machine&apos;s workflow definition and
        settings. By publishing versions of your state machine, you can manage its deployment. When
        you point your application at a state machine version, it will continue to use that version
        even after you update the state machine. Point to a version by adding the version number to
        the end of the state machine ARN. An ARN without a version number points to the most recent
        update.
      </ExpandableSection>
      <PropertyFilterTable<VersionRow>
        title="Versions"
        query={versions}
        rows={rows}
        columns={COLUMNS}
        getKey={({ version }) => version}
        selectionType="single"
        newestFirstBy="version"
        emptyTitle="No versions"
        emptyDescription="There are no versions to show."
        emptyAction={publishButton()}
        renderActions={([selected]) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              href={selected && stepFunctionsPaths.version(stateMachineName, selected.version)}
              onFollow={followLink}
            >
              View details
            </Button>
            <Button
              disabled={!selected || selected.aliasNames.length > 0}
              disabledReason={
                selected ? `The alias ${selected.aliasText} uses this version.` : undefined
              }
              onClick={() => selected && setDialog({ kind: 'delete', version: selected.version })}
            >
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setDialog({ kind: 'start', version: selected.version })}
            >
              Start execution
            </Button>
            {publishButton('primary')}
          </SpaceBetween>
        )}
      />
      {dialog?.kind === 'publish' && (
        <PublishVersionModal stateMachineName={stateMachineName} onDismiss={closeDialog} />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="version"
          name={dialog.version}
          deletion={deletion}
          variables={dialog.version}
          onDismiss={closeDialog}
        />
      )}
      {dialog?.kind === 'start' && (
        <StartExecutionModal
          target={{
            ...target,
            qualifier: { value: dialog.version, label: `version ${dialog.version}` },
          }}
          onDismiss={closeDialog}
        />
      )}
    </SpaceBetween>
  );
}
