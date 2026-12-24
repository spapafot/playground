import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { formatEndpointType } from './endpoint-format';
import type { EndpointService } from './endpoints-api';
import { useVerifyEndpointService } from './endpoints-queries';

const UNKNOWN_SERVICE_CODE = 'InvalidServiceName';

interface OtherServiceContainerProps {
  service: EndpointService | null;
  /** The name the field starts with. It is verified like a typed one. */
  initialServiceName: string;
  errorText?: string;
  onChange: (service: EndpointService | null) => void;
}

/** "Service settings": an endpoint service that is known by its name, checked before use. */
export function OtherServiceContainer({
  service,
  initialServiceName,
  errorText,
  onChange,
}: OtherServiceContainerProps) {
  const verification = useVerifyEndpointService();
  const [serviceName, setServiceName] = useState(service?.serviceName ?? initialServiceName);
  const [nameError, setNameError] = useState<string>();

  function verify(): void {
    const name = serviceName.trim();
    onChange(null);
    if (!name) {
      setNameError('Enter a service name.');
      return;
    }
    setNameError(undefined);
    verification.mutate(name, {
      onSuccess: ([found]) => {
        if (found) onChange(found);
        else setNameError('No endpoint service has this name.');
      },
      onError: (error) =>
        setNameError(
          error.code === UNKNOWN_SERVICE_CODE
            ? 'No endpoint service has this name.'
            : error.message,
        ),
    });
  }

  return (
    <Container header={<Header variant="h2">Service settings</Header>}>
      <FormField
        label="Service name"
        description="The name of an endpoint service that uses a Network Load Balancer or a Gateway Load Balancer."
        errorText={nameError ?? errorText}
        secondaryControl={
          <Button formAction="none" loading={verification.isPending} onClick={verify}>
            Verify service
          </Button>
        }
      >
        <SpaceBetween size="xs">
          <Input
            value={serviceName}
            ariaLabel="Service name"
            placeholder="com.amazonaws.vpce.us-east-1.vpce-svc-0123456789abcdef0"
            onChange={({ detail }) => {
              setServiceName(detail.value);
              setNameError(undefined);
              onChange(null);
            }}
          />
          {service && (
            <StatusIndicator type="success">
              {`Service name verified. Type: ${formatEndpointType(service.serviceType)}`}
            </StatusIndicator>
          )}
        </SpaceBetween>
      </FormField>
    </Container>
  );
}
