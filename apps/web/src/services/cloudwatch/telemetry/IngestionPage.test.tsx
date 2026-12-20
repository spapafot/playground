import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchApiUrls } from '../cloudwatch-test-data';
import { createPipeline, createRule, DEFAULT_VPC, telemetryApiUrls } from './telemetry-test-data';

const INGESTION_PATH = '/cloudwatch/ingestion';

function sideNavigation() {
  return within(screen.getByRole('navigation', { name: 'Service navigation' }));
}

describe('IngestionPage', () => {
  it('should turn telemetry config on from the Telemetry config tab', async () => {
    // Arrange
    const user = userEvent.setup();
    let status = 'NOT_STARTED';
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.evaluation]: () => ({
        body: { evaluation: { status, failureReason: null } },
      }),
      [`PUT ${telemetryApiUrls.evaluation}`]: () => {
        status = 'RUNNING';
        return { body: { evaluation: { status, failureReason: null } } };
      },
      [telemetryApiUrls.resources]: { body: { resources: [DEFAULT_VPC] } },
    });
    renderApp(INGESTION_PATH);
    expect(
      await screen.findByText('Turn on telemetry config to see the telemetry of your resources.'),
    ).toBeVisible();
    expect(screen.getByText('Off')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Turn on telemetry config' }));

    // Assert
    expect(await screen.findByText('Telemetry config is turning on.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', telemetryApiUrls.evaluation)).toEqual([
      { running: true },
    ]);
    const row = (await screen.findByText('vpc-00000000000000001')).closest('tr');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText('VPC')).toBeVisible();
    expect(within(row as HTMLElement).getByText('Disabled')).toBeVisible();
    expect(within(row as HTMLElement).getByText('VPC flow logs')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Turn off telemetry config' })).toBeEnabled();
    expect(sideNavigation().getByRole('link', { name: 'Ingestion' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(document.title).toBe('Ingestion | CloudWatch | us-east-1');
  });

  it('should list enablement rules and delete one', async () => {
    // Arrange
    const user = userEvent.setup();
    let rules = [createRule('vpc-logs')];
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.rules]: () => ({ body: { rules } }),
      [`DELETE ${telemetryApiUrls.rule('vpc-logs')}`]: () => {
        rules = [];
        return { status: 204 };
      },
    });
    renderApp(`${INGESTION_PATH}?tab=enablement-rules`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select vpc-logs' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Enablement rule vpc-logs was deleted.')).toBeVisible();
    expect(await screen.findByText('No enablement rules')).toBeVisible();
  });

  it('should list pipelines with their status, sources and destinations', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.pipelines]: { body: { pipelines: [createPipeline('app-logs')] } },
    });

    // Act
    renderApp(`${INGESTION_PATH}?tab=pipelines`);

    // Assert
    const link = await screen.findByRole('link', { name: 'app-logs' });
    expect(link).toHaveAttribute('href', '/cloudwatch/ingestion/pipelines/app-logs/edit');
    const row = link.closest('tr') as HTMLElement;
    expect(within(row).getByText('Active')).toBeVisible();
    expect(within(row).getByText('http')).toBeVisible();
    expect(within(row).getByText('cloudwatch_logs')).toBeVisible();
  });

  it('should refresh an active pipeline and not one that is being created', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.pipelines]: {
        body: {
          pipelines: [
            createPipeline('app-logs'),
            { ...createPipeline('new-logs'), status: 'CREATING' },
          ],
        },
      },
      [`POST ${telemetryApiUrls.pipelineRefresh('app-logs')}`]: { status: 204 },
    });
    renderApp(`${INGESTION_PATH}?tab=pipelines`);
    await user.click(await screen.findByRole('radio', { name: 'Select new-logs' }));
    expect(screen.getByRole('button', { name: 'Refresh pipeline' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select app-logs' }));
    await user.click(screen.getByRole('button', { name: 'Refresh pipeline' }));

    // Assert
    expect(await screen.findByText('Pipeline app-logs is refreshing its sources.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'POST', telemetryApiUrls.pipelineRefresh('app-logs')),
    ).toHaveLength(1);
  });
});
