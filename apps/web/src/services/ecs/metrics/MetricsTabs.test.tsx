import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { clusterApiUrl, clusterDetail, serviceDetail } from '../clusters/clusters-test-data';
import { ecsPaths } from '../ecs-paths';

const CLUSTER = 'dev';
const SERVICE = 'web-svc';
const NOW = new Date('2026-12-08T11:00:00.000Z');
const HOUR_MS = 3_600_000;
const WINDOW = `startTime=${NOW.getTime() - HOUR_MS}&endTime=${NOW.getTime()}&period=60`;
const CLUSTER_METRICS_PATH = clusterApiUrl(CLUSTER, `/metrics?${WINDOW}`);
const SERVICE_METRICS_PATH = clusterApiUrl(CLUSTER, `/services/${SERVICE}/metrics?${WINDOW}`);

function series(id: string, label: string) {
  return { id, label, points: [{ timestamp: '2026-12-08T10:59:00.000Z', value: 2 }] };
}

function serviceRoutes(containerInsights: string): Parameters<typeof mockApi>[0] {
  return {
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER, { containerInsights }) } },
    [clusterApiUrl(CLUSTER, `/services/${SERVICE}`)]: {
      body: { service: serviceDetail(CLUSTER, SERVICE) },
    },
    [SERVICE_METRICS_PATH]: {
      body: {
        metrics: [
          series('cpuUtilization', 'CPU utilization'),
          series('memoryUtilization', 'Memory utilization'),
          series('desiredTaskCount', 'Desired'),
        ],
      },
    },
  };
}

describe('ECS metrics tabs', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should graph the cluster's Container Insights metrics", async () => {
    // Arrange
    mockApi({
      [clusterApiUrl(CLUSTER)]: {
        body: { cluster: clusterDetail(CLUSTER, { containerInsights: 'enabled' }) },
      },
      [CLUSTER_METRICS_PATH]: {
        body: { metrics: [series('cpuUtilized', 'Utilized'), series('cpuReserved', 'Reserved')] },
      },
    });

    // Act
    renderApp(ecsPaths.cluster(CLUSTER, 'metrics'));

    // Assert
    const cpu = await screen.findByRole('region', { name: 'CPU' });
    expect(await within(cpu).findByText('Utilized')).toBeInTheDocument();
    expect(within(cpu).getByText('Reserved')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Task count' })).toBeInTheDocument();
  });

  it('should say that a cluster without Container Insights has no metrics', async () => {
    // Arrange
    mockApi({ [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } } });

    // Act
    renderApp(ecsPaths.cluster(CLUSTER, 'metrics'));

    // Assert
    expect(await screen.findByText('Container Insights is turned off')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'CPU' })).not.toBeInTheDocument();
  });

  it("should graph the service's own two metrics without Container Insights", async () => {
    // Arrange
    mockApi(serviceRoutes('disabled'));

    // Act
    renderApp(ecsPaths.service(CLUSTER, SERVICE, 'metrics'));

    // Assert
    expect(await screen.findByRole('region', { name: 'CPU utilization' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Memory utilization' })).toBeInTheDocument();
    expect(await screen.findByText(/Turn on Container Insights/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Task count' })).not.toBeInTheDocument();
  });

  it('should add the Container Insights graphs of the service', async () => {
    // Arrange
    mockApi(serviceRoutes('enhanced'));

    // Act
    renderApp(ecsPaths.service(CLUSTER, SERVICE, 'metrics'));

    // Assert
    const taskCount = await screen.findByRole('region', { name: 'Task count' });
    expect(await within(taskCount).findByText('Desired')).toBeInTheDocument();
  });

  it('should show why the metrics could not be read', async () => {
    // Arrange
    mockApi({
      ...serviceRoutes('disabled'),
      [SERVICE_METRICS_PATH]: { status: 400, body: errorBody('InvalidParameter', 'Bad period.') },
    });

    // Act
    renderApp(ecsPaths.service(CLUSTER, SERVICE, 'metrics'));

    // Assert
    expect(await screen.findByText('Failed to load metrics')).toBeInTheDocument();
    expect(screen.getByText('Bad period.')).toBeInTheDocument();
  });
});
