import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { JsonBlock } from '../../../../../components/JsonBlock';
import { Pane } from '../../../../../components/PaneLayout';
import type { StyleSettings } from '../../applications-types';
import { SectionFields } from './SectionFields';
import { findSection, IMAGES_SECTION, JSON_SECTION, type SettingsView } from './settings-view';
import { DISPLAY_MODE_PATH, hasModeFields, QUICK_SETUP } from './style-sections';
import type { FieldContext } from './StyleFieldInput';

const JSON_INDENT = 2;
const DISPLAY_MODES = { light: 'LIGHT', dark: 'DARK' } as const;

/** Read-only: the only place that shows the settings without a field. */
function SavedSettings({ settings }: { settings: StyleSettings }) {
  return (
    <SpaceBetween size="s">
      <Box variant="p" color="text-body-secondary">
        Every setting of the saved style, with Cognito&apos;s defaults for the ones it does not set.
        Some have no field here, because the console has none for them or AWS does not use them yet.
        A save keeps them.
      </Box>
      <JsonBlock
        text={JSON.stringify(settings, null, JSON_INDENT)}
        label="Style settings as JSON"
        showCopyButton
      />
    </SpaceBetween>
  );
}

interface SettingsPaneProps extends FieldContext {
  view: SettingsView;
  showErrors: boolean;
  /** The settings that the style was opened with. */
  settings: StyleSettings;
  images: ReactNode;
  /** Hides the panel, or shows the preview where only one of them has room. */
  closeLabel: string;
  onClose: () => void;
  onOpenMenu: () => void;
  onVariantChange: (variant: string) => void;
  onReset: () => void;
}

/** The panel "Settings: <section>" beside the preview. */
export function SettingsPane({
  view,
  settings,
  images,
  closeLabel,
  onClose,
  onOpenMenu,
  onVariantChange,
  onReset,
  ...context
}: SettingsPaneProps) {
  const { mode, draft } = context;
  const section = findSection(view.section);
  const isQuickSetup = section?.id === QUICK_SETUP.id;
  const isOtherMode = draft.valueOf(DISPLAY_MODE_PATH, mode) !== DISPLAY_MODES[mode];

  return (
    <Pane
      title={`Settings: ${section?.settingsTitle ?? view.section.title}`}
      isDivided
      isPlain
      actions={
        <Button
          variant="icon"
          iconName="angle-right"
          formAction="none"
          ariaLabel={closeLabel}
          onClick={onClose}
        />
      }
    >
      <SpaceBetween size="m">
        <Button fullWidth iconName="grid-view" formAction="none" onClick={onOpenMenu}>
          View all settings
        </Button>
        {isQuickSetup && (
          <Alert type="info" header="Welcome to quick setup">
            Choose initial settings in a few categories and get started quickly. After you make your
            quick setup selections, you can configure styles and assets in more detail.
          </Alert>
        )}
        {section && isOtherMode && hasModeFields(section) && (
          <Box color="text-body-secondary">
            {`The colors are those of the ${mode} mode. "Change view" has the other mode.`}
          </Box>
        )}
        {section && (
          <SectionFields
            key={section.id}
            {...context}
            section={section}
            variant={view.variant}
            onVariantChange={onVariantChange}
          />
        )}
        {view.section.id === IMAGES_SECTION.id && images}
        {view.section.id === JSON_SECTION.id && <SavedSettings settings={settings} />}
        {isQuickSetup && (
          <Button formAction="none" onClick={onReset}>
            Reset to Cognito defaults
          </Button>
        )}
      </SpaceBetween>
    </Pane>
  );
}
