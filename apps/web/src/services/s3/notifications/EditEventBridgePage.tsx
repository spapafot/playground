import { EditSwitchPage, type SwitchSetting } from '../components/EditSwitchPage';
import { propertiesApi } from '../properties/properties-api';
import {
  EVENTBRIDGE_DESCRIPTION,
  EVENTBRIDGE_FIELD_LABEL,
} from '../properties/property-descriptions';
import { mapSection } from '../s3-types';

const EVENTBRIDGE_SETTING: SwitchSetting = {
  name: 'Amazon EventBridge',
  description: EVENTBRIDGE_DESCRIPTION,
  fieldLabel: EVENTBRIDGE_FIELD_LABEL,
  disableOption: { label: 'Off' },
  enableOption: {
    label: 'On',
    description: 'Every event goes to the default event bus, where a rule has to pick it up.',
  },
  selectSection: (properties) =>
    mapSection(properties.notifications, ({ eventBridgeEnabled }) => ({
      enabled: eventBridgeEnabled,
    })),
  save: propertiesApi.putEventBridge,
};

export function EditEventBridgePage() {
  return <EditSwitchPage setting={EVENTBRIDGE_SETTING} />;
}
