import {
  type HealthCheck,
  paginateListHealthChecks,
  type Route53Client,
} from '@aws-sdk/client-route-53';
import type { TagsService } from '../tags/tags-service.js';
import { type HealthCheckDto, toHealthCheck } from './health-check-mappers.js';

const TAG_TYPE = 'healthcheck';

export function createHealthChecksService(getClient: () => Route53Client, tags: TagsService) {
  async function listHealthChecks(): Promise<HealthCheckDto[]> {
    const checks: HealthCheck[] = [];
    for await (const page of paginateListHealthChecks({ client: getClient() }, {})) {
      checks.push(...(page.HealthChecks ?? []));
    }
    const tagsById = await tags.readTagsOf(
      TAG_TYPE,
      checks.map((check) => check.Id ?? ''),
    );
    return checks.map((check) => toHealthCheck(check, tagsById.get(check.Id ?? '')));
  }

  return { listHealthChecks };
}

export type HealthChecksService = ReturnType<typeof createHealthChecksService>;
