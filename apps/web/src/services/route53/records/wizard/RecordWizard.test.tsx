import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  dnsRecord,
  NS_RECORD,
  ZONE_ID,
  ZONE_PATH,
  ZONE_URL,
  zoneDetail,
  zoneRoutes,
} from '../../route53-test-data';

const PAGE = `${ZONE_PATH}/create-record`;
const RECORDS_URL = `${ZONE_URL}/records`;
const STATE = { zone: zoneDetail(), records: [NS_RECORD, dnsRecord()] };
const CREATED = { [`POST ${RECORDS_URL}`]: { status: 201, body: { recordCount: 1 } } };

async function openRecordsStep(user: UserEvent, policy?: RegExp): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Switch to wizard' }));
  if (policy) await user.click(screen.getByRole('radio', { name: policy }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

function type(name: RegExp, value: string): void {
  fireEvent.change(within(screen.getByRole('dialog')).getByRole('textbox', { name }), {
    target: { value },
  });
}

/** Fills the open dialog with a weighted record and closes it. */
async function defineWeighted(user: UserEvent, recordId: string, weight: string): Promise<void> {
  const dialog = screen.getByRole('dialog');
  type(/^Value/, '203.0.113.1');
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: /^Weight/ }), {
    target: { value: weight },
  });
  type(/^Record ID/, recordId);
  await user.click(within(dialog).getByRole('button', { name: 'Define weighted record' }));
}

async function openDialog(user: UserEvent, name: string): Promise<HTMLElement> {
  // An empty list has the button too
  await user.click(screen.getAllByRole('button', { name })[0]!);
  return screen.findByRole('dialog');
}

describe('RecordWizard', () => {
  it('should create two weighted records of one name in one change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...zoneRoutes(STATE), ...CREATED });
    renderApp(PAGE);
    await openRecordsStep(user, /^Weighted/);

    // Act
    await openDialog(user, 'Define weighted record');
    type(/^Record name/, 'shares');
    await defineWeighted(user, 'heavy', '75');
    const second = await openDialog(user, 'Define weighted record');
    expect(within(second).getByRole('textbox', { name: /^Record name/ })).toHaveValue('shares');
    await defineWeighted(user, 'light', '25');
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    await screen.findByText('2 records were created in shop.test.');
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toMatchObject([
      {
        records: [
          {
            name: 'shares.shop.test',
            setIdentifier: 'heavy',
            routing: { policy: 'weighted', weight: 75 },
          },
          {
            name: 'shares.shop.test',
            setIdentifier: 'light',
            routing: { policy: 'weighted', weight: 25 },
          },
        ],
      },
    ]);
  });

  it('should refuse a record that is in the list already', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    await openRecordsStep(user, /^Weighted/);
    await openDialog(user, 'Define weighted record');
    await defineWeighted(user, 'heavy', '75');

    // Act
    await openDialog(user, 'Define weighted record');
    await defineWeighted(user, 'heavy', '25');

    // Assert
    expect(
      within(screen.getByRole('dialog')).getByText(/^Another new record has the same name/),
    ).toBeInTheDocument();
  });

  it('should edit one of two records with one name and leave the other alone', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...zoneRoutes(STATE), ...CREATED });
    renderApp(PAGE);
    await openRecordsStep(user, /^Weighted/);
    for (const recordId of ['heavy', 'light']) {
      await openDialog(user, 'Define weighted record');
      await defineWeighted(user, recordId, '50');
    }

    // Act
    await user.click(screen.getByRole('checkbox', { name: /\(light\)$/ }));
    const dialog = await openDialog(user, 'Edit');
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: /^Weight/ }), {
      target: { value: '0' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Define weighted record' }));
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    await screen.findByText('2 records were created in shop.test.');
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toMatchObject([
      {
        records: [
          { setIdentifier: 'heavy', routing: { weight: 50 } },
          { setIdentifier: 'light', routing: { weight: 0 } },
        ],
      },
    ]);
  });

  it('should make an alias when another record is chosen as the target', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...zoneRoutes(STATE), ...CREATED });
    renderApp(PAGE);
    await openRecordsStep(user);
    const dialog = await openDialog(user, 'Define simple record');

    // Act
    await user.click(within(dialog).getByRole('button', { name: /^Value\/Route traffic to/ }));
    await user.click(await screen.findByRole('option', { name: /^Alias to another record/ }));
    await user.click(within(dialog).getByRole('button', { name: /Choose record/ }));
    await user.click(await screen.findByRole('option', { name: /www\.shop\.test/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Define simple record' }));
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    await screen.findByText('The A record shop.test was created in shop.test.');
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toMatchObject([
      {
        records: [
          { ttl: null, values: [], alias: { hostedZoneId: ZONE_ID, dnsName: 'www.shop.test' } },
        ],
      },
    ]);
  });

  it('should ask for a record before anything is sent', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    await openRecordsStep(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    expect(await screen.findByText('Define at least one record.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toEqual([]);
  });

  it('should show the reason of a refused change and keep the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const reason = 'A record of the name and type exists';
    mockApi({
      ...zoneRoutes(STATE),
      [`POST ${RECORDS_URL}`]: { status: 400, body: errorBody('InvalidChangeBatch', reason) },
    });
    renderApp(PAGE);
    await openRecordsStep(user);
    const dialog = await openDialog(user, 'Define simple record');
    type(/^Record name/, 'api');
    type(/^Value/, '192.0.2.7');
    await user.click(within(dialog).getByRole('button', { name: 'Define simple record' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: 'Select A record api.shop.test' }),
    ).toBeInTheDocument();
  });

  it('should keep the input of the quick form when the user comes back to it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    fireEvent.change(await screen.findByRole('textbox', { name: /^Record name/ }), {
      target: { value: 'api' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Switch to wizard' }));
    await user.click(screen.getByRole('button', { name: 'Switch to quick create' }));

    // Assert
    expect(screen.getByRole('textbox', { name: /^Record name/ })).toHaveValue('api');
  });
});
