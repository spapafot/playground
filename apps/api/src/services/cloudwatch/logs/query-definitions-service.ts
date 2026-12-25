import {
  type CloudWatchLogsClient,
  DeleteQueryDefinitionCommand,
  DescribeQueryDefinitionsCommand,
  PutQueryDefinitionCommand,
  type QueryDefinition,
} from '@aws-sdk/client-cloudwatch-logs';
import { mergeEdit } from '../../shared/merge-edit.js';
import { alreadyExistsError, notFoundError } from '../cloudwatch-errors.js';

/** The most saved queries one list answers; DescribeQueryDefinitions pages hold up to 1000. */
export const MAX_LISTED_QUERY_DEFINITIONS = 1000;
const DESCRIBE_PAGE_SIZE = 1000;
/** The log groups that one query can search. */
export const MAX_QUERY_LOG_GROUPS = 50;
// The emulator refuses a second query of one name with an InvalidParameterException
const NAME_TAKEN_MESSAGE = /already exists/i;

/** A saved query ("query definition"). Slashes in the name put it in folders. */
export interface SavedQuery {
  id: string;
  name: string;
  queryString: string;
  logGroupNames: string[];
  lastModified: string | null;
}

export interface SaveQueryInput {
  name: string;
  queryString: string;
  logGroupNames: string[];
}

export function toSavedQuery(definition: QueryDefinition): SavedQuery {
  return {
    id: definition.queryDefinitionId ?? '',
    name: definition.name ?? '',
    queryString: definition.queryString ?? '',
    logGroupNames: definition.logGroupNames ?? [],
    lastModified:
      definition.lastModified === undefined
        ? null
        : new Date(definition.lastModified).toISOString(),
  };
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : '';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '';
}

function byName(first: SavedQuery, second: SavedQuery): number {
  return first.name.localeCompare(second.name);
}

export function createQueryDefinitionsService(getClient: () => CloudWatchLogsClient) {
  async function listDefinitions(maxCount = Infinity): Promise<QueryDefinition[]> {
    const definitions: QueryDefinition[] = [];
    let nextToken: string | undefined;
    let sentToken: string | undefined;
    do {
      sentToken = nextToken;
      const response = await getClient().send(
        new DescribeQueryDefinitionsCommand({ maxResults: DESCRIBE_PAGE_SIZE, nextToken }),
      );
      definitions.push(...(response.queryDefinitions ?? []));
      nextToken = response.nextToken;
      // A server that answers the token it was sent would otherwise loop forever
    } while (nextToken && nextToken !== sentToken && definitions.length < maxCount);
    return definitions;
  }

  async function listSavedQueries(): Promise<SavedQuery[]> {
    const definitions = await listDefinitions(MAX_LISTED_QUERY_DEFINITIONS);
    return definitions.slice(0, MAX_LISTED_QUERY_DEFINITIONS).map(toSavedQuery).sort(byName);
  }

  /**
   * PutQueryDefinition creates without an ID and replaces every field of the ID it is given, so
   * an update passes the `stored` definition: its language and parameters are not in the console.
   */
  async function putQueryDefinition(
    input: SaveQueryInput,
    stored?: QueryDefinition,
  ): Promise<string> {
    const id = stored?.queryDefinitionId;
    try {
      const response = await getClient().send(
        new PutQueryDefinitionCommand({
          queryDefinitionId: id,
          name: input.name,
          queryString: input.queryString,
          logGroupNames: input.logGroupNames,
          queryLanguage: stored?.queryLanguage,
          parameters: stored?.parameters,
        }),
      );
      return response.queryDefinitionId ?? id ?? '';
    } catch (error) {
      if (NAME_TAKEN_MESSAGE.test(errorMessage(error))) {
        throw alreadyExistsError(`A saved query named ${input.name} already exists.`);
      }
      if (id && errorName(error) === 'ResourceNotFoundException') {
        throw notFoundError(`The saved query ${id} does not exist.`);
      }
      throw error;
    }
  }

  async function createSavedQuery(input: SaveQueryInput): Promise<SavedQuery> {
    const id = await putQueryDefinition(input);
    return { id, ...input, lastModified: new Date().toISOString() };
  }

  /** Saves what changed since `loaded`, the query as it was opened, on top of the stored one. */
  async function updateSavedQuery(
    id: string,
    edited: SaveQueryInput,
    loaded?: SaveQueryInput,
  ): Promise<void> {
    const stored = (await listDefinitions()).find(
      (definition) => definition.queryDefinitionId === id,
    );
    if (!stored) throw notFoundError(`The saved query ${id} does not exist.`);
    const { name, queryString, logGroupNames } = toSavedQuery(stored);
    const current = { name, queryString, logGroupNames };
    const input = mergeEdit(
      `The query ${name}`,
      { current, edited, loaded },
      { units: ['queryString'], lists: { logGroupNames: { most: MAX_QUERY_LOG_GROUPS } } },
    );
    await putQueryDefinition(input, stored);
  }

  async function deleteSavedQuery(id: string): Promise<void> {
    try {
      await getClient().send(new DeleteQueryDefinitionCommand({ queryDefinitionId: id }));
    } catch (error) {
      // The emulator answers a missing ID with a 400 ResourceNotFoundException
      if (errorName(error) === 'ResourceNotFoundException') {
        throw notFoundError(`The saved query ${id} does not exist.`);
      }
      throw error;
    }
  }

  return { listSavedQueries, createSavedQuery, updateSavedQuery, deleteSavedQuery };
}

export type QueryDefinitionsService = ReturnType<typeof createQueryDefinitionsService>;
