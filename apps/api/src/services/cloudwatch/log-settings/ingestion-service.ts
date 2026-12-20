import {
  DeleteSyslogConfigurationCommand,
  ListSyslogConfigurationsCommand,
  PutBearerTokenAuthenticationCommand,
  PutSyslogConfigurationCommand,
  type SyslogConfiguration as SdkSyslogConfiguration,
} from '@aws-sdk/client-cloudwatch-logs';
import { paginateDescribeVpcEndpoints, type VpcEndpoint } from '@aws-sdk/client-ec2';
import { notFoundError } from '../cloudwatch-errors.js';
import { type LogSettingsClients, describeLogGroup, toIsoTime } from './log-settings-clients.js';

export interface SyslogConfiguration {
  vpcEndpointId: string;
  /** "VPCE": syslog arrives through a VPC endpoint. */
  sourceType: string;
  createdAt: string | null;
}

export interface VpcEndpointSummary {
  id: string;
  /** The value of the endpoint's Name tag, if any. */
  name: string | null;
  serviceName: string;
  type: string;
  vpcId: string;
  state: string;
}

const NAME_TAG = 'Name';

export function toSyslogConfiguration(configuration: SdkSyslogConfiguration): SyslogConfiguration {
  return {
    vpcEndpointId: configuration.vpcEndpointId ?? '',
    sourceType: configuration.sourceType ?? '',
    createdAt: toIsoTime(configuration.createdAt),
  };
}

export function toVpcEndpointSummary(endpoint: VpcEndpoint): VpcEndpointSummary {
  return {
    id: endpoint.VpcEndpointId ?? '',
    name: endpoint.Tags?.find((tag) => tag.Key === NAME_TAG)?.Value ?? null,
    serviceName: endpoint.ServiceName ?? '',
    type: endpoint.VpcEndpointType ?? '',
    vpcId: endpoint.VpcId ?? '',
    state: endpoint.State ?? '',
  };
}

/** How logs reach a group from outside the SDK: HTTP with a bearer token, and syslog. */
export function createIngestionService(clients: LogSettingsClients) {
  async function setBearerTokenAuthentication(
    logGroupName: string,
    enabled: boolean,
  ): Promise<void> {
    await describeLogGroup(clients.logs(), logGroupName);
    await clients.logs().send(
      new PutBearerTokenAuthenticationCommand({
        logGroupIdentifier: logGroupName,
        bearerTokenAuthenticationEnabled: enabled,
      }),
    );
  }

  async function listSyslogConfigurations(logGroupName: string): Promise<SyslogConfiguration[]> {
    const group = await describeLogGroup(clients.logs(), logGroupName);
    const response = await clients
      .logs()
      .send(new ListSyslogConfigurationsCommand({ logGroupIdentifier: group.logGroupArn }));
    return (response.syslogConfigurations ?? []).map(toSyslogConfiguration);
  }

  /** The service checks that the endpoint exists in the account; a second put changes nothing. */
  async function addSyslogConfiguration(logGroupName: string, vpcEndpointId: string) {
    await describeLogGroup(clients.logs(), logGroupName);
    await clients
      .logs()
      .send(new PutSyslogConfigurationCommand({ logGroupIdentifier: logGroupName, vpcEndpointId }));
  }

  async function removeSyslogConfiguration(logGroupName: string, vpcEndpointId: string) {
    const configurations = await listSyslogConfigurations(logGroupName);
    if (!configurations.some((configuration) => configuration.vpcEndpointId === vpcEndpointId)) {
      throw notFoundError(
        `The log group ${logGroupName} has no syslog ingestion through ${vpcEndpointId}.`,
      );
    }
    await clients
      .logs()
      .send(
        new DeleteSyslogConfigurationCommand({ logGroupIdentifier: logGroupName, vpcEndpointId }),
      );
  }

  async function listVpcEndpoints(): Promise<VpcEndpointSummary[]> {
    const endpoints: VpcEndpointSummary[] = [];
    const pages = paginateDescribeVpcEndpoints(
      { client: clients.ec2(), stopOnSameToken: true },
      {},
    );
    for await (const page of pages) {
      endpoints.push(...(page.VpcEndpoints ?? []).map(toVpcEndpointSummary));
    }
    return endpoints;
  }

  return {
    setBearerTokenAuthentication,
    listSyslogConfigurations,
    addSyslogConfiguration,
    removeSyslogConfiguration,
    listVpcEndpoints,
  };
}

export type IngestionService = ReturnType<typeof createIngestionService>;
