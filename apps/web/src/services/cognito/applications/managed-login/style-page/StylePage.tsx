import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tabs from '@cloudscape-design/components/tabs';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import '../style-editor/style-editor.css';
import { isNotFound } from '../../../../../api/client';
import { CopyableValue } from '../../../../../components/CopyableValue';
import { InfoLink } from '../../../../../components/InfoLink';
import { LoadingState } from '../../../../../components/LoadingState';
import { NotFoundState } from '../../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../../config';
import { formatCognitoDateTime } from '../../../cognito-format';
import { applicationsPaths, TAB_SEARCH_PARAM } from '../../applications-paths';
import { useStyle } from '../../applications-queries';
import type { StyleDetail } from '../../applications-types';
import { DeleteStyleModal } from '../DeleteStyleModal';
import { shownMode, shownPageBars } from '../style-editor/settings-view';
import { COMPONENTS, FOUNDATION } from '../style-editor/style-sections';
import type { StyleMode } from '../style-editor/style-settings';
import { StylePreview } from '../style-editor/StylePreview';
import { useStyleDraft } from '../style-editor/use-style-draft';
import { AssignedAppClientsTable } from './AssignedAppClientsTable';
import { RenameStyleModal } from './RenameStyleModal';
import { SectionValues } from './SectionValues';

const PREVIEW_TAB = 'preview';
const INFORMATION_COLUMNS = 2;

function GeneralInformation({ style }: { style: StyleDetail }) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Style information" />}>
          General information
        </Header>
      }
    >
      <KeyValuePairs
        columns={INFORMATION_COLUMNS}
        items={[
          {
            type: 'group',
            items: [
              { label: 'Style name', value: style.name ?? EMPTY_VALUE },
              {
                label: 'Style ID',
                value: <CopyableValue label="Style ID" value={style.managedLoginBrandingId} />,
              },
              {
                label: 'Branding customizations',
                value: style.useCognitoProvidedValues ? (
                  <StatusIndicator type="pending">Cognito default settings</StatusIndicator>
                ) : (
                  <StatusIndicator type="success">Customized</StatusIndicator>
                ),
              },
            ],
          },
          {
            type: 'group',
            items: [
              { label: 'Created time', value: formatCognitoDateTime(style.creationDate) },
              {
                label: 'Last customized time',
                value: formatCognitoDateTime(style.lastModifiedDate),
              },
            ],
          },
        ]}
      />
    </Container>
  );
}

/** What the style looks like and its settings, as they are saved. */
function StyleTabs({ poolId, style }: { poolId: string; style: StyleDetail }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const saved = useStyleDraft(style.settings);
  const [chosenMode, setChosenMode] = useState<StyleMode>();
  const mode = shownMode({ mode: chosenMode }, saved);
  const modeToggle = (
    <Toggle
      checked={mode === 'dark'}
      onChange={({ detail }) => setChosenMode(detail.checked ? 'dark' : 'light')}
    >
      Dark
    </Toggle>
  );

  return (
    <Tabs
      ariaLabel="Style tabs"
      activeTabId={searchParams.get(TAB_SEARCH_PARAM) ?? PREVIEW_TAB}
      onChange={({ detail }) =>
        setSearchParams({ [TAB_SEARCH_PARAM]: detail.activeTabId }, { replace: true })
      }
      tabs={[
        {
          id: PREVIEW_TAB,
          label: 'Preview',
          content: (
            <Container header={modeToggle} disableContentPaddings>
              <div className="style-preview style-preview--tab">
                <StylePreview draft={saved} mode={mode} assets={style.assets} />
              </div>
            </Container>
          ),
        },
        {
          id: 'foundation',
          label: 'Foundation',
          content: (
            <SectionValues sections={FOUNDATION} draft={saved} mode={mode} assets={style.assets} />
          ),
        },
        {
          id: 'components',
          label: 'Components',
          content: (
            <SpaceBetween size="l">
              {modeToggle}
              <SectionValues
                sections={[...COMPONENTS, ...shownPageBars(saved)]}
                draft={saved}
                mode={mode}
                assets={style.assets}
              />
            </SpaceBetween>
          ),
        },
        {
          id: 'app-clients',
          label: 'Assigned app clients',
          content: (
            <AssignedAppClientsTable poolId={poolId} styleId={style.managedLoginBrandingId} />
          ),
        },
      ]}
    />
  );
}

export function StylePage() {
  const { poolId = '', styleId = '' } = useParams();
  const navigate = useNavigate();
  const { data: style, error, isPending, refetch } = useStyle(poolId, styleId);
  // Kept apart from the style, which a refresh can drop before the dialog is done
  const [renamingStyle, setRenamingStyle] = useState<StyleDetail | null>(null);
  const [deletingStyle, setDeletingStyle] = useState<StyleDetail | null>(null);
  const managedLoginPath = applicationsPaths.managedLogin(poolId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Style not found"
        message={`The style ${styleId} does not exist.`}
        backHref={managedLoginPath}
        backText="Go to Managed login"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Styles" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!style} onClick={() => setRenamingStyle(style ?? null)}>
                Rename
              </Button>
              <Button disabled={!style} onClick={() => setDeletingStyle(style ?? null)}>
                Delete style
              </Button>
              <Button
                variant="primary"
                disabled={!style}
                onClick={() => navigate(applicationsPaths.editStyle(poolId, styleId))}
              >
                Edit in branding editor
              </Button>
            </SpaceBetween>
          }
        >
          {`Style: ${styleId}`}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="style" onRetry={() => void refetch()} />
        )}
        {isPending && <LoadingState text="Loading style" />}
        {style && <GeneralInformation style={style} />}
        {style && <StyleTabs poolId={poolId} style={style} />}
      </SpaceBetween>
      {renamingStyle && (
        <RenameStyleModal
          poolId={poolId}
          styleId={styleId}
          currentName={renamingStyle.name ?? ''}
          onDismiss={() => setRenamingStyle(null)}
        />
      )}
      {deletingStyle && (
        <DeleteStyleModal
          poolId={poolId}
          style={deletingStyle}
          onDismiss={() => setDeletingStyle(null)}
          onDeleted={() => navigate(managedLoginPath)}
        />
      )}
    </ContentLayout>
  );
}
