import { screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  DEFAULT_GROUP_ID,
  emptyTemplateData,
  launchApiUrls,
  launchFormRoutes,
  launchTemplate,
  SUBNET_A,
  SUBNET_C,
  TEMPLATE_ID,
  VPC_ID,
} from '../launch/launch-test-data';
import { image } from '../volumes/ebs-test-data';
import { spotRequestPaths } from './spot-requests-paths';
import { createFleetRequest, FLEET_ID } from './spot-requests-test-data';

const API = '/api/ec2/spot-requests';
const FLEETS_API = `${API}/fleets`;
const SCORES_API = `${API}/placement-scores`;
const ROLE = { name: 'team-fleet', arn: 'arn:aws:iam::000000000000:role/team-fleet' };

function mockForms(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...launchFormRoutes(),
    [`${API}/fleet-roles`]: { body: { roles: [ROLE] } },
    [`${API}/regions`]: { body: { regions: ['eu-west-1', 'us-east-1', 'us-west-2'] } },
    [`POST ${FLEETS_API}`]: { status: 201, body: { requestId: FLEET_ID } },
    [`${API}/${FLEET_ID}`]: { body: { spotRequest: createFleetRequest() } },
    ...overrides,
  });
}

/** The button of a select or multiselect, which is named after its label and value. */
async function openSelect(user: UserEvent, label: RegExp): Promise<void> {
  const trigger = screen
    .getAllByLabelText(label, { selector: 'button' })
    .find((button) => button.hasAttribute('aria-haspopup'));
  if (!trigger) throw new Error(`No select ${String(label)}`);
  await user.click(trigger);
}

async function choose(user: UserEvent, label: RegExp, ...options: RegExp[]): Promise<void> {
  await openSelect(user, label);
  for (const option of options) {
    await user.click(await screen.findByRole('option', { name: option }));
  }
  await user.keyboard('{Escape}');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Create Spot Fleet request', () => {
  it('should create a fleet from parameters set by hand', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForms();
    renderApp(spotRequestPaths.createFleet());
    await screen.findByText(new RegExp(image().imageId));
    await screen.findByText(new RegExp(VPC_ID));

    // Act
    await choose(user, /^Security groups/, /default/);
    await choose(user, /^Availability Zone/, /us-east-1a/, /us-east-1c/);
    await choose(user, /^Instance types/, /^t3\.small/);
    await choose(user, /^IAM fleet role/, /team-fleet/);
    await user.click(screen.getByRole('checkbox', { name: 'Maintain target capacity' }));
    await user.click(screen.getByRole('button', { name: 'Launch' }));

    // Assert
    expect(
      await screen.findByText(`Successfully created the Spot Fleet request ${FLEET_ID}`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FLEETS_API)).toEqual([
      {
        launchParameters: {
          imageId: image().imageId,
          securityGroupIds: [DEFAULT_GROUP_ID],
          ebsOptimized: false,
          detailedMonitoring: false,
        },
        pools: [
          { instanceType: 't3.small', subnetId: SUBNET_A },
          { instanceType: 't3.small', subnetId: SUBNET_C },
        ],
        targetCapacity: 1,
        maintain: true,
        allocationStrategy: 'priceCapacityOptimized',
        iamFleetRole: ROLE.arn,
        terminateOnExpiry: false,
        tags: [],
      },
    ]);
  });

  it('should ask for the missing settings instead of sending the request', async () => {
    const user = userEvent.setup();
    const fetchMock = mockForms();
    renderApp(spotRequestPaths.createFleet());
    await screen.findByText(new RegExp(image().imageId));

    await user.click(screen.getByRole('button', { name: 'Launch' }));

    expect(await screen.findByText('Select at least one security group.')).toBeInTheDocument();
    expect(screen.getByText('Select at least one instance type.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', FLEETS_API)).toEqual([]);
  });

  it('should start from the launch template it was opened for', async () => {
    // Arrange
    const user = userEvent.setup();
    const template = launchTemplate(
      emptyTemplateData({ imageId: image().imageId, instanceType: 't3.micro' }),
    );
    const fetchMock = mockForms({
      [launchApiUrls.templates]: { body: { launchTemplates: [template] } },
      [launchApiUrls.template(TEMPLATE_ID)]: { body: { launchTemplate: template } },
    });

    // Act
    renderApp(spotRequestPaths.createFleet({ launchTemplateId: TEMPLATE_ID, version: '1' }));
    expect(await screen.findByRole('radio', { name: /Use a launch template/ })).toBeChecked();
    expect(await screen.findByText('t3.micro')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Launch' }));

    // Assert
    await screen.findByText(`Successfully created the Spot Fleet request ${FLEET_ID}`);
    expect(getRequestBodies(fetchMock, 'POST', FLEETS_API)).toMatchObject([
      {
        launchTemplate: { launchTemplateId: TEMPLATE_ID, version: '1' },
        pools: [{}],
      },
    ]);
  });

  it('should download the request as JSON without sending it', async () => {
    // Arrange
    const user = userEvent.setup();
    const downloaded: Blob[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      downloaded.push(blob as Blob);
      return 'blob:config';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const fetchMock = mockForms({
      [`POST ${FLEETS_API}/config`]: { body: { config: { TargetCapacity: 1 } } },
    });
    renderApp(spotRequestPaths.createFleet());
    await screen.findByText(new RegExp(image().imageId));
    await choose(user, /^Security groups/, /default/);
    await choose(user, /^Instance types/, /^t3\.small/);

    // Act
    await user.click(screen.getByRole('button', { name: 'JSON config' }));

    // Assert
    await waitFor(() => expect(downloaded).toHaveLength(1));
    expect(JSON.parse(await downloaded[0]!.text())).toEqual({ TargetCapacity: 1 });
    expect(getRequestBodies(fetchMock, 'POST', FLEETS_API)).toEqual([]);
  });

  it('should name a launch template of the link that does not exist', async () => {
    // Arrange
    mockForms({
      [launchApiUrls.template(TEMPLATE_ID)]: {
        status: 404,
        body: errorBody('InvalidLaunchTemplateId.NotFound', 'Gone.'),
      },
    });

    // Act
    renderApp(spotRequestPaths.createFleet({ launchTemplateId: TEMPLATE_ID, version: '1' }));

    // Assert
    expect(
      await screen.findByText(
        `The launch template ${TEMPLATE_ID} does not exist in this Region. Select another one.`,
      ),
    ).toBeInTheDocument();
  });

  it('should keep the form and show why the fleet was refused', async () => {
    const user = userEvent.setup();
    mockForms({
      [`POST ${FLEETS_API}`]: {
        status: 400,
        body: errorBody('InvalidSpotFleetRequestConfig', 'The role cannot be used.'),
      },
    });
    renderApp(spotRequestPaths.createFleet());
    await screen.findByText(new RegExp(image().imageId));
    await choose(user, /^Security groups/, /default/);
    await choose(user, /^Instance types/, /^t3\.small/);

    await user.click(screen.getByRole('button', { name: 'Launch' }));

    expect(await screen.findByText('The role cannot be used.')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: /Create Spot Fleet request/ }),
    ).toBeInTheDocument();
  });

  it('should drop the instance types that a newly chosen AMI cannot run on', async () => {
    // Arrange
    const user = userEvent.setup();
    mockForms();
    renderApp(spotRequestPaths.createFleet());
    await screen.findByText(new RegExp(image().imageId));
    await choose(user, /^Instance types/, /^t3\.small/);
    expect(screen.getByRole('button', { name: 'Remove t3.small' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Search for AMI' }));
    // The AMI is chosen already, so its other architecture is taken at once
    await user.click(await screen.findByRole('radio', { name: '64-bit (Arm), uefi' }));

    // Assert
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Remove t3.small' })).not.toBeInTheDocument(),
    );
  });
});

describe('Spot placement score', () => {
  it('should score the chosen types and show the best Region first', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForms({
      [`POST ${SCORES_API}`]: {
        body: {
          scores: [
            { region: 'us-west-2', availabilityZoneId: null, score: 9 },
            { region: 'us-east-1', availabilityZoneId: null, score: 3 },
          ],
        },
      },
    });
    renderApp(spotRequestPaths.placementScore);
    await screen.findByRole('heading', { level: 1, name: /Spot placement score/ });

    // Act
    await choose(user, /^Instance types/, /^t3\.small/);
    await choose(user, /^Regions to evaluate/, /us-west-2/);
    await user.click(screen.getByRole('button', { name: 'Calculate placement scores' }));

    // Assert
    expect(await screen.findByText('9/10')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SCORES_API)).toEqual([
      {
        targetCapacity: 1,
        inVcpus: false,
        instanceTypes: ['t3.small'],
        regions: ['us-east-1', 'us-west-2'],
        perZone: false,
      },
    ]);
  });

  it('should ask for an instance type', async () => {
    const user = userEvent.setup();
    const fetchMock = mockForms();
    renderApp(spotRequestPaths.placementScore);

    await user.click(await screen.findByRole('button', { name: 'Calculate placement scores' }));

    expect(await screen.findByText('Select at least one instance type.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SCORES_API)).toEqual([]);
  });
});

describe('Spot Instance pricing history', () => {
  it('should ask for the prices of the chosen platform', async () => {
    // Arrange
    const user = userEvent.setup();
    const pricesApi = (platform: string) =>
      `${API}/price-history?${new URLSearchParams({
        instanceType: 't3.micro',
        platform,
        days: '7',
      }).toString()}`;
    const fetchMock = mockForms({
      [pricesApi('Linux/UNIX')]: { body: { prices: [] } },
      [pricesApi('Windows')]: { body: { prices: [] } },
    });
    renderApp(spotRequestPaths.pricingHistory);
    await screen.findByRole('heading', { level: 1, name: /Spot Instance pricing history/ });

    // Act
    await choose(user, /^Platform/, /Windows/);

    // Assert
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(pricesApi('Windows')),
    );
  });
});
