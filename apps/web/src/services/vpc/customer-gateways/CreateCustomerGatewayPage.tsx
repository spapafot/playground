import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { customerGatewayPaths } from '../vpc-paths';
import { EMPTY_CUSTOMER_GATEWAY, toCustomerGatewaySettings } from './customer-gateway-form';
import { CustomerGatewayFields } from './CustomerGatewayFields';
import { useCreateCustomerGateway } from './customer-gateways-queries';

export function CreateCustomerGatewayPage() {
  const [draft, setDraft] = useState(EMPTY_CUSTOMER_GATEWAY);
  return (
    <CreateResourceForm
      resourceType="customer gateway"
      description="A customer gateway describes your VPN device, or the software on your side of a Site-to-Site VPN connection."
      paths={customerGatewayPaths}
      namePlaceholder="my-customer-gateway-01"
      creation={useCreateCustomerGateway()}
      toSettings={() => toCustomerGatewaySettings(draft)}
      getId={(gateway) => gateway.customerGatewayId}
    >
      {(showErrors) => (
        <CustomerGatewayFields draft={draft} showErrors={showErrors} onChange={setDraft} />
      )}
    </CreateResourceForm>
  );
}
