import {
  CreateHealthCheckCommand,
  DeleteHealthCheckCommand,
  GetHealthCheckCommand,
  type HealthCheck,
  paginateListHealthChecks,
  type Route53Client,
  UpdateHealthCheckCommand,
} from '@aws-sdk/client-route-53';
import { randomUUID } from 'node:crypto';
import { mergeEdit } from '../../shared/merge-edit.js';
import { withRollback } from '../../shared/with-rollback.js';
import { assertExactFields } from '../exact-fields.js';
import { withReason } from '../route53-errors.js';
import type { TagsService } from '../tags/tags-service.js';
import { isEmptyChange, toHealthCheckConfig, toSettingsChange } from './health-check-config.js';
import {
  type HealthCheckDto,
  type HealthCheckSettings,
  toHealthCheck,
} from './health-check-mappers.js';

const TAG_TYPE = 'healthcheck';
const NAME_TAG = 'Name';

/** A name is the tag "Name", null for none. */
export interface NamedSettings {
  name: string | null;
  settings: HealthCheckSettings;
}

export interface CreateHealthCheckInput {
  settings: HealthCheckSettings;
  tags: Record<string, string>;
}

export interface HealthCheckEdit extends NamedSettings {
  loaded: NamedSettings;
}

function toNameTags(name: string | null): Record<string, string> {
  return name === null ? {} : { [NAME_TAG]: name };
}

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

  async function getHealthCheck(id: string): Promise<HealthCheckDto> {
    const [{ HealthCheck: check }, checkTags] = await Promise.all([
      getClient().send(new GetHealthCheckCommand({ HealthCheckId: id })),
      tags.readTags(TAG_TYPE, id),
    ]);
    return toHealthCheck(check as HealthCheck, checkTags);
  }

  async function deleteHealthCheck(id: string): Promise<void> {
    await withReason(getClient().send(new DeleteHealthCheckCommand({ HealthCheckId: id })));
  }

  async function createHealthCheck(input: CreateHealthCheckInput): Promise<HealthCheckDto> {
    return withRollback(async (onFailure) => {
      const { HealthCheck: check } = await withReason(
        getClient().send(
          new CreateHealthCheckCommand({
            CallerReference: randomUUID(),
            HealthCheckConfig: toHealthCheckConfig(input.settings),
          }),
        ),
      );
      const id = check?.Id ?? '';
      onFailure(() => deleteHealthCheck(id));
      if (Object.keys(input.tags).length > 0) {
        await tags.saveTags(TAG_TYPE, id, { tags: input.tags, loaded: {} });
      }
      return toHealthCheck(check as HealthCheck, input.tags);
    });
  }

  /**
   * Saves what the user changed on top of a fresh read. The version makes Route 53 refuse the save
   * when somebody else changes the health check between the read and the save.
   */
  async function updateHealthCheck(id: string, edit: HealthCheckEdit): Promise<void> {
    const { id: healthCheckId, name, version, ...current } = await getHealthCheck(id);
    const subject = `The health check ${name ?? healthCheckId}`;
    const settings = { current, edited: edit.settings, loaded: edit.loaded.settings };
    assertExactFields<HealthCheckSettings>(subject, settings, ['searchString']);
    const next = mergeEdit<HealthCheckSettings>(subject, settings, {
      units: [
        ['ipAddress', 'domainName', 'port', 'path'],
        ['childHealthCheckIds', 'healthThreshold'],
        'failureThreshold',
        'regions',
        'alarm',
        'insufficientDataStatus',
        'healthCheckSourceId',
      ],
    });
    const change = toSettingsChange(current, next);
    await withRollback(async (onFailure) => {
      if (edit.name !== edit.loaded.name) {
        const [before, after] = [toNameTags(edit.loaded.name), toNameTags(edit.name)];
        await tags.saveTags(TAG_TYPE, healthCheckId, { tags: after, loaded: before });
        onFailure(() =>
          tags.saveTags(TAG_TYPE, healthCheckId, {
            tags: toNameTags(name),
            loaded: toNameTags(edit.name),
          }),
        );
      }
      if (isEmptyChange(change)) return;
      await withReason(
        getClient().send(
          new UpdateHealthCheckCommand({
            HealthCheckId: healthCheckId,
            HealthCheckVersion: version,
            ...change,
          }),
        ),
      );
    });
  }

  /** Inverts or disables without the version: it sets a value and depends on no other setting. */
  async function setSwitches(
    id: string,
    { isInverted, isDisabled }: Partial<Pick<HealthCheckSettings, 'isInverted' | 'isDisabled'>>,
  ): Promise<void> {
    await withReason(
      getClient().send(
        new UpdateHealthCheckCommand({
          HealthCheckId: id,
          Inverted: isInverted,
          Disabled: isDisabled,
        }),
      ),
    );
  }

  return {
    listHealthChecks,
    getHealthCheck,
    createHealthCheck,
    updateHealthCheck,
    setSwitches,
    deleteHealthCheck,
  };
}

export type HealthChecksService = ReturnType<typeof createHealthChecksService>;
