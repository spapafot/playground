import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchApiUrls } from '../cloudwatch-test-data';
import { telemetryApiUrls } from './telemetry-test-data';
import type { OTelEnrichment } from './telemetry-types';

const VIEW_ARN =
  'arn:aws:resource-explorer-2:us-east-1:000000000000:managed-view/AWSManagedViewForResourceTagsForTelemetry/1';
const STOPPED_OTEL: OTelEnrichment = {
  status: 'Stopped',
  enableTagEnrichment: false,
  includeFilters: [],
  excludeFilters: [],
  created: null,
  lastUpdated: null,
};

function sideNavigation() {
  return within(screen.getByRole('navigation', { name: 'Service navigation' }));
}

describe('SetupPage', () => {
  it('should turn resource tags for telemetry on and show its Resource Explorer view', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.enrichment]: {
        body: { enrichment: { status: 'Stopped', resourceExplorerViewArn: null } },
      },
      [`PUT ${telemetryApiUrls.enrichment}`]: {
        body: { enrichment: { status: 'Running', resourceExplorerViewArn: VIEW_ARN } },
      },
      [telemetryApiUrls.otelEnrichment]: { body: { otelEnrichment: STOPPED_OTEL } },
    });
    renderApp('/cloudwatch/setup');
    await screen.findByRole('heading', { name: 'Resource tags for telemetry' });
    // Resource tags come first on the page, OTel enrichment second
    const [resourceTagsButton] = await screen.findAllByRole('button', { name: 'Turn on' });

    // Act
    await user.click(resourceTagsButton as HTMLElement);

    // Assert
    expect(await screen.findByText('Resource tags for telemetry was turned on.')).toBeVisible();
    expect(await screen.findByText(VIEW_ARN)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', telemetryApiUrls.enrichment)).toEqual([
      { running: true },
    ]);
    expect(sideNavigation().getByRole('link', { name: 'Setup' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('should turn OTel enrichment on with an excluded namespace and refuse an empty one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.enrichment]: {
        body: { enrichment: { status: 'Stopped', resourceExplorerViewArn: null } },
      },
      [telemetryApiUrls.otelEnrichment]: { body: { otelEnrichment: STOPPED_OTEL } },
      [`PUT ${telemetryApiUrls.otelEnrichment}`]: {
        body: {
          otelEnrichment: {
            ...STOPPED_OTEL,
            status: 'Running',
            enableTagEnrichment: true,
            excludeFilters: [{ namespace: 'AWS/Lambda', metricNames: ['Errors'] }],
          },
        },
      },
    });
    renderApp('/cloudwatch/setup');
    await screen.findByRole('heading', { name: 'OTel enrichment' });
    const turnOnButtons = await screen.findAllByRole('button', { name: 'Turn on' });
    await user.click(turnOnButtons[1] as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    const addButtons = within(dialog).getAllByRole('button', { name: 'Add namespace' });
    await user.click(addButtons[1] as HTMLElement);
    await user.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    expect(within(dialog).getByText('Enter a namespace.')).toBeVisible();

    // Act
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Exclude namespaces - optional namespace 1' }),
      'AWS/Lambda',
    );
    await user.type(
      within(dialog).getByRole('textbox', {
        name: 'Exclude namespaces - optional metric names 1',
      }),
      'Errors',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Turn on' }));

    // Assert
    expect(await screen.findByText('OTel enrichment was turned on.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', telemetryApiUrls.otelEnrichment)).toEqual([
      {
        running: true,
        enableTagEnrichment: true,
        includeFilters: [],
        excludeFilters: [{ namespace: 'AWS/Lambda', metricNames: ['Errors'] }],
        loaded: {
          status: 'Stopped',
          enableTagEnrichment: false,
          includeFilters: [],
          excludeFilters: [],
        },
      },
    ]);
    expect(await screen.findByText('AWS/Lambda (Errors)')).toBeVisible();
  });

  it('should keep the edited settings when OTel enrichment changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = telemetryApiUrls.otelEnrichment;
    const running = { ...STOPPED_OTEL, status: 'Running', enableTagEnrichment: true };
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: `GET ${url}`,
        save: `PUT ${url}`,
        before: { otelEnrichment: running },
        after: { otelEnrichment: STOPPED_OTEL },
        saved: { status: 200, body: { otelEnrichment: running } },
      }),
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [telemetryApiUrls.enrichment]: {
        body: { enrichment: { status: 'Stopped', resourceExplorerViewArn: null } },
      },
    });
    renderApp('/cloudwatch/setup');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit OTel enrichment' });
    const tagLabels = within(dialog).getByRole('checkbox', {
      name: /^Include resource tag labels/,
    });
    await user.click(tagLabels);

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(
      await within(dialog).findByText('OTel enrichment changed since you opened this page'),
    ).toBeVisible();
    expect(tagLabels).not.toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('OTel enrichment was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      expect.objectContaining({
        enableTagEnrichment: false,
        loaded: expect.objectContaining({ status: 'Running' }) as unknown,
      }),
      expect.objectContaining({
        enableTagEnrichment: false,
        loaded: expect.objectContaining({ status: 'Stopped' }) as unknown,
      }),
    ]);
  });
});
