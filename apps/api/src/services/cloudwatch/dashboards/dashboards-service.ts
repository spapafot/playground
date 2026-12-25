import {
  type CloudWatchClient,
  type DashboardEntry,
  type DashboardValidationMessage,
  DeleteDashboardsCommand,
  GetDashboardCommand,
  ListTagsForResourceCommand,
  PutDashboardCommand,
  type Tag,
  TagResourceCommand,
  paginateListDashboards,
} from '@aws-sdk/client-cloudwatch';
import { assertLoadedPolicy } from '../../shared/loaded-state.js';
import { alreadyExistsError } from '../cloudwatch-errors.js';

export const MAX_LISTED_DASHBOARDS = 10_000;
/** What the console saves for a new dashboard: no widgets yet. */
export const EMPTY_DASHBOARD_BODY = '{"widgets":[]}';

export interface DashboardSummary {
  name: string;
  arn: string;
  lastModified: string | null;
  /** Bytes of the dashboard body. */
  size: number | null;
}

export interface DashboardDetail {
  name: string;
  arn: string;
  /** The dashboard body JSON as CloudWatch stores it. */
  body: string;
}

export interface DashboardValidationEntry {
  dataPath: string | null;
  message: string;
}

export interface CreateDashboardInput {
  name: string;
  tags?: Record<string, string>;
  /** The body to start with, for "Save dashboard as"; a new dashboard has no widgets. */
  body?: string;
}

export function toDashboardSummary(entry: DashboardEntry): DashboardSummary {
  return {
    name: entry.DashboardName ?? '',
    arn: entry.DashboardArn ?? '',
    lastModified: entry.LastModified ? entry.LastModified.toISOString() : null,
    size: entry.Size ?? null,
  };
}

export function toValidationEntry(message: DashboardValidationMessage): DashboardValidationEntry {
  return { dataPath: message.DataPath ?? null, message: message.Message ?? '' };
}

function hasEntries(record: Record<string, string> | undefined): record is Record<string, string> {
  return record !== undefined && Object.keys(record).length > 0;
}

export function createDashboardsService(getClient: () => CloudWatchClient) {
  async function listDashboards(namePrefix?: string): Promise<DashboardSummary[]> {
    const dashboards: DashboardSummary[] = [];
    const pages = paginateListDashboards(
      { client: getClient(), stopOnSameToken: true },
      { DashboardNamePrefix: namePrefix },
    );
    for await (const page of pages) {
      dashboards.push(...(page.DashboardEntries ?? []).map(toDashboardSummary));
      if (dashboards.length >= MAX_LISTED_DASHBOARDS) break;
    }
    return dashboards.slice(0, MAX_LISTED_DASHBOARDS);
  }

  async function getDashboard(name: string): Promise<DashboardDetail> {
    const response = await getClient().send(new GetDashboardCommand({ DashboardName: name }));
    return {
      name: response.DashboardName ?? name,
      arn: response.DashboardArn ?? '',
      body: response.DashboardBody ?? EMPTY_DASHBOARD_BODY,
    };
  }

  async function assertNameIsFree(name: string): Promise<void> {
    const sameName = (await listDashboards(name)).some((dashboard) => dashboard.name === name);
    if (sameName) {
      throw alreadyExistsError(`A dashboard named ${name} already exists.`);
    }
  }

  /** Puts a new dashboard and tags it; when tagging fails the dashboard is deleted again. */
  async function putNewDashboard(
    name: string,
    body: string,
    tags: Tag[],
  ): Promise<DashboardDetail> {
    await getClient().send(new PutDashboardCommand({ DashboardName: name, DashboardBody: body }));
    try {
      const dashboard = await getDashboard(name);
      if (tags.length > 0) {
        await getClient().send(new TagResourceCommand({ ResourceARN: dashboard.arn, Tags: tags }));
      }
      return dashboard;
    } catch (error) {
      await getClient().send(new DeleteDashboardsCommand({ DashboardNames: [name] }));
      throw error;
    }
  }

  /**
   * PutDashboard overwrites a dashboard of the same name, so creating checks first. Tagging is a
   * second call; when it fails the new dashboard is deleted again, so a retry is not a 409.
   */
  async function createDashboard(input: CreateDashboardInput): Promise<DashboardDetail> {
    await assertNameIsFree(input.name);
    const tags = hasEntries(input.tags)
      ? Object.entries(input.tags).map(([Key, Value]) => ({ Key, Value }))
      : [];
    return putNewDashboard(input.name, input.body ?? EMPTY_DASHBOARD_BODY, tags);
  }

  /**
   * CloudWatch has no rename: the dashboard is put under the new name with its body and tags,
   * then the old one is deleted. The new name must be free, as PutDashboard would overwrite it.
   */
  async function renameDashboard(name: string, newName: string): Promise<DashboardDetail> {
    const current = await getDashboard(name);
    await assertNameIsFree(newName);
    const tagsResponse = await getClient().send(
      new ListTagsForResourceCommand({ ResourceARN: current.arn }),
    );
    const renamed = await putNewDashboard(newName, current.body, tagsResponse.Tags ?? []);
    await deleteDashboard(name);
    return renamed;
  }

  /**
   * PutDashboard replaces the whole body. `loaded` is the one that the edits started from: the
   * save is refused when the dashboard changed since. Invalid bodies fail with
   * DashboardInvalidInputError; warnings come back as messages.
   */
  async function saveDashboard(
    name: string,
    body: string,
    loaded?: string,
  ): Promise<DashboardValidationEntry[]> {
    if (loaded !== undefined) {
      assertLoadedPolicy(`The dashboard ${name}`, loaded, (await getDashboard(name)).body);
    }
    const response = await getClient().send(
      new PutDashboardCommand({ DashboardName: name, DashboardBody: body }),
    );
    return (response.DashboardValidationMessages ?? []).map(toValidationEntry);
  }

  async function deleteDashboard(name: string): Promise<void> {
    await getClient().send(new DeleteDashboardsCommand({ DashboardNames: [name] }));
  }

  return {
    listDashboards,
    getDashboard,
    createDashboard,
    renameDashboard,
    saveDashboard,
    deleteDashboard,
  };
}

export type DashboardsService = ReturnType<typeof createDashboardsService>;
