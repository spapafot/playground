import {
  ServiceRoleField as SharedServiceRoleField,
  type ServiceRoleFieldProps,
} from '../../../components/ServiceRoleField';
import { BEDROCK_SERVICE_ID, BEDROCK_SERVICE_PRINCIPAL } from './bedrock-service-ids';

/** The shared service role field for Bedrock: roles Bedrock can assume are listed first. */
export function ServiceRoleField(
  props: Omit<ServiceRoleFieldProps, 'serviceId' | 'servicePrincipal'>,
) {
  return (
    <SharedServiceRoleField
      {...props}
      serviceId={BEDROCK_SERVICE_ID}
      servicePrincipal={BEDROCK_SERVICE_PRINCIPAL}
    />
  );
}
