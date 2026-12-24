import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { emptyTemplateInterface } from '../launch/launch-test-data';
import { changeSeenByListFirst, refetchShownQueries } from '../row-loss-test-utils';
import {
  launchTemplatesApiUrls,
  TEMPLATE_ID,
  TEMPLATE_NAME,
  twoVersionTemplate,
} from './launch-templates-test-data';

function mockTemplate(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: {
      body: { launchTemplate: twoVersionTemplate() },
    },
    ...routes,
  });
}

function actionsMenu(): HTMLElement {
  const button = screen
    .getAllByRole('button', { name: 'Actions' })
    .find((candidate) => candidate.hasAttribute('aria-haspopup'));
  if (!button) throw new Error('No Actions menu');
  return button;
}

/** The value next to a key-value label. */
function valueOf(label: string): string | null | undefined {
  return screen.getByText(label).closest('dt')?.nextElementSibling?.textContent;
}

async function chooseVersion(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(await screen.findByRole('button', { name: /Version/ }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${label}`) }));
}

describe('LaunchTemplateDetailPage', () => {
  it('should show the template details and its default version first', async () => {
    // Arrange
    mockTemplate();

    // Act
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: `${TEMPLATE_ID} (${TEMPLATE_NAME})` }),
    ).toBeInTheDocument();
    expect(valueOf('Owner')).toBe('000000000000');
    expect(screen.getAllByText('1 (Default)').length).toBeGreaterThan(0);
    expect(screen.getByText('t3.micro')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ami-0000000000000004c' })).toHaveAttribute(
      'href',
      ec2Paths.ami('ami-0000000000000004c'),
    );
  });

  it('should show the chosen version and pass it on to the forms of its actions', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTemplate();
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));

    // Act
    await chooseVersion(user, '2');
    await user.click(actionsMenu());

    // Assert
    expect(screen.getByText('t3.small')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Launch instance from template' })).toHaveAttribute(
      'href',
      `/ec2/instances/launch?launchTemplateId=${TEMPLATE_ID}&version=2`,
    );
    expect(
      screen.getByRole('menuitem', { name: 'Modify template (Create new version)' }),
    ).toHaveAttribute(
      'href',
      `/ec2/launch-templates/${TEMPLATE_ID}/create-version?sourceVersion=2`,
    );
    expect(screen.getByRole('menuitem', { name: 'Create Spot Fleet' })).toHaveAttribute(
      'href',
      `/ec2/spot-requests/create-fleet?launchTemplateId=${TEMPLATE_ID}&version=2`,
    );
    expect(screen.getByRole('menuitem', { name: 'Create Auto Scaling group' })).toHaveAttribute(
      'href',
      `/ec2/auto-scaling-groups/create?launchTemplateId=${TEMPLATE_ID}&version=2`,
    );
  });

  it('should show the version settings in the console tabs', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTemplate();
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Advanced details' }));

    // Assert
    expect(screen.getByText('V2 only (token required)')).toBeInTheDocument();
    expect(screen.getByText(/echo hello/)).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('tab', { name: 'Resource tags' }));

    // Assert
    expect(screen.getByText('instance, volume')).toBeInTheDocument();
  });

  it('should show the Spot, CPU and hostname settings of a version', async () => {
    // Arrange
    const user = userEvent.setup();
    const template = twoVersionTemplate();
    const data = {
      ...template.versions[1]!.data,
      instanceMarketType: 'spot',
      spotOptions: {
        maxPrice: '0.05',
        requestType: 'persistent',
        validUntil: null,
        interruptionBehavior: 'stop',
      },
      cpuOptions: {
        coreCount: 2,
        threadsPerCore: 1,
        nestedVirtualization: 'enabled',
        amdSevSnp: null,
      },
      hostnameOptions: {
        hostnameType: 'resource-name',
        resourceNameDnsARecord: true,
        resourceNameDnsAaaaRecord: false,
      },
    };
    mockTemplate({
      [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: {
        body: {
          launchTemplate: {
            ...template,
            versions: [template.versions[0], { ...template.versions[1], data }],
          },
        },
      },
    });
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Advanced details' }));

    // Assert
    expect(screen.getByText('Spot instances')).toBeInTheDocument();
    expect(
      screen.getByText('Maximum price: 0.05 USD, Persistent, On interruption: Stop'),
    ).toBeInTheDocument();
    expect(screen.getByText('2 cores, 1 thread per core')).toBeInTheDocument();
    expect(screen.getByText('Resource name')).toBeInTheDocument();
  });

  it('should show the stored settings that the forms have no field for', async () => {
    // Arrange
    const user = userEvent.setup();
    const template = twoVersionTemplate();
    const data = {
      ...template.versions[1]!.data,
      networkInterfaces: [
        emptyTemplateInterface({
          listedAddresses: ['172.31.0.9'],
          otherSettings: [{ name: 'PrimaryIpv6', of: null, value: 'true' }],
        }),
      ],
      otherSettings: [
        { name: 'KernelId', of: null, value: 'aki-0a' },
        { name: 'NoDevice', of: '/dev/sdf', value: 'true' },
        // Shown as the security groups of the version
        { name: 'SecurityGroups', of: null, value: '["web"]' },
      ],
    };
    mockTemplate({
      [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: {
        body: {
          launchTemplate: {
            ...template,
            versions: [template.versions[0], { ...template.versions[1], data }],
          },
        },
      },
    });
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Advanced details' }));

    // Assert
    expect(valueOf('Other settings')).toBe(
      [
        'KernelId: aki-0a',
        'NoDevice of /dev/sdf: true',
        'PrimaryIpv6 of device index 0: true',
        'Addresses of device index 0: 172.31.0.9',
      ].join(''),
    );
  });

  it('should link the Capacity Reservation of a version', async () => {
    // Arrange
    const user = userEvent.setup();
    const template = twoVersionTemplate();
    const data = {
      ...template.versions[1]!.data,
      instanceMarketType: 'capacity-block',
      capacityReservationId: 'cr-0a',
    };
    mockTemplate({
      [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: {
        body: {
          launchTemplate: {
            ...template,
            versions: [template.versions[0], { ...template.versions[1], data }],
          },
        },
      },
    });
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Advanced details' }));

    // Assert
    expect(screen.getByText('Capacity Blocks')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'cr-0a' })).toHaveAttribute(
      'href',
      '/ec2/capacity-reservations/cr-0a',
    );
  });

  it('should keep Delete template version off for the default version', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTemplate();
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));
    await screen.findByText('t3.micro');

    // Act
    await user.click(actionsMenu());

    // Assert
    expect(screen.getByRole('menuitem', { name: /Delete template version/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: /Set default version/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should make the chosen version the default version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTemplate({
      [`PUT ${launchTemplatesApiUrls.defaultVersion(TEMPLATE_ID)}`]: { status: 204 },
    });
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));
    await chooseVersion(user, '2');
    await user.click(actionsMenu());
    await user.click(screen.getByRole('menuitem', { name: 'Set default version' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Set default version' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Set as default version' }));

    // Assert
    expect(
      await screen.findByText(
        `Successfully set version 2 as the default version of ${TEMPLATE_NAME}.`,
      ),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', launchTemplatesApiUrls.defaultVersion(TEMPLATE_ID)),
    ).toEqual([{ versionNumber: 2 }]);
  });

  it('should delete a version that is not the default one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTemplate({
      [`DELETE ${launchTemplatesApiUrls.version(TEMPLATE_ID, 2)}`]: { status: 204 },
    });
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));
    await chooseVersion(user, '2');
    await user.click(actionsMenu());
    await user.click(screen.getByRole('menuitem', { name: 'Delete template version' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete template version' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Successfully deleted version 2 of ${TEMPLATE_NAME}.`),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url) === launchTemplatesApiUrls.version(TEMPLATE_ID, 2) &&
            (init as RequestInit | undefined)?.method === 'DELETE',
        ),
      ).toBe(true),
    );
  });

  it('should name the deleted version when the page drops it before the answer', async () => {
    // Arrange
    const user = userEvent.setup();
    const template = twoVersionTemplate();
    const fetchMock = mockTemplate({
      [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: () => ({ body: { launchTemplate: template } }),
      [`DELETE ${launchTemplatesApiUrls.version(TEMPLATE_ID, 2)}`]: changeSeenByListFirst(() => {
        template.versions = template.versions.filter((item) => item.versionNumber !== 2);
      }),
    });
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));
    await chooseVersion(user, '2');
    await user.click(actionsMenu());
    await user.click(screen.getByRole('menuitem', { name: 'Delete template version' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete template version' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Successfully deleted version 2 of ${TEMPLATE_NAME}.`),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(([, init]) => (init as RequestInit)?.method === 'DELETE'),
    ).toHaveLength(1);
  });

  it.each([
    ['Set default version', 'Set as default version', 'PUT'],
    ['Delete template version', 'Delete', 'DELETE'],
  ])(
    'should keep "%s" on its version when a refresh drops that version',
    async (action, confirmLabel, method) => {
      // Arrange
      const user = userEvent.setup();
      const template = twoVersionTemplate();
      const notFound = {
        status: 404,
        body: errorBody('InvalidLaunchTemplateId.VersionNotFound', 'No such version.'),
      };
      const fetchMock = mockTemplate({
        [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: () => ({
          body: { launchTemplate: template },
        }),
        [`PUT ${launchTemplatesApiUrls.defaultVersion(TEMPLATE_ID)}`]: notFound,
        [`DELETE ${launchTemplatesApiUrls.version(TEMPLATE_ID, 2)}`]: notFound,
      });
      renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));
      await chooseVersion(user, '2');
      await user.click(actionsMenu());
      await user.click(screen.getByRole('menuitem', { name: action }));
      const dialog = within(await screen.findByRole('dialog', { name: action }));

      // Act: the version is deleted elsewhere while the dialog is open
      template.versions = template.versions.filter((item) => item.versionNumber !== 2);
      refetchShownQueries();
      await screen.findByText('t3.micro');
      await user.click(dialog.getByRole('button', { name: confirmLabel }));

      // Assert
      expect(await screen.findByText('No such version.')).toBeInTheDocument();
      const [url, init] =
        fetchMock.mock.calls.find(
          ([, request]) => (request as RequestInit | undefined)?.method === method,
        ) ?? [];
      expect(method === 'PUT' ? (init as RequestInit).body : String(url)).toContain(
        method === 'PUT' ? '"versionNumber":2' : '/versions/2',
      );
    },
  );

  it('should return to the list after deleting the template', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTemplate({
      [`DELETE ${launchTemplatesApiUrls.detail(TEMPLATE_ID)}`]: { status: 204 },
      [launchTemplatesApiUrls.list]: { body: { launchTemplates: [] } },
    });
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));
    await user.click(await screen.findByRole('button', { name: 'Delete template' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete launch template' }));

    // Act
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'EC2 launch templates' }),
    ).toBeInTheDocument();
  });

  it('should show the not-found state for an unknown template', async () => {
    // Arrange
    mockApi({
      [launchTemplatesApiUrls.detail(TEMPLATE_ID)]: {
        status: 404,
        body: errorBody('NOT_FOUND', 'The specified launch template does not exist.'),
      },
    });

    // Act
    renderApp(ec2Paths.launchTemplate(TEMPLATE_ID));

    // Assert
    expect(await screen.findByText('Launch template not found')).toBeInTheDocument();
    expect(
      screen.getByText(`The launch template ${TEMPLATE_ID} does not exist in this Region.`),
    ).toBeInTheDocument();
  });
});
