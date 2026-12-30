import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ZONE_PATH, ZONE_URL, zoneDetail, zoneRoutes } from '../route53-test-data';

const PAGE = `${ZONE_PATH}/import`;
const RECORDS_URL = `${ZONE_URL}/records`;
const STATE = { zone: zoneDetail(), records: [] };

async function paste(zoneFile: string): Promise<HTMLElement> {
  const field = await screen.findByRole('textbox', { name: /Zone file/ });
  fireEvent.change(field, { target: { value: zoneFile } });
  return field;
}

describe('ImportZoneFilePage', () => {
  it('should preview the records and import them in one request', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...zoneRoutes(STATE),
      [`POST ${RECORDS_URL}`]: { status: 201, body: { recordCount: 2 } },
    });
    renderApp(PAGE);

    // Act
    await paste('$TTL 60\nwww A 203.0.113.1\nwww A 203.0.113.2\nmail CNAME www');
    expect(await screen.findByRole('row', { name: /^www\.shop\.test/ })).toHaveTextContent(
      '203.0.113.1 203.0.113.2',
    );
    await user.click(screen.getByRole('button', { name: 'Import' }));

    // Assert
    await screen.findByText('2 records were imported to shop.test.');
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toMatchObject([
      {
        records: [
          { name: 'www.shop.test', type: 'A', ttl: 60, values: ['203.0.113.1', '203.0.113.2'] },
          { name: 'mail.shop.test', type: 'CNAME', values: ['www.shop.test.'] },
        ],
      },
    ]);
  });

  it('should name the line with a problem and import nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    await paste('www 60 A 203.0.113.1\nbad 60 A x');

    // Act
    await user.click(screen.getByRole('button', { name: 'Import' }));

    // Assert
    expect(
      await screen.findByText('Line 2: Enter an IPv4 address on each line.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RECORDS_URL)).toEqual([]);
  });

  it('should show the reason of a refused import and keep the zone file', async () => {
    // Arrange
    const user = userEvent.setup();
    const reason = "[Tried to create resource record set [name='www', type='A'] but it exists]";
    mockApi({
      ...zoneRoutes(STATE),
      [`POST ${RECORDS_URL}`]: { status: 400, body: errorBody('InvalidChangeBatch', reason) },
    });
    renderApp(PAGE);
    const field = await paste('www 60 A 203.0.113.1');

    // Act
    await user.click(screen.getByRole('button', { name: 'Import' }));

    // Assert
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(field).toHaveValue('www 60 A 203.0.113.1');
  });
});
