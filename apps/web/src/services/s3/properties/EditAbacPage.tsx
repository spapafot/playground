import { EditSwitchPage, type SwitchSetting } from '../components/EditSwitchPage';
import { propertiesApi } from './properties-api';
import { ABAC_DESCRIPTION } from './property-descriptions';

const ABAC_SETTING: SwitchSetting = {
  name: 'Bucket ABAC',
  description: ABAC_DESCRIPTION,
  fieldLabel: 'ABAC status',
  note: 'Before you enable ABAC, check the policies that use tags: they start to apply at once.',
  selectSection: (properties) => properties.abac,
  save: propertiesApi.putAbac,
};

export function EditAbacPage() {
  return <EditSwitchPage setting={ABAC_SETTING} />;
}
