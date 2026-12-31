import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  dnsRecord,
  NS_RECORD,
  ZONE_ID,
  ZONE_PATH,
  ZONE_URL,
  zoneDetail,
  zoneRoutes,
} from '../route53-test-data';
import type { GeoLocation } from '../route53-types';

const PAGE = `${ZONE_PATH}/create-record`;
const RECORDS_URL = `${ZONE_URL}/records`;
const STATE = { zone: zoneDetail(), records: [NS_RECORD, dnsRecord()] };

/** The fields of one record. */
async function recordForm(number: number): Promise<HTMLElement> {
  const button = await screen.findByRole('button', { name: `Record ${number}` });
  const form = document.getElementById(button.getAttribute('aria-controls') ?? '');
  if (!form) throw new Error(`Record ${number} has no fields`);
  return form;
}

function type(form: HTMLElement, name: RegExp, value: string): void {
  fireEvent.change(within(form).getByRole('textbox', { name }), { target: { value } });
}

async function choose(user: UserEvent, form: HTMLElement, field: RegExp, option: RegExp) {
  await user.click(within(form).getByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('CreateRecordPage', () => {
  it('should create a simple record in the zone', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...zoneRoutes(STATE),
      [`POST ${RECORDS_URL}`]: { status: 201, body: { recordCount: 1 } },
    });
    renderApp(PAGE);
    const form = await recordForm(1);

    // Act
    type(form, /^Record name/, 'api');
    type(form, /^Value/, '192.0.2.7\n192.0.2.8');
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    await screen.findByText('The A record api.shop.test was created in shop.test.');
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toEqual([
      {
        records: [
          {
            name: 'api.shop.test',
            type: 'A',
            setIdentifier: null,
            ttl: 300,
            values: ['192.0.2.7', '192.0.2.8'],
            alias: null,
            routing: { policy: 'simple' },
            healthCheckId: null,
            isProtected: false,
          },
        ],
      },
    ]);
  });

  it('should create two weighted records of one name as two records', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...zoneRoutes(STATE),
      [`POST ${RECORDS_URL}`]: { status: 201, body: { recordCount: 2 } },
    });
    renderApp(PAGE);
    await recordForm(1);
    await user.click(screen.getByRole('button', { name: 'Add another record' }));

    // Act
    for (const [number, recordId, weight] of [
      [1, 'heavy', '75'],
      [2, 'light', '25'],
    ] as const) {
      const form = await recordForm(number);
      type(form, /^Record name/, 'shares');
      type(form, /^Value/, `203.0.113.${number}`);
      await choose(user, form, /^Routing policy/, /^Weighted/);
      fireEvent.change(within(form).getByRole('spinbutton', { name: /^Weight/ }), {
        target: { value: weight },
      });
      type(form, /^Record ID/, recordId);
    }
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    await screen.findByText('2 records were created in shop.test.');
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toMatchObject([
      {
        records: [
          { name: 'shares.shop.test', setIdentifier: 'heavy', routing: { weight: 75 } },
          { name: 'shares.shop.test', setIdentifier: 'light', routing: { weight: 25 } },
        ],
      },
    ]);
  });

  it.each([
    ['Geolocation', /^Location/, 'knows the location of only a few IP addresses'],
    ['Latency', /^Region/, 'does not choose the answer by the latency to the client'],
    ['Geoproximity', /^Endpoint location type/, 'does not choose the answer by the distance'],
  ])('should say what the emulator does with the policy %s', async (policy, field, note) => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    const form = await recordForm(1);

    // Act
    await choose(user, form, /^Routing policy/, new RegExp(`^${policy}`));

    // Assert
    expect(within(form).getByRole('button', { name: field })).toHaveAccessibleDescription(
      expect.stringContaining(note),
    );
  });

  it('should refuse the same record twice before anything is sent', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    await recordForm(1);
    await user.click(screen.getByRole('button', { name: 'Add another record' }));
    type(await recordForm(1), /^Value/, '203.0.113.1');
    type(await recordForm(2), /^Value/, '203.0.113.2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    const second = await recordForm(2);
    expect(within(second).getByText(/^Another new record has the same/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toEqual([]);
  });

  it('should show no errors on a record that is added after a submit', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    const first = await recordForm(1);
    await user.click(screen.getByRole('button', { name: 'Create records' }));
    expect(within(first).getByRole('textbox', { name: /^Value/ })).toBeInvalid();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add another record' }));

    // Assert
    const value = within(await recordForm(2)).getByRole('textbox', { name: /^Value/ });
    expect(value).not.toBeInvalid();
    await user.click(screen.getByRole('button', { name: 'Create records' }));
    expect(value).toBeInvalid();
  });

  it('should show no errors on a record that takes the place of a removed one', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    await recordForm(1);
    await user.click(screen.getByRole('button', { name: 'Add another record' }));
    await user.click(screen.getByRole('button', { name: 'Create records' }));
    await user.click(screen.getByRole('button', { name: 'Delete record 2' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add another record' }));

    // Assert
    const value = within(await recordForm(2)).getByRole('textbox', { name: /^Value/ });
    expect(value).not.toBeInvalid();
  });

  it('should list the default location, then the continents, then the countries by name', async () => {
    // Arrange
    const user = userEvent.setup();
    const location = (name: string, codes: Partial<GeoLocation>): GeoLocation => ({
      continentCode: null,
      countryCode: null,
      subdivisionCode: null,
      name,
      ...codes,
    });
    mockApi({
      ...zoneRoutes(STATE),
      '/api/route53/geo-locations': {
        body: {
          geoLocations: [
            location('Default', { countryCode: '*' }),
            location('United Arab Emirates', { countryCode: 'AE' }),
            location('Afghanistan', { countryCode: 'AF' }),
            location('Africa', { continentCode: 'AF' }),
          ],
        },
      },
    });
    renderApp(PAGE);
    const form = await recordForm(1);
    await choose(user, form, /^Routing policy/, /^Geolocation/);

    // Act
    await user.click(within(form).getByRole('button', { name: /^Location/ }));

    // Assert
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringMatching(/^Default/),
      expect.stringMatching(/^Africa/),
      expect.stringMatching(/^Afghanistan/),
      expect.stringMatching(/^United Arab Emirates/),
    ]);
  });

  it('should send an alias of another record of the zone without TTL and values', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...zoneRoutes(STATE),
      [`POST ${RECORDS_URL}`]: { status: 201, body: { recordCount: 1 } },
    });
    renderApp(PAGE);
    const form = await recordForm(1);

    // Act
    await user.click(within(form).getByRole('checkbox', { name: 'Alias' }));
    await choose(user, form, /^Route traffic to/, /^Alias to another record/);
    await choose(user, form, /Choose record/, /www\.shop\.test/);
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    await screen.findByText('The A record shop.test was created in shop.test.');
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toMatchObject([
      {
        records: [
          {
            ttl: null,
            values: [],
            alias: {
              hostedZoneId: ZONE_ID,
              dnsName: 'www.shop.test',
              evaluateTargetHealth: false,
            },
          },
        ],
      },
    ]);
  });

  it('should send an alias of a distribution, which has no health to evaluate', async () => {
    // Arrange
    const user = userEvent.setup();
    const target = { hostedZoneId: 'Z2FDTNDATAQYW2', dnsName: '127.0.0.1:9910' };
    const fetchMock = mockApi({
      ...zoneRoutes(STATE),
      '/api/route53/alias-targets/cloudfront-distribution': {
        body: { aliasTargets: [{ ...target, resourceName: 'E1SHOP, shop.test' }] },
      },
      [`POST ${RECORDS_URL}`]: { status: 201, body: { recordCount: 1 } },
    });
    renderApp(PAGE);
    const form = await recordForm(1);
    await user.click(within(form).getByRole('checkbox', { name: 'Alias' }));
    await user.click(within(form).getByRole('checkbox', { name: /Evaluate target health/ }));

    // Act
    await choose(user, form, /^Route traffic to/, /^Alias to CloudFront distribution/);
    const evaluateTargetHealth = within(form).getByRole('checkbox', {
      name: 'No Evaluate target health',
    });
    await choose(user, form, /Choose distribution/, /127\.0\.0\.1:9910/);
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    expect(evaluateTargetHealth).toBeDisabled();
    await screen.findByText('The A record shop.test was created in shop.test.');
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toMatchObject([
      { records: [{ alias: { ...target, evaluateTargetHealth: false } }] },
    ]);
  });

  it('should show the reason of refused records and keep the input', async () => {
    // Arrange
    const user = userEvent.setup();
    const reason = "[Tried to create resource record set [name='www', type='A'] but it exists]";
    mockApi({
      ...zoneRoutes(STATE),
      [`POST ${RECORDS_URL}`]: { status: 400, body: errorBody('InvalidChangeBatch', reason) },
    });
    renderApp(PAGE);
    const form = await recordForm(1);
    type(form, /^Record name/, 'www');
    type(form, /^Value/, '192.0.2.7');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create records' }));

    // Assert
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(within(form).getByRole('textbox', { name: /^Record name/ })).toHaveValue('www');
  });

  it('should remove a record from the form without touching the others', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    type(await recordForm(1), /^Record name/, 'alpha');
    await user.click(screen.getByRole('button', { name: 'Add another record' }));
    type(await recordForm(2), /^Record name/, 'beta');

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete record 1' }));

    // Assert
    expect(within(await recordForm(1)).getByRole('textbox', { name: /^Record name/ })).toHaveValue(
      'beta',
    );
    expect(screen.getByRole('button', { name: 'Delete record 1' })).toBeDisabled();
  });
});
