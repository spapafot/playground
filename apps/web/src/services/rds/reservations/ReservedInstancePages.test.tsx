import { screen, waitFor } from '@testing-library/react';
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

async function choose(
  user: ReturnType<typeof userEvent.setup>,
  field: RegExp,
  option: string,
): Promise<void> {
  await waitFor(() => expect(screen.getByRole('button', { name: field })).toBeEnabled());
  const listbox = await openSelect(user, field);
  await user.click(await listbox.findByRole('option', { name: option }));
}

/** Every term but the offering type. */
async function chooseTerms(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { level: 1, name: 'Reserve DB instance' });
  await choose(user, /Engine Type/, 'postgresql');
  await choose(user, /DB instance class/, 'db.t3.micro');
  await user.click(screen.getByRole('radio', { name: 'Single-AZ DB instance' }));
  await choose(user, /^Term/, '1 year');
}

async function openReview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { level: 1, name: 'Review and purchase' });
}

async function acknowledgeAndPurchase(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('checkbox', { name: /I acknowledge/ }));
  await user.click(screen.getByRole('button', { name: 'Purchase' }));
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
    await chooseTerms(user);

    // Act
    await choose(user, /Offering type/, 'All Upfront');
    const count = screen.getByRole('spinbutton', { name: 'Number of DB instances' });
    await user.clear(count);
    await user.type(count, '2');
    await user.type(screen.getByRole('textbox', { name: /Reserved \(ID\)/ }), 'orders-reserved');
    await openReview(user);
    expect(screen.getByText('$199.48')).toBeInTheDocument();
    await acknowledgeAndPurchase(user);

    // Assert
    expect(await screen.findByText('Successfully purchased orders-reserved.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([
      {
        offeringId: OFFERING_ID,
        reservedInstanceId: 'orders-reserved',
        instanceCount: 2,
      },
    ]);
  });

  it('should ask for every term that is still open', async () => {
    const user = userEvent.setup();
    mockApi(purchaseRoutes());
    renderApp('/rds/reserved-instances/purchase');
    await screen.findByRole('heading', { level: 1, name: 'Reserve DB instance' });

    await user.click(screen.getByRole('button', { name: 'Next' }));

    for (const error of [
      'Choose an engine.',
      'Choose an instance class.',
      'Choose a deployment option.',
      'Choose a purchase term.',
      'Choose an offering type.',
    ]) {
      expect(await screen.findByText(error)).toBeInTheDocument();
    }
  });

  it('should not go on with terms that RDS does not sell', async () => {
    const user = userEvent.setup();
    mockApi(purchaseRoutes());
    renderApp('/rds/reserved-instances/purchase');
    await chooseTerms(user);
    await choose(user, /Offering type/, 'All Upfront');

    await user.click(screen.getByRole('radio', { name: 'Multi-AZ DB instance' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(
      await screen.findByText('RDS has no offering with these terms. Choose other terms.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Reserve DB instance' }),
    ).toBeInTheDocument();
  });

  it('should buy nothing before the user acknowledged the cost', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(purchaseRoutes());
    renderApp('/rds/reserved-instances/purchase');
    await chooseTerms(user);
    await choose(user, /Offering type/, 'All Upfront');

    // Act
    await openReview(user);
    await user.click(screen.getByRole('button', { name: 'Purchase' }));

    // Assert
    expect(await screen.findByText('Acknowledge the cost to continue.')).toBeInTheDocument();
    // Per DB instance and in total
    expect(screen.getAllByText('$99.74')).toHaveLength(2);
    expect(screen.getByText(/The emulator bills nothing/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_API)).toEqual([]);
  });

  it('should show the reason of a refused purchase, and not again after a look at the terms', async () => {
    const user = userEvent.setup();
    mockApi({
      ...purchaseRoutes(),
      [`POST ${LIST_API}`]: {
        status: 400,
        body: errorBody('ReservedDBInstanceQuotaExceededFault', 'The quota is 40.'),
      },
    });
    renderApp('/rds/reserved-instances/purchase');
    await chooseTerms(user);
    await choose(user, /Offering type/, 'All Upfront');

    await openReview(user);
    await acknowledgeAndPurchase(user);

    expect(await screen.findByText('The quota is 40.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit reserved DB instance options' }));
    await openReview(user);
    expect(screen.queryByText('The quota is 40.')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /I acknowledge/ })).not.toBeChecked();
  });
});
