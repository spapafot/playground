import {
  ServiceRoleField as SharedServiceRoleField,
  type ServiceRoleFieldProps,
} from '../../../components/ServiceRoleField';
import { AGENTCORE_SERVICE_ID, AGENTCORE_SERVICE_PRINCIPAL } from '../agentcore-api';

/** The shared service role field for AgentCore: roles AgentCore can assume are listed first. */
export function ServiceRoleField(
  props: Omit<ServiceRoleFieldProps, 'serviceId' | 'servicePrincipal'>,
) {
  return (
    <SharedServiceRoleField
      {...props}
      serviceId={AGENTCORE_SERVICE_ID}
      servicePrincipal={AGENTCORE_SERVICE_PRINCIPAL}
    />
  );
}
