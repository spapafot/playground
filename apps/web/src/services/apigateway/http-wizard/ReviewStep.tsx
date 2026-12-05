import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '../../../config';
import { DEFAULT_ROUTE_PATH, formatIpAddressType, formatRouteKey } from '../apigateway-format';
import { type HttpApiWizardValues, integrationSummary, STEP_INDEX } from './http-wizard-model';

function ValueList({ items }: { items: string[] }) {
  if (items.length === 0) return <Box>{EMPTY_VALUE}</Box>;
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function ReviewSection({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button formAction="none" ariaLabel={`Edit ${title}`} onClick={onEdit}>
              Edit
            </Button>
          }
        >
          {title}
        </Header>
      }
    >
      {children}
    </Container>
  );
}

interface ReviewStepProps {
  values: HttpApiWizardValues;
  onEdit: (stepIndex: number) => void;
}

export function ReviewStep({ values, onEdit }: ReviewStepProps) {
  const integrationsByKey = new Map(
    values.integrations.map((integration) => [integration.key, integration]),
  );
  const routeLines = values.routes.map((route) => {
    const path = route.path.trim();
    const routeKey = formatRouteKey(path === DEFAULT_ROUTE_PATH ? null : route.method, path);
    const integration = route.integrationKey
      ? integrationsByKey.get(route.integrationKey)
      : undefined;
    return integration ? `${routeKey} → ${integrationSummary(integration)}` : routeKey;
  });
  const stageLines = values.stages.map(
    (stage) => `${stage.name.trim()} (Auto-deploy: ${stage.autoDeploy ? 'enabled' : 'disabled'})`,
  );

  return (
    <SpaceBetween size="l">
      <ReviewSection title="API name and integrations" onEdit={() => onEdit(STEP_INDEX.configure)}>
        <SpaceBetween size="l">
          <ColumnLayout columns={2}>
            <div>
              <Box variant="awsui-key-label">API name</Box>
              <div>{values.name.trim() || EMPTY_VALUE}</div>
            </div>
            <div>
              <Box variant="awsui-key-label">IP address type</Box>
              <div>{formatIpAddressType(values.ipAddressType)}</div>
            </div>
          </ColumnLayout>
          <div>
            <Box variant="awsui-key-label">Integrations</Box>
            <ValueList items={values.integrations.map(integrationSummary)} />
          </div>
        </SpaceBetween>
      </ReviewSection>
      <ReviewSection title="Routes" onEdit={() => onEdit(STEP_INDEX.routes)}>
        <SpaceBetween size="s">
          <Header variant="h3">Routes</Header>
          <ValueList items={routeLines} />
        </SpaceBetween>
      </ReviewSection>
      <ReviewSection title="Stages" onEdit={() => onEdit(STEP_INDEX.stages)}>
        <SpaceBetween size="s">
          <Header variant="h3">Stages</Header>
          <ValueList items={stageLines} />
        </SpaceBetween>
      </ReviewSection>
    </SpaceBetween>
  );
}
