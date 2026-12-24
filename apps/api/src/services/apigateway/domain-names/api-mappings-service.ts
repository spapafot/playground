import {
  CreateBasePathMappingCommand,
  DeleteBasePathMappingCommand,
  NotFoundException,
  paginateGetBasePathMappings,
  paginateGetRestApis,
  type PatchOperation,
  UpdateBasePathMappingCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateApiMappingCommand,
  DeleteApiMappingCommand,
  GetApiMappingCommand,
  GetApiMappingsCommand,
  GetApisCommand,
  UpdateApiMappingCommand,
} from '@aws-sdk/client-apigatewayv2';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { ApigatewayContext } from '../apigateway-context.js';
import {
  type ApiMapping,
  type DomainKind,
  parseDomainKey,
  ROOT_BASE_PATH,
  toHttpApiMapping,
  toRestApiMapping,
} from './domain-name-mappers.js';

export interface ApiMappingInput {
  apiId: string;
  stage: string;
  /** Empty for the root of the domain. */
  path: string;
}

type MappingTarget = Pick<ApiMappingInput, 'apiId' | 'stage'>;

/** Only what changes; the API and its stage go together. */
export type UpdateApiMappingInput = Partial<ApiMappingInput> & {
  /** The target that the dialog was opened with, to refuse a save from an older one. */
  loaded?: MappingTarget;
};

function assertTarget(input: UpdateApiMappingInput, { apiId, stage }: MappingTarget): void {
  if (input.apiId === undefined) return;
  assertLoadedState('The API and stage of the mapping', input.loaded, { apiId, stage });
}

/** Only the fields that changed; an empty base path maps the root. */
export function basePathPatches(
  current: ApiMapping,
  input: UpdateApiMappingInput,
): PatchOperation[] {
  const patches: PatchOperation[] = [];
  if (input.apiId !== undefined && input.apiId !== current.apiId) {
    patches.push({ op: 'replace', path: '/restapiId', value: input.apiId });
  }
  if (input.stage !== undefined && input.stage !== current.stage) {
    patches.push({ op: 'replace', path: '/stage', value: input.stage });
  }
  if (input.path !== undefined && input.path !== current.path) {
    patches.push({ op: 'replace', path: '/basePath', value: input.path });
  }
  return patches;
}

export function createApiMappingsService(context: ApigatewayContext) {
  async function readHttpApiNames(): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    let nextToken: string | undefined;
    do {
      const page = await context.http().send(new GetApisCommand({ NextToken: nextToken }));
      for (const api of page.Items ?? []) names.set(api.ApiId ?? '', api.Name ?? '');
      nextToken = page.NextToken;
    } while (nextToken);
    return names;
  }

  async function readRestApiNames(): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    for await (const page of paginateGetRestApis({ client: context.rest() }, {})) {
      for (const api of page.items ?? []) names.set(api.id ?? '', api.name ?? '');
    }
    return names;
  }

  async function listMappings(kind: DomainKind, key: string): Promise<ApiMapping[]> {
    const { domainName, domainNameId } = parseDomainKey(key);
    const byPath = (left: ApiMapping, right: ApiMapping) => left.path.localeCompare(right.path);
    if (kind === 'http') {
      const apiNames = await readHttpApiNames();
      const mappings: ApiMapping[] = [];
      let nextToken: string | undefined;
      do {
        const page = await context
          .http()
          .send(new GetApiMappingsCommand({ DomainName: domainName, NextToken: nextToken }));
        mappings.push(...(page.Items ?? []).map((item) => toHttpApiMapping(item, apiNames)));
        nextToken = page.NextToken;
      } while (nextToken);
      return mappings.sort(byPath);
    }
    const apiNames = await readRestApiNames();
    const mappings: ApiMapping[] = [];
    const pages = paginateGetBasePathMappings(
      { client: context.rest() },
      { domainName, domainNameId },
    );
    for await (const page of pages) {
      mappings.push(...(page.items ?? []).map((item) => toRestApiMapping(item, apiNames)));
    }
    return mappings.sort(byPath);
  }

  async function createMapping(
    kind: DomainKind,
    key: string,
    input: ApiMappingInput,
  ): Promise<void> {
    const { domainName, domainNameId } = parseDomainKey(key);
    if (kind === 'http') {
      await context.http().send(
        new CreateApiMappingCommand({
          DomainName: domainName,
          ApiId: input.apiId,
          Stage: input.stage,
          ApiMappingKey: input.path || undefined,
        }),
      );
      return;
    }
    await context.rest().send(
      new CreateBasePathMappingCommand({
        domainName,
        domainNameId,
        restApiId: input.apiId,
        stage: input.stage,
        basePath: input.path || undefined,
      }),
    );
  }

  async function updateMapping(
    kind: DomainKind,
    key: string,
    mappingId: string,
    input: UpdateApiMappingInput,
  ): Promise<void> {
    const { domainName, domainNameId } = parseDomainKey(key);
    if (kind === 'http') {
      // UpdateApiMapping asks for the API ID, also when only the path changes
      const current = await context
        .http()
        .send(new GetApiMappingCommand({ DomainName: domainName, ApiMappingId: mappingId }));
      assertTarget(input, { apiId: current.ApiId ?? '', stage: current.Stage ?? '' });
      await context.http().send(
        new UpdateApiMappingCommand({
          DomainName: domainName,
          ApiMappingId: mappingId,
          ApiId: input.apiId ?? current.ApiId,
          Stage: input.stage,
          ApiMappingKey: input.path,
        }),
      );
      return;
    }
    const current = (await listMappings(kind, key)).find((mapping) => mapping.id === mappingId);
    if (!current) {
      throw new NotFoundException({
        message: `There is no API mapping ${mappingId} any more.`,
        $metadata: { httpStatusCode: 404 },
      });
    }
    assertTarget(input, current);
    const patchOperations = basePathPatches(current, input);
    if (patchOperations.length === 0) return;
    await context.rest().send(
      new UpdateBasePathMappingCommand({
        domainName,
        domainNameId,
        basePath: mappingId,
        patchOperations,
      }),
    );
  }

  async function deleteMapping(kind: DomainKind, key: string, mappingId: string): Promise<void> {
    const { domainName, domainNameId } = parseDomainKey(key);
    if (kind === 'http') {
      await context
        .http()
        .send(new DeleteApiMappingCommand({ DomainName: domainName, ApiMappingId: mappingId }));
      return;
    }
    await context.rest().send(
      new DeleteBasePathMappingCommand({
        domainName,
        domainNameId,
        basePath: mappingId || ROOT_BASE_PATH,
      }),
    );
  }

  return { listMappings, createMapping, updateMapping, deleteMapping };
}

export type ApiMappingsService = ReturnType<typeof createApiMappingsService>;
