import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  HEAVY_RECORD,
  dnsRecord,
  LIGHT_RECORD,
  NS_RECORD,
  ZONE_PATH,
  ZONE_URL,
  zoneDetail,
  zoneRoutes,
} from '../route53-test-data';

const RECORDS = [NS_RECORD, dnsRecord(), HEAVY_RECORD, LIGHT_RECORD];
const RECORDS_URL = `${ZONE_URL}/records`;

function select(name: string) {
  return screen.findByRole('checkbox', { name: `Select ${name}` });
}

async function openEditOf(name: string) {
  const user = userEvent.setup();
  await user.click(await select(name));
  await user.click(await screen.findByRole('button', { name: 'Edit record' }));
  await screen.findByRole('textbox', { name: /^Record name/ });
  return user;
}

describe('RecordsTab', () => {
  it('should show two records of one name and type as two rows', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));

    // Act
    renderApp(ZONE_PATH);

    // Assert
    const rows = await screen.findAllByRole('row', { name: /shares\.shop\.test/ });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('heavy');
    expect(rows[0]).toHaveTextContent('75');
    expect(rows[1]).toHaveTextContent('light');
    expect(screen.getByRole('row', { name: /172,800/ })).toHaveTextContent('Not protected');
  });

  it('should show the details of the selected record only', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);

    // Act
    await user.click(await select('A record shares.shop.test (light)'));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Record details' })).toBeInTheDocument();
    expect(await select('A record shares.shop.test (heavy)')).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Copy Value' })).toBeInTheDocument();
    expect(screen.getByText('Record Id').closest('dl')).toHaveTextContent(/Record Idlight/);
  });

  it('should send only the changed weight of one of two records', async () => {
    // Arrange
    const fetchMock = mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record shares.shop.test (heavy)');

    // Act
    const weight = screen.getByRole('spinbutton', { name: 'Weight' });
    await user.clear(weight);
    await user.type(weight, '20');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('The A record shares.shop.test (heavy) was updated.');
    const { trafficPolicyInstanceId, ...heavy } = HEAVY_RECORD;
    expect(trafficPolicyInstanceId).toBeNull();
    expect(getRequestBodies(fetchMock, 'PUT', RECORDS_URL)).toEqual([
      {
        loaded: HEAVY_RECORD,
        record: { ...heavy, routing: { policy: 'weighted', weight: 20 } },
        loadedGroup: [],
      },
    ]);
  });

  it('should keep the evaluated health of a load balancer that the user comes back to', async () => {
    // Arrange
    const target = { hostedZoneId: 'Z35SXDOTRQ7X7K', dnsName: '127.0.0.1:9910' };
    const record = dnsRecord({
      ttl: null,
      values: [],
      alias: { ...target, evaluateTargetHealth: true },
    });
    const fetchMock = mockApi({
      ...zoneRoutes({ zone: zoneDetail(), records: [record] }),
      '/api/route53/alias-targets/cloudfront-distribution': { body: { aliasTargets: [] } },
      '/api/route53/alias-targets/application-load-balancer': {
        body: { aliasTargets: [{ ...target, resourceName: 'shop-lb' }] },
      },
    });
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record www.shop.test');
    const chooseTarget = async (field: RegExp, option: RegExp) => {
      // The selects of the target carry the label of their field too, after the one of its kind
      await user.click(screen.getAllByRole('button', { name: field })[0]!);
      await user.click(await screen.findByRole('option', { name: option }));
    };

    // Act
    await chooseTarget(/^Route traffic to/, /^Alias to CloudFront distribution/);
    expect(screen.getByRole('checkbox', { name: 'No Evaluate target health' })).toBeDisabled();
    await chooseTarget(/^Route traffic to/, /^Alias to Application/);
    await chooseTarget(/Choose load balancer/, /127\.0\.0\.1:9910/);
    await user.type(screen.getByRole('textbox', { name: /^Record name/ }), '2');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('The A record www2.shop.test was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', RECORDS_URL)).toMatchObject([
      { record: { name: 'www2.shop.test', alias: { ...target, evaluateTargetHealth: true } } },
    ]);
  });

  it('should say that a new TTL applies to every weighted record of the name', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);

    // Act
    await openEditOf('A record shares.shop.test (heavy)');

    // Assert
    expect(screen.getByRole('spinbutton', { name: 'TTL (seconds)' })).toHaveAccessibleDescription(
      expect.stringContaining('A new TTL applies to all 2 records.'),
    );
  });

  it('should say nothing about other records for the TTL of a simple record', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);

    // Act
    await openEditOf('A record www.shop.test');

    // Assert
    expect(screen.queryByText(/A new TTL applies/)).not.toBeInTheDocument();
  });

  it('should send nothing when the user changed nothing', async () => {
    // Arrange
    const fetchMock = mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record www.shop.test');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Record details' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', RECORDS_URL)).toEqual([]);
  });

  it('should show the reason of a refused edit and keep the input', async () => {
    // Arrange
    const reason = '[RRSet of type CNAME with DNS name www.shop.test. is not permitted]';
    mockApi({
      ...zoneRoutes({ zone: zoneDetail(), records: RECORDS }),
      [`PUT ${RECORDS_URL}`]: { status: 400, body: errorBody('InvalidChangeBatch', reason) },
    });
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record www.shop.test');

    // Act
    const ttl = screen.getByRole('spinbutton', { name: 'TTL (seconds)' });
    await user.clear(ttl);
    await user.type(ttl, '61');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.getByText('Failed to update record')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'TTL (seconds)' })).toHaveValue(61);
  });

  it('should take over what changed elsewhere and save the change of the user again', async () => {
    // Arrange
    const state = { zone: zoneDetail(), records: RECORDS };
    const changed = { ...HEAVY_RECORD, values: ['192.0.2.99'], ttl: 30 };
    let isFirstSave = true;
    const fetchMock = mockApi({
      ...zoneRoutes(state),
      [`PUT ${RECORDS_URL}`]: () => {
        if (!isFirstSave) return { status: 204 };
        isFirstSave = false;
        state.records = [NS_RECORD, changed, LIGHT_RECORD];
        return { status: 409, body: errorBody('ChangedSinceOpened', 'Changed.') };
      },
    });
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record shares.shop.test (heavy)');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'TTL (seconds)' }), {
      target: { value: '90' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/changed since you opened this page/)).toBeInTheDocument();
    expect(screen.getByText('TTL (seconds): 30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('The A record shares.shop.test (heavy) was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', RECORDS_URL)[1]).toMatchObject({
      loaded: changed,
      record: { values: ['192.0.2.99'], ttl: 90, routing: { weight: 75 } },
    });
  });

  it('should say that the group changed elsewhere, and save the new TTL again', async () => {
    // Arrange
    const state = { zone: zoneDetail(), records: RECORDS };
    const changedLight = { ...LIGHT_RECORD, values: ['192.0.2.99'] };
    let isFirstSave = true;
    const fetchMock = mockApi({
      ...zoneRoutes(state),
      [`PUT ${RECORDS_URL}`]: () => {
        if (!isFirstSave) return { status: 204 };
        isFirstSave = false;
        state.records = [NS_RECORD, HEAVY_RECORD, changedLight];
        return { status: 409, body: errorBody('ChangedSinceOpened', 'Changed.') };
      },
    });
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record shares.shop.test (heavy)');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'TTL (seconds)' }), {
      target: { value: '90' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(/The group of weighted records changed since you opened/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('The A record shares.shop.test (heavy) was updated.');
    expect(getRequestBodies(fetchMock, 'PUT', RECORDS_URL)).toMatchObject([
      { record: { ttl: 90 }, loadedGroup: [LIGHT_RECORD] },
      { record: { ttl: 90 }, loadedGroup: [changedLight] },
    ]);
  });

  it('should not lose the input of an edit when the user selects another record', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record shares.shop.test (heavy)');
    await user.type(screen.getByRole('textbox', { name: /^Record ID/ }), '2');

    // Act
    await user.click(await select('A record shares.shop.test (light)'));

    // Assert
    expect(await screen.findByText(/^Save or cancel the record/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Record ID/ })).toHaveValue('heavy2');
  });

  it('should open the panel of an edit that keeps another record from being selected', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record shares.shop.test (heavy)');
    await user.type(screen.getByRole('textbox', { name: /^Record ID/ }), '2');
    await user.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(screen.queryByRole('button', { name: 'Close panel' })).not.toBeInTheDocument();

    // Act
    await user.click(await select('A record shares.shop.test (light)'));

    // Assert
    expect(await screen.findByRole('button', { name: 'Close panel' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Record ID/ })).toHaveValue('heavy2');
  });

  it('should ask before another tab drops the input of an edit', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record shares.shop.test (heavy)');
    await user.type(screen.getByRole('textbox', { name: /^Record ID/ }), '2');
    const tagsTab = screen.getByRole('tab', { name: /^Hosted zone tags/ });

    // Act and assert
    await user.click(tagsTab);
    let dialog = await screen.findByRole('dialog', { name: 'Leave the record without saving?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('textbox', { name: /^Record ID/ })).toHaveValue('heavy2');

    await user.click(tagsTab);
    dialog = await screen.findByRole('dialog', { name: 'Leave the record without saving?' });
    await user.click(within(dialog).getByRole('button', { name: 'Leave' }));
    expect(await screen.findByRole('button', { name: 'Manage tags' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /^Record ID/ })).not.toBeInTheDocument();
  });

  it('should open another tab at once when the edit has no new input', async () => {
    // Arrange
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);
    const user = await openEditOf('A record shares.shop.test (heavy)');

    // Act
    await user.click(screen.getByRole('tab', { name: /^Hosted zone tags/ }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Manage tags' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should keep the order of Route 53 until the user sorts', async () => {
    // Arrange
    const user = userEvent.setup();
    const records = [
      NS_RECORD,
      dnsRecord({ name: 'mail.shop.test' }),
      dnsRecord({ name: 'a.b.shop.test' }),
    ];
    mockApi(zoneRoutes({ zone: zoneDetail(), records }));
    renderApp(ZONE_PATH);
    const namesShown = () =>
      screen
        .getAllByRole('checkbox', { name: /^Select (A|NS) record/ })
        .map((checkbox) => checkbox.getAttribute('aria-label')?.split(' ').at(-1));

    // Act and assert
    await select('NS record shop.test');
    expect(namesShown()).toEqual(['shop.test', 'mail.shop.test', 'a.b.shop.test']);
    await user.click(screen.getByRole('button', { name: /^Record name/ }));
    expect(namesShown()).toEqual(['a.b.shop.test', 'mail.shop.test', 'shop.test']);
  });

  it('should delete the selected one of two records', async () => {
    // Arrange
    const user = userEvent.setup();
    const state = { zone: zoneDetail(), records: RECORDS };
    const fetchMock = mockApi({
      ...zoneRoutes(state),
      [`${RECORDS_URL}/delete`]: () => {
        state.records = RECORDS.filter((record) => record !== LIGHT_RECORD);
        return { status: 204 };
      },
    });
    renderApp(ZONE_PATH);
    await user.click(await select('A record shares.shop.test (light)'));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete record' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete selected record?' });
    expect(dialog).toHaveTextContent('203.0.113.20');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    await screen.findByText('The A record shares.shop.test (light) was deleted.');
    expect(getRequestBodies(fetchMock, 'POST', `${RECORDS_URL}/delete`)).toEqual([
      { records: [LIGHT_RECORD] },
    ]);
    await waitFor(() =>
      expect(screen.getAllByRole('row', { name: /shares\.shop\.test/ })).toHaveLength(1),
    );
  });

  it('should not offer to delete the NS record of the zone itself', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);

    // Act
    await user.click(await select('NS record shop.test'));

    // Assert
    expect(screen.getByRole('button', { name: /^Delete record/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should protect the name and type of two records once', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...zoneRoutes({ zone: zoneDetail(), records: RECORDS }),
      [`POST ${ZONE_URL}/record-protections`]: { status: 204 },
    });
    renderApp(ZONE_PATH);
    await user.click(await select('A record shares.shop.test (heavy)'));
    await user.click(await select('A record shares.shop.test (light)'));

    // Act
    await user.click(screen.getByRole('button', { name: 'Manage record protection' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add record protection' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add record protection' });
    await user.click(within(dialog).getByRole('button', { name: 'Add record protection' }));

    // Assert
    await screen.findByText('The record protection was added.');
    expect(getRequestBodies(fetchMock, 'POST', `${ZONE_URL}/record-protections`)).toEqual([
      { protections: [{ recordName: 'shares.shop.test', recordType: 'A', comment: null }] },
    ]);
  });

  it('should show the records of the chosen routing policy', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes({ zone: zoneDetail(), records: RECORDS }));
    renderApp(ZONE_PATH);
    await select('A record www.shop.test');

    // Act
    await user.click(screen.getByRole('button', { name: /Filter by routing policy/ }));
    await user.click(await screen.findByRole('option', { name: 'Weighted' }));

    // Assert
    expect(await screen.findAllByRole('row', { name: /shares\.shop\.test/ })).toHaveLength(2);
    expect(screen.queryByRole('row', { name: /www\.shop\.test/ })).not.toBeInTheDocument();
  });

  it('should offer a retry when the records do not load', async () => {
    // Arrange
    const user = userEvent.setup();
    let isBroken = true;
    mockApi({
      ...zoneRoutes({ zone: zoneDetail(), records: RECORDS }),
      [RECORDS_URL]: () =>
        isBroken
          ? { status: 500, body: errorBody('ServiceUnavailable', 'Try again later.') }
          : { body: { records: RECORDS } },
    });
    renderApp(ZONE_PATH);
    await screen.findByText('Failed to load records');

    // Act
    isBroken = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    // Assert
    expect(await select('A record www.shop.test')).toBeInTheDocument();
  });
});
