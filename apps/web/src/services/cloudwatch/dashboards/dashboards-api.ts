import { request } from '../../../api/client';

export interface DashboardSummary {
  name: string;
  arn: string;
  lastModified: string | null;
  size: number | null;
}

export interface DashboardDetail {
  name: string;
  arn: string;
  /** The dashboard body JSON as CloudWatch stores it. */
  body: string;
}

export interface DashboardValidationMessage {
  dataPath: string | null;
  message: string;
}

export interface CreateDashboardInput {
  name: string;
  tags?: Record<string, string>;
  /** The body to start with ("Save dashboard as"); a new dashboard has no widgets. */
  body?: string;
}

export interface RenameDashboardInput {
  name: string;
  newName: string;
}

function dashboardApiPath(name: string): string {
  return `/cloudwatch/dashboards/${encodeURIComponent(name)}`;
}

export const dashboardsApi = {
  listDashboards: async (): Promise<DashboardSummary[]> => {
    const body = await request<{ dashboards: DashboardSummary[] }>('/cloudwatch/dashboards');
    return body.dashboards;
  },

  getDashboard: async (name: string): Promise<DashboardDetail> => {
    const body = await request<{ dashboard: DashboardDetail }>(dashboardApiPath(name));
    return body.dashboard;
  },

  createDashboard: async (input: CreateDashboardInput): Promise<DashboardDetail> => {
    const body = await request<{ dashboard: DashboardDetail }>('/cloudwatch/dashboards', {
      method: 'POST',
      body: input,
    });
    return body.dashboard;
  },

  /** With `loaded`, the save is refused when the stored body is no longer that one. */
  saveDashboard: async (
    name: string,
    dashboardBody: string,
    loaded?: string,
  ): Promise<DashboardValidationMessage[]> => {
    const body = await request<{ validationMessages: DashboardValidationMessage[] }>(
      dashboardApiPath(name),
      { method: 'PUT', body: { body: dashboardBody, loaded } },
    );
    return body.validationMessages;
  },

  renameDashboard: async ({ name, newName }: RenameDashboardInput): Promise<DashboardDetail> => {
    const body = await request<{ dashboard: DashboardDetail }>(`${dashboardApiPath(name)}/rename`, {
      method: 'POST',
      body: { newName },
    });
    return body.dashboard;
  },

  deleteDashboard: (name: string): Promise<void> =>
    request<void>(dashboardApiPath(name), { method: 'DELETE' }),
};
