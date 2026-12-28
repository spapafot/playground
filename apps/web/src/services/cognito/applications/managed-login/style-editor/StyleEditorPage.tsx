import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import './style-editor.css';
import { dialogFailure } from '../../../../../components/dialog-failure';
import { DialogError } from '../../../../../components/DialogError';
import { focusInvalidField } from '../../../../../components/focus-invalid-field';
import { FormActions } from '../../../../../components/FormActions';
import { NotFoundState } from '../../../../../components/NotFoundState';
import { Pane, PaneLayout } from '../../../../../components/PaneLayout';
import { usePanes } from '../../../../../components/use-panes';
import { useNotifications, useReportError } from '../../../../../shell/notifications';
import { DeleteConfirmationModal } from '../../../components/DeleteConfirmationModal';
import { EditFormLoader } from '../../../EditFormLoader';
import { applicationsPaths } from '../../applications-paths';
import { useResetStyle, useStyle, useUpdateStyle } from '../../applications-queries';
import type { StyleAssetKey, StyleDetail } from '../../applications-types';
import {
  findErrorView,
  findSection,
  FIRST_VIEW,
  openSection,
  type SettingsView,
  shownMode,
  shownPageBars,
} from './settings-view';
import { SettingsMenu } from './SettingsMenu';
import { SettingsPane } from './SettingsPane';
import { imagesOf } from './style-assets';
import { changedSettings } from './style-settings';
import { StyleImages } from './StyleImages';
import { StylePreview } from './StylePreview';
import { UploadImageModal } from './UploadImageModal';
import { useStyleDraft } from './use-style-draft';
import { ViewBar } from './ViewBar';

/** Both panes need this width. In a narrower window the arrows switch between them. */
const MIN_WIDTH_PX = 760;
const SETTINGS_WIDTH_PX = 400;

type OpenDialog = 'menu' | 'reset' | 'leave';

/** "Applied to: web and 2 more". Undefined for a style that no app client has. */
function appliedToText({ appClients }: StyleDetail): string | undefined {
  const [first, ...others] = appClients;
  if (!first) return undefined;
  const more = others.length > 0 ? ` and ${others.length} more` : '';
  return `Applied to: ${first.clientName ?? first.clientId}${more}`;
}

function ResetStyleModal({
  poolId,
  styleId,
  onDismiss,
}: {
  poolId: string;
  styleId: string;
  onDismiss: () => void;
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const resetStyle = useResetStyle(poolId, styleId);

  function reset(): void {
    resetStyle.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Style ${styleId} reset to the Cognito defaults.` });
        navigate(applicationsPaths.style(poolId, styleId));
      },
      onError: (error) => {
        reportError(error, 'Failed to reset the style');
        onDismiss();
      },
    });
  }

  return (
    <DeleteConfirmationModal
      title="Reset style?"
      confirmLabel="Reset"
      loading={resetStyle.isPending}
      onConfirm={reset}
      onDismiss={onDismiss}
    >
      Reset the style <b>{styleId}</b> to the defaults that Cognito provides? Its settings and
      uploaded images are deleted.
    </DeleteConfirmationModal>
  );
}

function StyleEditorForm({ poolId, opened }: { poolId: string; opened: StyleDetail }) {
  const styleId = opened.managedLoginBrandingId;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateStyle = useUpdateStyle(poolId, styleId);
  // An upload is saved at once, so the images are the current ones and not those at the start
  const assets = useStyle(poolId, styleId).data?.assets ?? opened.assets;
  const draft = useStyleDraft(opened.settings);
  const panes = usePanes(MIN_WIDTH_PX, 'main-only');
  const [view, setView] = useState<SettingsView>(FIRST_VIEW);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [replacedImage, setReplacedImage] = useState<StyleAssetKey | null>(null);
  const mode = shownMode(view, draft);
  const stylePath = applicationsPaths.style(poolId, styleId);
  const appliedTo = appliedToText(opened);
  const elements = findSection(view.section)?.elements;
  const settingsToSave = changedSettings(opened.settings, draft.edits);
  const failure = dialogFailure(updateStyle.error, 'Failed to update the style');

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setHasSubmitted(true);
    const errorView = findErrorView(draft, view);
    if (errorView) {
      setView(errorView);
      if (panes.display === 'main-only') panes.toggle('main');
      focusInvalidField(event.currentTarget);
      return;
    }
    if (!settingsToSave) {
      navigate(stylePath);
      return;
    }
    updateStyle.mutate(settingsToSave, {
      onSuccess: () => {
        notify({ type: 'success', content: `Style ${styleId} updated.` });
        navigate(stylePath);
      },
    });
  }

  const preview = (
    <Pane
      title="Preview"
      hidesTitle
      isFlush
      start={
        <div className="style-title">
          <div className="style-title__name" title={styleId}>
            <Box variant="h1" fontSize="heading-l" padding="n" display="inline">
              {`Edit style: ${styleId}`}
            </Box>
          </div>
          {appliedTo && (
            <div className="style-title__badge">
              <Badge>{appliedTo}</Badge>
            </div>
          )}
        </div>
      }
      actions={
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          {settingsToSave && <StatusIndicator type="pending">Unsaved changes</StatusIndicator>}
          {panes.display === 'main-only' && (
            <Button formAction="none" iconName="angle-left" onClick={() => panes.toggle('main')}>
              Show settings
            </Button>
          )}
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateStyle.isPending}
            onCancel={() => (settingsToSave ? setDialog('leave') : navigate(stylePath))}
          />
        </SpaceBetween>
      }
    >
      <div className="style-main">
        {failure && (
          <div className="style-main__alert">
            <DialogError error={failure} />
          </div>
        )}
        <div className="style-preview">
          <StylePreview
            draft={draft}
            mode={mode}
            page={view.page}
            elements={elements}
            assets={assets}
          />
          <ViewBar
            mode={mode}
            page={view.page}
            hasElements={elements !== undefined}
            onModeChange={(chosen) => setView({ ...view, mode: chosen })}
            onPageChange={(page) => setView({ ...view, page })}
          />
        </div>
      </div>
    </Pane>
  );
  const settings = (
    <SettingsPane
      view={view}
      mode={mode}
      draft={draft}
      assets={assets}
      showErrors={hasSubmitted}
      settings={opened.settings}
      images={<StyleImages poolId={poolId} styleId={styleId} mode={mode} assets={assets} />}
      closeLabel={panes.display === 'all' ? 'Hide settings' : 'Show preview'}
      onClose={() => panes.toggle('panel')}
      onOpenMenu={() => setDialog('menu')}
      onVariantChange={(variant) => setView({ ...view, variant })}
      onReplaceImage={setReplacedImage}
      onReset={() => setDialog('reset')}
    />
  );

  return (
    <>
      <form onSubmit={submit} noValidate>
        <div className="pane-frame pane-frame--with-toolbar">
          <div className="pane-frame__panes">
            <PaneLayout
              panelPosition="side-end"
              display={panes.display}
              width={panes.width}
              onWidthChange={panes.onWidthChange}
              panelShare={panes.width > 0 ? SETTINGS_WIDTH_PX / panes.width : undefined}
              resizeLabel="Resize the settings"
              main={preview}
              panel={settings}
            />
          </div>
        </div>
      </form>
      {dialog === 'menu' && (
        <SettingsMenu
          current={view.section}
          pageBars={shownPageBars(draft)}
          onChoose={(section) => {
            setView(openSection(view, section));
            setDialog(null);
          }}
          onDismiss={() => setDialog(null)}
        />
      )}
      {dialog === 'reset' && (
        <ResetStyleModal poolId={poolId} styleId={styleId} onDismiss={() => setDialog(null)} />
      )}
      {dialog === 'leave' && (
        <DeleteConfirmationModal
          title="Leave page"
          confirmLabel="Leave"
          loading={false}
          onConfirm={() => navigate(stylePath)}
          onDismiss={() => setDialog(null)}
        >
          Are you sure that you want to leave the current page? The changes that you made won&apos;t
          be saved.
        </DeleteConfirmationModal>
      )}
      {replacedImage && (
        <UploadImageModal
          poolId={poolId}
          styleId={styleId}
          images={imagesOf(assets, mode)}
          initial={replacedImage}
          onDismiss={() => setReplacedImage(null)}
        />
      )}
    </>
  );
}

/** The console's branding editor (docs/screens/cognito.md), with a preview of Playground's own. */
export function StyleEditorPage() {
  const { poolId = '', styleId = '' } = useParams();
  return (
    <EditFormLoader
      query={useStyle(poolId, styleId)}
      resourceLabel="style"
      notFound={
        <NotFoundState
          title="Style not found"
          message={`The style ${styleId} does not exist.`}
          backHref={applicationsPaths.managedLogin(poolId)}
          backText="Go to Managed login"
        />
      }
    >
      {(opened) => <StyleEditorForm poolId={poolId} opened={opened} />}
    </EditFormLoader>
  );
}
