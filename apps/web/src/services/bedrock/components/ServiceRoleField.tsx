import {
  ServiceRoleField as SharedServiceRoleField,
  type ServiceRoleFieldProps,
} from '../../../components/ServiceRoleField';
import { BEDROCK_SERVICE_PRINCIPAL } from './s3-location';

/** The shared service role field for Bedrock: roles Bedrock can assume are listed first. */
export function ServiceRoleField(
  props: Omit<ServiceRoleFieldProps, 'serviceId' | 'servicePrincipal'>,
) {
  return (
    <SharedServiceRoleField
      {...props}
      serviceId="bedrock"
      servicePrincipal={BEDROCK_SERVICE_PRINCIPAL}
    />
  );
}
