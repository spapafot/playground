import { EditSwitchPage, type SwitchSetting } from '../components/EditSwitchPage';
import { propertiesApi } from './properties-api';
import { TRANSFER_ACCELERATION_DESCRIPTION } from './property-descriptions';

const TRANSFER_ACCELERATION_SETTING: SwitchSetting = {
  name: 'Transfer acceleration',
  description: TRANSFER_ACCELERATION_DESCRIPTION,
  fieldLabel: 'Transfer acceleration',
  selectSection: (properties) => properties.transferAcceleration,
  save: propertiesApi.putTransferAcceleration,
};

export function EditTransferAccelerationPage() {
  return <EditSwitchPage setting={TRANSFER_ACCELERATION_SETTING} />;
}
