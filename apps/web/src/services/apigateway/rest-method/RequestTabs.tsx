import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { JsonBlock } from '../../../components/JsonBlock';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { functionNameFromArn } from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import type { RestIntegrationSummary, RestMethodDetail } from '../apigateway-types';
import {
  formatBoolean,
  formatRestIntegrationType,
  formatTimeout,
} from '../rest-api/rest-api-model';
import { useRestAuthorizers } from '../rest-authorizers/rest-authorizers-queries';
import { useRestVpcLinks } from '../vpc-links/vpc-links-queries';
import {
  CONTENT_HANDLING_OPTIONS,
  MAPPING_LOCATIONS,
  PASSTHROUGH_OPTIONS,
} from './integration-request-model';
import { formatAuthorizerType, REQUEST_VALIDATOR_OPTIONS } from './method-request-model';
import type { MethodKey } from './rest-method-types';

const SETTINGS_COLUMNS = 3;
const METHOD_REQUEST_PREFIX = 'method.request.';
const INTEGRATION_REQUEST_PREFIX = 'integration.request.';

interface TabProps {
  methodKey: MethodKey;
  method: RestMethodDetail;
}

interface NameValueRow {
  name: string;
  value: string;
}

function NameValueTable({
  title,
  rows,
  nameHeader,
  valueHeader,
  empty,
}: {
  title: string;
  rows: NameValueRow[];
  nameHeader: string;
  valueHeader: string;
  empty: string;
}) {
  return (
    <Table
      variant="container"
      header={
        <Header variant="h3" counter={`(${rows.length})`}>
          {title}
        </Header>
      }
      items={rows}
      trackBy="name"
      columnDefinitions={[
        { id: 'name', header: nameHeader, cell: (row) => row.name },
        { id: 'value', header: valueHeader, cell: (row) => row.value },
      ]}
      empty={<Box textAlign="center">{empty}</Box>}
    />
  );
}

function parameterRows(parameters: Record<string, boolean>, location: string): NameValueRow[] {
  const prefix = `${METHOD_REQUEST_PREFIX}${location}.`;
  return Object.entries(parameters)
    .filter(([parameter]) => parameter.startsWith(prefix))
    .map(([parameter, required]) => ({
      name: parameter.slice(prefix.length),
      value: formatBoolean(required),
    }));
}

function EditButton({ href, label }: { href: string; label: string }) {
  const navigate = useNavigate();
  return (
    <Button ariaLabel={label} onClick={() => navigate(href)}>
      Edit
    </Button>
  );
}

function useAuthorizationLabel(apiId: string, method: RestMethodDetail): string {
  const { data: authorizers } = useRestAuthorizers(apiId);
  if (method.authorizationType === 'NONE') return 'None';
  if (method.authorizationType === 'AWS_IAM') return 'AWS IAM';
  const authorizer = authorizers?.find((candidate) => candidate.id === method.authorizerId);
  if (!authorizer) return method.authorizerId ?? method.authorizationType;
  return `${authorizer.name} (${formatAuthorizerType(authorizer.type)})`;
}

export function MethodRequestTab({ methodKey, method }: TabProps) {
  const authorization = useAuthorizationLabel(methodKey.apiId, method);
  const validator =
    REQUEST_VALIDATOR_OPTIONS.find((option) => option.value === method.requestValidator)?.label ??
    'None';
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Authorization', value: authorization },
    { label: 'Request validator', value: validator },
    { label: 'API key required', value: formatBoolean(method.apiKeyRequired) },
    {
      label: 'SDK operation name',
      value: method.operationName ?? 'Generated based on method and path',
    },
  ];
  if (method.authorizationType === 'COGNITO_USER_POOLS') {
    items.push({
      label: 'Authorization scopes',
      value: method.authorizationScopes.join(', ') || EMPTY_VALUE,
    });
  }
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <EditButton
                label="Edit method request"
                href={apigatewayPaths.restEditMethodRequest(
                  methodKey.apiId,
                  methodKey.resourceId,
                  methodKey.httpMethod,
                )}
              />
            }
          >
            Method request settings
          </Header>
        }
      >
        <KeyValuePairs columns={SETTINGS_COLUMNS} items={items} />
      </Container>
      <NameValueTable
        title="URL query string parameters"
        rows={parameterRows(method.requestParameters, 'querystring')}
        nameHeader="Name"
        valueHeader="Required"
        empty="No query string parameters"
      />
      <NameValueTable
        title="HTTP request headers"
        rows={parameterRows(method.requestParameters, 'header')}
        nameHeader="Name"
        valueHeader="Required"
        empty="No request headers"
      />
      <NameValueTable
        title="Request body"
        rows={Object.entries(method.requestModels).map(([name, value]) => ({ name, value }))}
        nameHeader="Content type"
        valueHeader="Model"
        empty="No request body models"
      />
    </SpaceBetween>
  );
}

function LambdaFunctionLink({ functionArn }: { functionArn: string }) {
  return (
    <RouterLink href={apigatewayPaths.lambdaFunction(functionNameFromArn(functionArn))}>
      {functionArn}
    </RouterLink>
  );
}

function VpcLinkName({ vpcLinkId }: { vpcLinkId: string | null }) {
  const { data: links } = useRestVpcLinks();
  if (!vpcLinkId) return <>{EMPTY_VALUE}</>;
  const link = links?.find((candidate) => candidate.id === vpcLinkId);
  return <>{link ? `${link.name} (${vpcLinkId})` : vpcLinkId}</>;
}

function integrationItems(integration: RestIntegrationSummary): KeyValuePairsProps.Item[] {
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Integration type', value: formatRestIntegrationType(integration) },
  ];
  switch (integration.kind) {
    case 'lambda':
      items.push(
        { label: 'Lambda proxy integration', value: formatBoolean(integration.proxy) },
        {
          label: 'Lambda function',
          value: integration.functionArn ? (
            <LambdaFunctionLink functionArn={integration.functionArn} />
          ) : (
            EMPTY_VALUE
          ),
        },
      );
      break;
    case 'http':
    case 'vpc-link':
      items.push(
        {
          label: integration.kind === 'http' ? 'HTTP proxy integration' : 'VPC proxy integration',
          value: formatBoolean(integration.proxy),
        },
        { label: 'HTTP method', value: integration.httpMethod ?? EMPTY_VALUE },
        { label: 'Endpoint URL', value: integration.uri ?? EMPTY_VALUE },
      );
      if (integration.kind === 'vpc-link') {
        items.push({
          label: 'VPC link',
          value: <VpcLinkName vpcLinkId={integration.connectionId} />,
        });
      }
      break;
    case 'aws':
      items.push(
        { label: 'HTTP method', value: integration.httpMethod ?? EMPTY_VALUE },
        { label: 'URI', value: integration.uri ?? EMPTY_VALUE },
        { label: 'Execution role', value: integration.credentials ?? EMPTY_VALUE },
      );
      break;
    case 'other':
      items.push({ label: 'URI', value: integration.uri ?? EMPTY_VALUE });
      break;
    default:
      break;
  }
  items.push({ label: 'Timeout', value: formatTimeout(integration.timeoutInMillis) });
  if (!integration.proxy) {
    items.push(
      {
        label: 'Request body passthrough',
        value:
          PASSTHROUGH_OPTIONS.find((option) => option.value === integration.passthroughBehavior)
            ?.label ?? EMPTY_VALUE,
      },
      {
        label: 'Content handling',
        value:
          CONTENT_HANDLING_OPTIONS.find(
            (option) => option.value === (integration.contentHandling ?? 'PASSTHROUGH'),
          )?.label ?? EMPTY_VALUE,
      },
    );
  }
  return items;
}

export function IntegrationRequestTab({ methodKey, method }: TabProps) {
  const { integration } = method;
  const editHref = apigatewayPaths.restEditIntegrationRequest(
    methodKey.apiId,
    methodKey.resourceId,
    methodKey.httpMethod,
  );
  if (!integration) {
    return (
      <Container
        header={
          <Header
            variant="h2"
            actions={<EditButton label="Edit integration request" href={editHref} />}
          >
            Integration request settings
          </Header>
        }
      >
        <Box>No integration is set up for this method. Choose Edit to add one.</Box>
      </Container>
    );
  }
  const templates = Object.entries(integration.requestTemplates);
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={<EditButton label="Edit integration request" href={editHref} />}
          >
            Integration request settings
          </Header>
        }
      >
        <KeyValuePairs columns={SETTINGS_COLUMNS} items={integrationItems(integration)} />
      </Container>
      {MAPPING_LOCATIONS.map(({ location, title }) => {
        const prefix = `${INTEGRATION_REQUEST_PREFIX}${location}.`;
        return (
          <NameValueTable
            key={location}
            title={title}
            rows={Object.entries(integration.requestParameters)
              .filter(([parameter]) => parameter.startsWith(prefix))
              .map(([parameter, value]) => ({ name: parameter.slice(prefix.length), value }))}
            nameHeader="Name"
            valueHeader="Mapped from"
            empty="No parameters"
          />
        );
      })}
      {!integration.proxy && (
        <Container
          header={
            <Header variant="h3" counter={`(${templates.length})`}>
              Mapping templates
            </Header>
          }
        >
          {templates.length === 0 ? (
            <Box>No mapping templates</Box>
          ) : (
            <SpaceBetween size="m">
              {templates.map(([contentType, template]) => (
                <SpaceBetween key={contentType} size="xs">
                  <Box variant="awsui-key-label">{contentType}</Box>
                  <JsonBlock text={template} label={`Mapping template ${contentType}`} />
                </SpaceBetween>
              ))}
            </SpaceBetween>
          )}
        </Container>
      )}
    </SpaceBetween>
  );
}
