import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { AMAZON_SIDE_ASN_ERROR, parseAmazonSideAsn } from '../components/amazon-side-asn';
import { CreateResourceForm } from '../components/CreateResourceForm';
import { virtualPrivateGatewayPaths } from '../vpc-paths';
import { useCreateVirtualPrivateGateway } from './virtual-private-gateways-queries';

const AMAZON_ASN = 'amazon';
const CUSTOM_ASN = 'custom';

export function CreateVirtualPrivateGatewayPage() {
  const [asnType, setAsnType] = useState(AMAZON_ASN);
  const [customAsn, setCustomAsn] = useState('');
  const isCustom = asnType === CUSTOM_ASN;
  const amazonSideAsn = parseAmazonSideAsn(customAsn);

  function toSettings(): { amazonSideAsn?: number } | null {
    if (!isCustom) return {};
    return amazonSideAsn === null ? null : { amazonSideAsn };
  }

  return (
    <CreateResourceForm
      resourceType="virtual private gateway"
      description="A virtual private gateway is the router on the Amazon side of a Site-to-Site VPN connection."
      paths={virtualPrivateGatewayPaths}
      namePlaceholder="my-virtual-private-gateway-01"
      creation={useCreateVirtualPrivateGateway()}
      toSettings={toSettings}
      getId={(gateway) => gateway.virtualPrivateGatewayId}
    >
      {(showErrors) => [
        <FormField key="type" label="Autonomous System Number (ASN)">
          <RadioGroup
            value={asnType}
            items={[
              { value: AMAZON_ASN, label: 'Amazon default ASN' },
              { value: CUSTOM_ASN, label: 'Custom ASN' },
            ]}
            onChange={({ detail }) => setAsnType(detail.value)}
          />
        </FormField>,
        isCustom && (
          <FormField
            key="asn"
            label="Enter custom ASN"
            description="A private ASN, from 64512 to 65534 or from 4200000000 to 4294967294."
            errorText={showErrors && amazonSideAsn === null ? AMAZON_SIDE_ASN_ERROR : undefined}
          >
            <Input
              value={customAsn}
              placeholder="64512"
              onChange={({ detail }) => setCustomAsn(detail.value)}
            />
          </FormField>
        ),
      ]}
    </CreateResourceForm>
  );
}
