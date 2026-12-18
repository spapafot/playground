import { EditSwitchPage, type SwitchSetting } from '../components/EditSwitchPage';
import { propertiesApi } from './properties-api';
import { REQUESTER_PAYS_DESCRIPTION } from './property-descriptions';

const REQUESTER_PAYS_SETTING: SwitchSetting = {
  name: 'Requester pays',
  description: REQUESTER_PAYS_DESCRIPTION,
  fieldLabel: 'Requester pays',
  selectSection: (properties) => properties.requesterPays,
  save: propertiesApi.putRequesterPays,
};

export function EditRequesterPaysPage() {
  return <EditSwitchPage setting={REQUESTER_PAYS_SETTING} />;
}
