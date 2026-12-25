import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { openSelect } from '../groups/groups-test-data';
import {
  createOffering,
  createReservedInstance,
  OFFERING_ID,
  THREE_YEARS,
} from './reservations-test-data';

const LIST_API = '/api/rds/reserved-instances';
const PRODUCTS_API = '/api/rds/reserved-offerings/products';
const OFFERINGS_API = '/api/rds/reserved-offerings?product=postgresql';

function purchaseRoutes() {
  return {
    [PRODUCTS_API]: { body: { products: ['mysql', 'postgresql'] } },
    [OFFERINGS_API]: {
      body: {
        offerings: [
          createOffering({ offeringId: 'none-upfront' }),
          createOffering({
            offeringId: OFFERING_ID,
            offeringType: 'All Upfront',
            fixedPrice: 99.74,
            hourlyPrice: 0,
          }),
          createOffering({ offeringId: 'three-years', durationSeconds: THREE_YEARS }),
        ],
      },
    },
    [LIST_API]: { body: { reservedInstances: [createReservedInstance()] } },
  };
}

async function chooseClass(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Product description/ })).toBeEnabled(),
  );
  const products = await openSelect(user, /Product description/);
  await user.click(await products.findByText('postgresql'));
  const classes = await openSelect(user, /DB instance class/);
  await user.click(await classes.findByText('db.t3.micro'));
}

describe('Reserved instances', () => {
  it('should list the reservations and open one', async () => {
    const user = userEvent.setup();
    mockApi({
      ...purchaseRoutes(),
      [`${LIST_API}/orders-reserved`]: { body: { reservedInstance: createReservedInstance() } },
    });
    renderApp('/rds/reserved-instances');

    await user.click(await screen.findByRole('link', { name: 'orders-reserved' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'orders-reserved' }),
    ).toBeInTheDocument();
    expect(screen.getByText('$199.48')).toBeInTheDocument();
    expect(screen.getByText('1 year')).toBeInTheDocument();
  });

  it('should say that a reservation does not exist', async () => {
    mockApi({
      [`${LIST_API}/gone`]: {
        status: 404,
        body: errorBody('ReservedDBInstanceNotFoundFault', 'ReservedDBInstance gone not found.'),
      },
    });

    renderApp('/rds/reserved-instances/gone');

    expect(await screen.findByText('Reserved instance not found')).toBeInTheDocument();
  });

  it('should purchase the offering with the chosen terms and show its price', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...purchaseRoutes(),
      [`POST ${LIST_API}`]: {
        status: 201,
        body: { reservedInstance: createReservedInstance() },
      },
    });
    renderApp('/rds/reserved-instances/purchase');
    await chooseClass(user);

    // Act
    await user.click(screen.getByRole('radio', { name: 'All Upfront' }));
    const count = screen.getByRole('spinbutton', { name: 'Number of DB instances' });
    await user.clear(count);
    await user.type(count, '2');
    expect(screen.getByText('$199.48')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /Reservation ID/ }), 'orders-reserved');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    // Assert
    expect(await screen.findByText('Successfully purchased orders-reserved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([
      {
        offeringId: OFFERING_ID,
        reservedInstanceId: 'orders-reserved',
        instanceCount: 2,
        tags: [],
      },
    ]);
  });

  it('should send nothing for terms that RDS does not sell', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(purchaseRoutes());
    renderApp('/rds/reserved-instances/purchase');
    await chooseClass(user);

    await user.click(screen.getByRole('radio', { name: 'Multi-AZ DB instance' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(
      await screen.findByText('RDS has no offering with these terms. Choose other terms.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([]);
  });

  it('should keep the form open with the reason of a refused purchase', async () => {
    const user = userEvent.setup();
    mockApi({
      ...purchaseRoutes(),
      [`POST ${LIST_API}`]: {
        status: 400,
        body: errorBody('ReservedDBInstanceQuotaExceededFault', 'The quota is 40.'),
      },
    });
    renderApp('/rds/reserved-instances/purchase');
    await chooseClass(user);

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('The quota is 40.')).toBeInTheDocument();
    const heading = screen.getByRole('heading', { level: 1 });
    expect(within(heading).getByText('Purchase Reserved DB Instance')).toBeInTheDocument();
  });
});
