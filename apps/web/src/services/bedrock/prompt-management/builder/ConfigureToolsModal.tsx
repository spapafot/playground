import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import { JsonEditor } from '../../../../components/JsonEditor';
import type { ToolConfiguration } from '../../catalog/catalog-types';
import { exampleToolsText, parseToolConfiguration, toolConfigurationText } from '../prompt-tools';

const EDITOR_HEIGHT_PX = 420;

interface ConfigureToolsModalProps {
  toolConfiguration: ToolConfiguration;
  onSave: (toolConfiguration: ToolConfiguration) => void;
  onDismiss: () => void;
}

/**
 * The tools of a prompt as JSON. A page of its own in the console, a dialog here, so that the
 * builder keeps what was typed. "Save draft" of the builder stores the tools.
 */
export function ConfigureToolsModal({
  toolConfiguration,
  onSave,
  onDismiss,
}: ConfigureToolsModalProps) {
  const [text, setText] = useState(() => toolConfigurationText(toolConfiguration));
  // The error stays hidden until the first "Save", then follows every edit
  const [isChecked, setIsChecked] = useState(false);
  const parsed = parseToolConfiguration(text, toolConfiguration);

  function save(): void {
    setIsChecked(true);
    if (parsed.toolConfiguration) onSave(parsed.toolConfiguration);
  }

  return (
    <FormModal
      header="Configure Tools"
      size="max"
      saveLabel="Save"
      saving={false}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Header
          variant="h2"
          description="Provide JSON code with one or more tool configuration."
          actions={
            <Button
              formAction="none"
              disabled={text.trim() !== ''}
              onClick={() => setText(exampleToolsText())}
            >
              Add an example
            </Button>
          }
        >
          Tools settings
        </Header>
        <JsonEditor
          value={text}
          height={EDITOR_HEIGHT_PX}
          ariaLabel="Tools settings"
          errorText={isChecked ? parsed.error : undefined}
          onChange={setText}
        />
      </SpaceBetween>
    </FormModal>
  );
}
