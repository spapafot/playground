import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  createAnomalyDetector,
  DETECTOR_ARN,
  logSettingsApiUrls as urls,
} from '../log-group/settings/log-settings-test-data';

describe('LogAnomaliesPage', () => {
  it('should list the detectors and say when there are no anomalies', async () => {
    mockApi({
      [urls.anomalies]: { body: { anomalies: [] } },
      [urls.anomalyDetectors]: { body: { anomalyDetectors: [createAnomalyDetector()] } },
    });

    renderApp('/cloudwatch/log-anomalies');

    expect(await screen.findByRole('heading', { level: 1, name: 'Log Anomalies' })).toBeVisible();
    expect(await screen.findByText('orders-detector')).toBeInTheDocument();
    expect(screen.getByText('No anomalies')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '/aws/lambda/my-fn' })).toHaveAttribute(
      'href',
      '/cloudwatch/log-groups/%2Faws%2Flambda%2Fmy-fn?tab=anomaly-detection',
    );
  });

  it('should pause a detector from the edit dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [urls.anomalies]: { body: { anomalies: [] } },
      [urls.anomalyDetectors]: { body: { anomalyDetectors: [createAnomalyDetector()] } },
      [`PUT ${urls.anomalyDetector(DETECTOR_ARN)}`]: { status: 204 },
    });

    // Act
    renderApp('/cloudwatch/log-anomalies');
    await user.click(await screen.findByRole('radio', { name: /orders-detector/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Active' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Anomaly detector orders-detector was updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', urls.anomalyDetector(DETECTOR_ARN))).toEqual([
      {
        enabled: false,
        evaluationFrequency: 'FIVE_MIN',
        filterPattern: '',
        anomalyVisibilityTime: 7,
        loaded: {
          enabled: true,
          evaluationFrequency: 'FIVE_MIN',
          filterPattern: '',
          anomalyVisibilityTime: 7,
        },
      },
    ]);
  });
});
