import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudformationPaths } from '../cloudformation-paths';
import { stackApi, stackDetail, stackIdOf } from '../cloudformation-test-data';
import type { DriftDetection, ResourceDrift, StackDetail } from '../cloudformation-types';

const POLL_MS = 2100;
const DETECTION_ID = 'detection-1';
const DETECTION_API = `/api/cloudformation/drift-detections/${DETECTION_ID}`;
const START_API = stackApi('shop', '/drift-detections');
const RUNNING: DriftDetection = {
  id: DETECTION_ID,
  status: 'DETECTION_IN_PROGRESS',
  statusReason: null,
  stackDriftStatus: null,
  driftedResourceCount: null,
  startedTime: '2026-12-02T10:00:00.000Z',
};
const DRIFTED: ResourceDrift = {
  logicalId: 'Orders',
  physicalId: 'https://127.0.0.1:9297/000000000000/orders',
  type: 'AWS::SQS::Queue',
  status: 'MODIFIED',
  checkedTime: '2026-12-02T10:00:01.000Z',
  differences: [
    { path: '/MessageRetentionPeriod', expected: '3600', actual: '60', type: 'NOT_EQUAL' },
  ],
};

function open(): void {
  renderApp(cloudformationPaths.drift(stackIdOf('shop')));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('DriftPage', () => {
  it('should follow a detection and then show its results', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let stack: StackDetail = stackDetail('shop');
    let resourceDrifts: ResourceDrift[] = [];
    let detection = RUNNING;
    const fetchMock = mockApi({
      [`GET ${stackApi('shop')}`]: () => ({ body: { stack } }),
      [`GET ${stackApi('shop', '/resource-drifts')}`]: () => ({ body: { resourceDrifts } }),
      [`POST ${START_API}`]: { status: 201, body: { detection: { id: DETECTION_ID } } },
      [`GET ${DETECTION_API}`]: () => ({ body: { detection } }),
    });
    open();
    expect(await screen.findByText('Not checked yet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Detect stack drift' }));
    expect(await screen.findByText('DETECTION_IN_PROGRESS')).toBeInTheDocument();
    stack = { ...stack, driftStatus: 'DRIFTED', lastDriftCheckTime: '2026-12-02T10:00:01.000Z' };
    resourceDrifts = [DRIFTED];
    detection = { ...RUNNING, status: 'DETECTION_COMPLETE', stackDriftStatus: 'DRIFTED' };
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS));

    expect(await screen.findByText('DRIFTED')).toBeInTheDocument();
    await user.click(await screen.findByRole('radio', { name: 'Select Orders' }));
    const differences = within(await screen.findByRole('table', { name: 'Differences' }));
    for (const text of ['/MessageRetentionPeriod', '3600', '60']) {
      expect(differences.getByText(text)).toBeInTheDocument();
    }
    const reads = getRequestBodies(fetchMock, 'GET', DETECTION_API).length;
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS * 3));
    expect(getRequestBodies(fetchMock, 'GET', DETECTION_API)).toHaveLength(reads);
  });

  it('should say why a detection failed to start', async () => {
    const user = userEvent.setup();
    mockApi({
      [`GET ${stackApi('shop')}`]: { body: { stack: stackDetail('shop') } },
      [`GET ${stackApi('shop', '/resource-drifts')}`]: { body: { resourceDrifts: [] } },
      [`POST ${START_API}`]: {
        status: 400,
        body: errorBody('ValidationError', 'Drift detection is running already.'),
      },
    });
    open();

    await user.click(await screen.findByRole('button', { name: 'Detect stack drift' }));

    expect(await screen.findByText('Drift detection is running already.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Detect stack drift' })).toBeEnabled();
  });

  it('should not offer a detection for a stack that was rolled back', async () => {
    mockApi({
      [`GET ${stackApi('shop')}`]: {
        body: { stack: stackDetail('shop', { status: 'ROLLBACK_COMPLETE' }) },
      },
      [`GET ${stackApi('shop', '/resource-drifts')}`]: { body: { resourceDrifts: [] } },
    });
    open();

    expect(await screen.findByRole('button', { name: 'Detect stack drift' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
