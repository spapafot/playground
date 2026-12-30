import {
  CreateHealthCheckSourceCommand,
  DeleteHealthCheckSourceCommand,
  type HealthCheckSource,
  ListHealthCheckSourcesCommand,
  type Route53Client,
} from '@aws-sdk/client-route-53';
import { randomUUID } from 'node:crypto';
import { withReason } from '../route53-errors.js';
import type { TagsService } from '../tags/tags-service.js';

const NAME_TAG = 'Name';

export interface SourceSubnet {
  subnetId: string;
  availabilityZoneId: string;
  securityGroupIds: string[];
}

export interface HealthCheckSourceDto {
  id: string;
  /** From the tag "Name". */
  name: string | null;
  /** CREATE_PENDING, CREATE_IN_PROGRESS, CREATE_COMPLETED, DELETE_PENDING and others. */
  status: string;
  statusReason: string | null;
  vpcId: string;
  subnets: SourceSubnet[];
}

export type CreateHealthCheckSourceInput = Pick<HealthCheckSourceDto, 'name' | 'vpcId' | 'subnets'>;

function toHealthCheckSource(
  source: HealthCheckSource,
  tags: Readonly<Record<string, string>> | undefined,
): HealthCheckSourceDto {
  const config = source.HealthCheckSourceConfig;
  return {
    id: source.HealthCheckSourceId ?? '',
    name: tags?.[NAME_TAG] || null,
    status: source.HealthCheckSourceStatus ?? '',
    statusReason: source.StatusReason || source.StatusReasonCode || null,
    vpcId: config?.VpcId ?? '',
    subnets: (config?.SubnetConfigurationList ?? []).map((subnet) => ({
      subnetId: subnet.SubnetId ?? '',
      availabilityZoneId: subnet.AvailabilityZoneId ?? '',
      securityGroupIds: subnet.SecurityGroupIdList ?? [],
    })),
  };
}

export function createHealthCheckSourcesService(
  getClient: () => Route53Client,
  tags: Pick<TagsService, 'readTagsOf'>,
) {
  async function listSources(): Promise<HealthCheckSourceDto[]> {
    const sources: HealthCheckSource[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new ListHealthCheckSourcesCommand({ NextToken: nextToken }),
      );
      sources.push(...(page.HealthCheckSources ?? []));
      nextToken = page.NextToken;
    } while (nextToken);
    const tagsById = await tags.readTagsOf(
      'healthchecksource',
      sources.map((source) => source.HealthCheckSourceId ?? ''),
    );
    return sources.map((source) =>
      toHealthCheckSource(source, tagsById.get(source.HealthCheckSourceId ?? '')),
    );
  }

  async function createSource({
    name,
    vpcId,
    subnets,
  }: CreateHealthCheckSourceInput): Promise<HealthCheckSourceDto> {
    const { HealthCheckSourceId, HealthCheckSourceStatus } = await withReason(
      getClient().send(
        new CreateHealthCheckSourceCommand({
          CallerReference: randomUUID(),
          Tags: name === null ? undefined : [{ Key: NAME_TAG, Value: name }],
          HealthCheckSourceConfig: {
            VpcId: vpcId,
            SubnetConfigurationList: subnets.map((subnet) => ({
              SubnetId: subnet.subnetId,
              AvailabilityZoneId: subnet.availabilityZoneId,
              SecurityGroupIdList: subnet.securityGroupIds,
            })),
          },
        }),
      ),
    );
    return {
      id: HealthCheckSourceId ?? '',
      name,
      status: HealthCheckSourceStatus ?? '',
      statusReason: null,
      vpcId,
      subnets,
    };
  }

  async function deleteSource(id: string): Promise<void> {
    await withReason(
      getClient().send(new DeleteHealthCheckSourceCommand({ HealthCheckSourceId: id })),
    );
  }

  return { listSources, createSource, deleteSource };
}

export type HealthCheckSourcesService = ReturnType<typeof createHealthCheckSourcesService>;
