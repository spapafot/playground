import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { dialogFailure } from '../../../../../components/dialog-failure';
import { DialogError } from '../../../../../components/DialogError';
import { FormActions } from '../../../../../components/FormActions';
import { JsonBlock } from '../../../../../components/JsonBlock';
import { NotFoundState } from '../../../../../components/NotFoundState';
import { RouterLink } from '../../../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../../../shell/notifications';
import { DeleteConfirmationModal } from '../../../components/DeleteConfirmationModal';
import { EditFormLoader } from '../../../EditFormLoader';
import { applicationsPaths } from '../../applications-paths';
import { useResetStyle, useStyle, useStyles, useUpdateStyle } from '../../applications-queries';
import type { StyleDetail, StyleSettings } from '../../applications-types';
import { COMPONENTS, FOUNDATION, QUICK_SETUP, type StyleSection } from './style-fields';
import { changedSettings, type StyleMode } from './style-settings';
import { StyleImages } from './StyleImages';
import { StylePreview } from './StylePreview';
import { StyleSections } from './StyleSections';
import { type StyleDraft, useStyleDraft } from './use-style-draft';

const SETTINGS_TABS = {
  quickSetup: 'quick-setup',
  foundation: 'foundation',
  components: 'components',
};
const IMAGES_TAB = 'images';
const JSON_TAB = 'json';
const JSON_INDENT = 2;
const MODES: readonly StyleMode[] = ['light', 'dark'];
const FULL_WIDTH = 12;
const HALF_WIDTH = 6;

interface SettingsView {
  tab: string;
  /** The section that the Components tab shows; it lists one at a time. */
  componentId: string;
  mode: StyleMode;
}

const TAB_SECTIONS: readonly { tab: string; sections: readonly StyleSection[] }[] = [
  { tab: SETTINGS_TABS.quickSetup, sections: QUICK_SETUP },
  { tab: SETTINGS_TABS.foundation, sections: FOUNDATION },
  { tab: SETTINGS_TABS.components, sections: COMPONENTS },
];

function hasError(draft: StyleDraft, section: StyleSection, mode: StyleMode): boolean {
  return section.groups.some((group) =>
    group.fields.some((field) => draft.errorOf(field, mode) !== undefined),
  );
}

/** The current view when it shows an error, or else the first one that does. */
function findErrorView(draft: StyleDraft, current: SettingsView): SettingsView | undefined {
  const views = TAB_SECTIONS.flatMap(({ tab, sections }) =>
    sections.flatMap((section) =>
      MODES.filter((mode) => hasError(draft, section, mode)).map((mode) => ({
        tab,
        componentId: tab === SETTINGS_TABS.components ? section.id : current.componentId,
        mode,
      })),
    ),
  );
  return (
    views.find(
      (view) =>
        view.tab === current.tab &&
        view.componentId === current.componentId &&
        view.mode === current.mode,
    ) ?? views[0]
  );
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
        navigate(applicationsPaths.managedLogin(poolId));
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

function ComponentSettings({
  componentId,
  onChange,
  ...props
}: {
  componentId: string;
  onChange: (componentId: string) => void;
  mode: StyleMode;
  draft: StyleDraft;
  showErrors: boolean;
}) {
  const options = COMPONENTS.map(({ id, title }) => ({ value: id, label: title }));
  return (
    <SpaceBetween size="l">
      <FormField label="Component">
        <Select
          selectedOption={options.find((option) => option.value === componentId) ?? null}
          options={options}
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? componentId)}
        />
      </FormField>
      <StyleSections
        {...props}
        sections={COMPONENTS.filter((section) => section.id === componentId)}
      />
    </SpaceBetween>
  );
}

/** Read-only: the only place that shows the settings without a field. */
function SavedSettings({ settings }: { settings: StyleSettings }) {
  return (
    <SpaceBetween size="s">
      <Box variant="p" color="text-body-secondary">
        Every setting of the saved style, with Cognito&apos;s defaults for the ones it does not set.
        Some have no field here, because AWS does not document their values or does not use them
        yet. A save keeps them.
      </Box>
      <JsonBlock
        text={JSON.stringify(settings, null, JSON_INDENT)}
        label="Style settings as JSON"
        showCopyButton
      />
    </SpaceBetween>
  );
}

function StyleEditorForm({ poolId, opened }: { poolId: string; opened: StyleDetail }) {
  const styleId = opened.managedLoginBrandingId;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateStyle = useUpdateStyle(poolId, styleId);
  const { data: styles } = useStyles(poolId);
  // An upload is saved at once, so the images are the current ones and not those at the start
  const assets = useStyle(poolId, styleId).data?.assets ?? opened.assets;
  const draft = useStyleDraft(opened.settings);
  const [view, setView] = useState<SettingsView>({
    tab: SETTINGS_TABS.quickSetup,
    componentId: COMPONENTS[0]?.id ?? '',
    mode: draft.valueOf('categories.global.colorSchemeMode', 'light') === 'DARK' ? 'dark' : 'light',
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const managedLoginPath = applicationsPaths.managedLogin(poolId);
  const style = styles?.find((candidate) => candidate.managedLoginBrandingId === styleId);
  const failure = dialogFailure(updateStyle.error, 'Failed to update the style');
  const sectionProps = { mode: view.mode, draft, showErrors: hasSubmitted };

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const errorView = findErrorView(draft, view);
    if (errorView) {
      setView(errorView);
      return;
    }
    const settings = changedSettings(opened.settings, draft.edits);
    if (!settings) {
      navigate(managedLoginPath);
      return;
    }
    updateStyle.mutate(settings, {
      onSuccess: () => {
        notify({ type: 'success', content: `Style ${styleId} updated.` });
        navigate(managedLoginPath);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description={
              <>
                Style {styleId}
                {style && (
                  <>
                    {' '}
                    of the app client{' '}
                    <RouterLink href={applicationsPaths.appClient(poolId, style.clientId)}>
                      {style.clientName}
                    </RouterLink>
                  </>
                )}
              </>
            }
            actions={
              <Button formAction="none" onClick={() => setIsResetting(true)}>
                Reset to Cognito defaults
              </Button>
            }
          >
            Branding editor
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateStyle.isPending}
            onCancel={() => navigate(managedLoginPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Grid
            gridDefinition={[
              // Side by side only where the row of tabs fits into its half
              { colspan: { default: FULL_WIDTH, l: HALF_WIDTH } },
              { colspan: { default: FULL_WIDTH, l: HALF_WIDTH } },
            ]}
          >
            <Container>
              <Tabs
                ariaLabel="Style settings"
                activeTabId={view.tab}
                onChange={({ detail }) => setView({ ...view, tab: detail.activeTabId })}
                tabs={[
                  {
                    id: SETTINGS_TABS.quickSetup,
                    label: 'Quick setup',
                    content: <StyleSections {...sectionProps} sections={QUICK_SETUP} />,
                  },
                  {
                    id: SETTINGS_TABS.foundation,
                    label: 'Foundation',
                    content: <StyleSections {...sectionProps} sections={FOUNDATION} />,
                  },
                  {
                    id: SETTINGS_TABS.components,
                    label: 'Components',
                    content: (
                      <ComponentSettings
                        {...sectionProps}
                        componentId={view.componentId}
                        onChange={(componentId) => setView({ ...view, componentId })}
                      />
                    ),
                  },
                  {
                    id: IMAGES_TAB,
                    label: 'Images',
                    content: (
                      <StyleImages
                        poolId={poolId}
                        styleId={styleId}
                        mode={view.mode}
                        assets={assets}
                      />
                    ),
                  },
                  {
                    id: JSON_TAB,
                    label: 'JSON',
                    content: <SavedSettings settings={opened.settings} />,
                  },
                ]}
              />
            </Container>
            <StylePreview
              draft={draft}
              mode={view.mode}
              assets={assets}
              onModeChange={(mode) => setView({ ...view, mode })}
            />
          </Grid>
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
      {isResetting && (
        <ResetStyleModal
          poolId={poolId}
          styleId={styleId}
          onDismiss={() => setIsResetting(false)}
        />
      )}
    </form>
  );
}

/** Built without a capture: the words of AWS's guide to the branding editor, with an own preview. */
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
