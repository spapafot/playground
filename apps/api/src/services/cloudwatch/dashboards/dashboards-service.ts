import {
  type CloudWatchClient,
  type DashboardEntry,
  type DashboardValidationMessage,
  DeleteDashboardsCommand,
  GetDashboardCommand,
  PutDashboardCommand,
  TagResourceCommand,
  paginateListDashboards,
} from '@aws-sdk/client-cloudwatch';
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

  /**
   * PutDashboard overwrites a dashboard of the same name, so creating checks first. Tagging is a
   * second call; when it fails the new dashboard is deleted again, so a retry is not a 409.
   */
  async function createDashboard(input: CreateDashboardInput): Promise<DashboardDetail> {
    const sameName = (await listDashboards(input.name)).some(
      (dashboard) => dashboard.name === input.name,
    );
    if (sameName) {
      throw alreadyExistsError(`A dashboard named ${input.name} already exists.`);
    }
    await getClient().send(
      new PutDashboardCommand({ DashboardName: input.name, DashboardBody: EMPTY_DASHBOARD_BODY }),
    );
    try {
      const dashboard = await getDashboard(input.name);
      if (hasEntries(input.tags)) {
        await getClient().send(
          new TagResourceCommand({
            ResourceARN: dashboard.arn,
            Tags: Object.entries(input.tags).map(([Key, Value]) => ({ Key, Value })),
          }),
        );
      }
      return dashboard;
    } catch (error) {
      await getClient().send(new DeleteDashboardsCommand({ DashboardNames: [input.name] }));
      throw error;
    }
  }

  /** Invalid bodies fail with DashboardInvalidInputError; warnings come back as messages. */
  async function saveDashboard(name: string, body: string): Promise<DashboardValidationEntry[]> {
    const response = await getClient().send(
      new PutDashboardCommand({ DashboardName: name, DashboardBody: body }),
    );
    return (response.DashboardValidationMessages ?? []).map(toValidationEntry);
  }

  async function deleteDashboard(name: string): Promise<void> {
    await getClient().send(new DeleteDashboardsCommand({ DashboardNames: [name] }));
  }

  return { listDashboards, getDashboard, createDashboard, saveDashboard, deleteDashboard };
}

export type DashboardsService = ReturnType<typeof createDashboardsService>;
