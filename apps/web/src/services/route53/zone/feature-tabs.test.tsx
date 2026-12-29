import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiRequest,
  renderApp,
} from '../../../test/test-utils';
import {
  HEAVY_RECORD,
  dnsRecord,
  LIGHT_RECORD,
  ZONE_PATH,
  ZONE_URL,
  zoneDetail,
  zoneRoutes,
} from '../route53-test-data';
import type { ChangeBatch, RecordProtection } from '../route53-types';

describe('zone tabs', () => {
  it('should offer accelerated recovery and DNSSEC for a public zone only', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail({ isPrivate: true }), records: [] }));

    // Act
    renderApp(`${ZONE_PATH}?tab=dnssec`);

    // Assert
    expect(await screen.findByRole('tab', { name: /^Records/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: 'Change guardrails' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'DNSSEC signing' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Accelerated recovery' })).not.toBeInTheDocument();
  });
});

describe('AcceleratedRecoveryTab', () => {
  it('should follow the state while accelerated recovery is being enabled', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${ZONE_URL}/accelerated-recovery`;
    const state = { zone: zoneDetail(), records: [] };
    const fetchMock = mockApi({
      ...zoneRoutes(state),
      [ZONE_URL]: () => {
        const status = state.zone.acceleratedRecovery.status;
        const body = { hostedZone: state.zone };
        if (status === 'ENABLING') {
          state.zone = zoneDetail({
            acceleratedRecovery: { status: 'ENABLED', failureReason: null },
          });
        }
        return { body };
      },
      [url]: () => {
        state.zone = zoneDetail({
          acceleratedRecovery: { status: 'ENABLING', failureReason: null },
        });
        return { status: 204 };
      },
    });
    renderApp(`${ZONE_PATH}?tab=recovery`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Enable' }));
    const dialog = screen.getByRole('dialog', { name: 'Enable accelerated recovery' });
    await user.click(within(dialog).getByRole('button', { name: 'Enable' }));

    // Assert
    expect(await screen.findByText('Enabling')).toBeInTheDocument();
    expect(await screen.findByText('Enabled', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disable' })).toBeEnabled();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([{ isEnabled: true }]);
  });
});

describe('GuardrailsTab', () => {
  it('should send only the check that was switched', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = `${ZONE_URL}/guardrails`;
    const zone = zoneDetail({
      tier: 'ADVANCED',
      guardrails: { ALIAS_TARGET_CHECK: 'ENABLED', ACTIVE_RECORD_CHECK: 'DISABLED' },
    });
    const fetchMock = mockApi({ ...zoneRoutes({ zone, records: [] }), [url]: { status: 204 } });
    renderApp(`${ZONE_PATH}?tab=guardrails`);

    // Act
    expect(await screen.findByText('Partially enabled (1 of 3)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit Deletion checks' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit deletion checks' });
    await user.click(within(dialog).getByRole('checkbox', { name: /Active record check/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('The deletion checks were updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', url)).toEqual([
      { guardrails: { ACTIVE_RECORD_CHECK: 'ENABLED' } },
    ]);
  });

  it('should have no switch for the checks that Route 53 manages', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes({ zone: zoneDetail(), records: [] }));
    renderApp(`${ZONE_PATH}?tab=guardrails`);

    // Act
    await user.click(
      await screen.findByRole('button', { name: 'Edit Name server integrity checks' }),
    );

    // Assert
    const dialog = screen.getByRole('dialog', { name: 'Edit name server integrity checks' });
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(1);
    expect(within(dialog).getByRole('checkbox', { name: /NS occlusion check/ })).toBeEnabled();
  });

  it('should ask for the advanced tier before the deletion checks', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes({ zone: zoneDetail(), records: [] }));
    renderApp(`${ZONE_PATH}?tab=guardrails`);

    // Act
    const edit = await screen.findByRole('button', { name: /^Edit Deletion checks/ });
    const panel = screen.getByRole('tabpanel', { name: 'Change guardrails' });
    await user.click(within(panel).getByRole('button', { name: 'Upgrade to advanced' }));

    // Assert
    expect(edit).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('dialog', { name: 'Upgrade to advanced' })).toBeInTheDocument();
  });

  it('should keep the dialog open with the reason when the change is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...zoneRoutes({ zone: zoneDetail(), records: [] }),
      [`${ZONE_URL}/guardrails`]: {
        status: 400,
        body: errorBody('InvalidInput', 'Not available for tier STANDARD'),
      },
    });
    renderApp(`${ZONE_PATH}?tab=guardrails`);
    await user.click(
      await screen.findByRole('button', { name: 'Edit Name server integrity checks' }),
    );

    // Act
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /NS occlusion check/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await within(dialog).findByText(/Not available for tier STANDARD/)).toBeInTheDocument();
  });
});

describe('ChangeHistoryTab', () => {
  const BATCH: ChangeBatch = {
    changeId: 'C1',
    operation: 'ChangeResourceRecordSets',
    comment: null,
    changeCount: 2,
    submittedAt: '2026-01-01T10:00:00.000Z',
    submittedBy: 'arn:aws:iam::000000000000:user/emulator',
    requestId: 'request-1',
  };

  it('should offer the advanced tier for a standard zone', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail(), records: [] }));

    // Act
    renderApp(`${ZONE_PATH}?tab=history`);

    // Assert
    expect(await screen.findByText('Change history is an advanced feature')).toBeInTheDocument();
  });

  it('should show both records of a policy in the change that is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    const zone = zoneDetail({
      tier: 'ADVANCED',
      changeHistory: { isEnabled: true, retentionStartsAt: '2026-01-01T09:00:00.000Z' },
    });
    const change = (changeId: string, action: string, record = dnsRecord()) => ({
      changeId,
      action,
      record,
      submittedAt: BATCH.submittedAt,
    });
    mockApi({
      ...zoneRoutes({ zone, records: [] }),
      [`${ZONE_URL}/change-batches`]: {
        body: { changeBatches: [BATCH, { ...BATCH, changeId: 'C2', changeCount: 1 }] },
      },
      [`${ZONE_URL}/record-changes`]: {
        body: {
          recordChanges: [
            change('C1', 'CREATE', HEAVY_RECORD),
            change('C1', 'CREATE', LIGHT_RECORD),
            change('C2', 'DELETE', dnsRecord({ name: 'old.shop.test' })),
          ],
        },
      },
    });
    renderApp(`${ZONE_PATH}?tab=history`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select C1' }));

    // Assert
    const table = await screen.findByRole('table', { name: 'Record changes of C1' });
    expect(await within(table).findByText('heavy')).toBeInTheDocument();
    expect(within(table).getByText('light')).toBeInTheDocument();
    expect(within(table).queryByText('old.shop.test')).not.toBeInTheDocument();
    expect(screen.getAllByText('user/emulator')).toHaveLength(2);
  });
});

describe('RecordProtectionsTab', () => {
  const url = `${ZONE_URL}/record-protections`;

  it('should protect a name that has no record yet', async () => {
    // Arrange
    const user = userEvent.setup();
    const protections: RecordProtection[] = [];
    const fetchMock = mockApi({
      ...zoneRoutes({ zone: zoneDetail(), records: [] }),
      [url]: ({ method, body }: MockApiRequest) => {
        if (method === 'GET') return { body: { protections } };
        protections.push(...(body as { protections: RecordProtection[] }).protections);
        return { status: 204 };
      },
    });
    renderApp(`${ZONE_PATH}?tab=protections`);
    await screen.findByText('No record protections');

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Add record protection' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Add record protection' });
    await user.type(within(dialog).getByRole('textbox', { name: /Record name/ }), 'pay');
    await user.type(within(dialog).getByRole('textbox', { name: /Comment/ }), 'reserved');
    await user.click(within(dialog).getByRole('button', { name: 'Add record protection' }));

    // Assert
    expect(await screen.findByRole('rowheader', { name: 'pay.shop.test' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', url)).toEqual([
      { protections: [{ recordName: 'pay.shop.test', recordType: 'A', comment: 'reserved' }] },
    ]);
  });

  it('should remove only the protection of the selected type', async () => {
    // Arrange
    const user = userEvent.setup();
    const protection = { recordName: 'www.shop.test', comment: null };
    const fetchMock = mockApi({
      ...zoneRoutes({ zone: zoneDetail(), records: [] }),
      [url]: {
        body: {
          protections: [
            { ...protection, recordType: 'A' },
            { ...protection, recordType: 'AAAA' },
          ],
        },
      },
      [`${url}/delete`]: { status: 204 },
    });
    renderApp(`${ZONE_PATH}?tab=protections`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Select www.shop.test AAAA' }));
    await user.click(screen.getByRole('button', { name: 'Remove record protections' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${url}/delete`)).toEqual([
        { protections: [{ recordName: 'www.shop.test', recordType: 'AAAA' }] },
      ]),
    );
  });
});
