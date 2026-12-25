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

async function purchase(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Review purchase' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Review purchase' }));
  await user.click(dialog.getByRole('checkbox', { name: /I acknowledge/ }));
  await user.click(dialog.getByRole('button', { name: 'Purchase' }));
  return dialog;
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
    await purchase(user);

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
    await user.click(screen.getByRole('button', { name: 'Review purchase' }));

    expect(
      await screen.findByText('RDS has no offering with these terms. Choose other terms.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([]);
  });

  it('should buy nothing before the user acknowledged the cost', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(purchaseRoutes());
    renderApp('/rds/reserved-instances/purchase');
    await chooseClass(user);
    await user.click(screen.getByRole('radio', { name: 'All Upfront' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Review purchase' }));

    // Assert
    const dialog = within(await screen.findByRole('dialog', { name: 'Review purchase' }));
    expect(dialog.getByText('$99.74')).toBeInTheDocument();
    expect(dialog.getByText(/The emulator bills nothing/)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Purchase' })).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Review purchase' })).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([]);
  });

  it('should show the reason of a refused purchase in the dialog, and not again when it reopens', async () => {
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

    const dialog = await purchase(user);

    expect(await dialog.findByText('The quota is 40.')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Review purchase' }));
    const reopened = within(await screen.findByRole('dialog', { name: 'Review purchase' }));
    expect(reopened.queryByText('The quota is 40.')).not.toBeInTheDocument();
    expect(reopened.getByRole('checkbox', { name: /I acknowledge/ })).not.toBeChecked();
  });
});
