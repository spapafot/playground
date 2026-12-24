import ExpandableSection from '@cloudscape-design/components/expandable-section';

import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { JsonBlock } from '../../../components/JsonBlock';
import { indentJson } from '../../../utils/json';

interface ChangedSettingAlertProps {
  /** Starts the title, for example "The lifecycle rule". */
  setting: string;
  /** Whether the setting was deleted, so that the next save stores it again. */
  isDeleted?: boolean;
  /** What is stored now, for a setting that is edited as JSON. */
  storedJson?: string | null;
}

/** Says that a save was refused because the setting was changed elsewhere, and what comes next. */
export function ChangedSettingAlert({
  setting,
  isDeleted = false,
  storedJson,
}: ChangedSettingAlertProps) {
  return (
    <ChangedElsewhereAlert setting={setting}>
      {isDeleted
        ? 'It was deleted. Saving again stores yours.'
        : 'Saving again replaces what is stored now with your settings.'}
      {storedJson && (
        <ExpandableSection headerText="Stored configuration">
          <JsonBlock text={indentJson(storedJson)} label="Stored configuration" />
        </ExpandableSection>
      )}
    </ChangedElsewhereAlert>
  );
}
