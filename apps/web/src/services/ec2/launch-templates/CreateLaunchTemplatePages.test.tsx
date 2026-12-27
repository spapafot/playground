import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  AL2023_TITLE,
  DEFAULT_GROUP_ID,
  SUBNET_A,
  SUBNET_C,
  TEMPLATE_ID,
  emptyTemplateData,
  emptyTemplateInterface,
  launchApiUrls,
  launchFormRoutes,
  launchTemplate,
} from '../launch/launch-test-data';
import { image, snapshot } from '../volumes/ebs-test-data';
import { launchTemplatePaths } from './launch-template-paths';
import type { LaunchTemplateData } from './launch-templates-types';

/** A stored root volume without encryption. */
const ROOT: LaunchTemplateData['blockDevices'][number] = {
  deviceName: '/dev/xvda',
  snapshotId: null,
  isEbs: true,
  volumeSizeGiB: 8,
  volumeType: 'gp3',
  iops: null,
  throughput: null,
  encrypted: null,
  kmsKeyId: null,
  deleteOnTermination: null,
};

const PUBLIC_IMAGES_URL = '/api/ec2/images?scope=public';

type User = ReturnType<typeof userEvent.setup>;

const CREATED_TEMPLATE = {
  launchTemplateId: TEMPLATE_ID,
  launchTemplateName: 'web-servers',
  defaultVersionNumber: 1,
  latestVersionNumber: 1,
  createTime: null,
  createdBy: null,
  tags: [],
};

async function chooseInstanceType(user: User, instanceType: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: /^Instance type/ }));
  await user.click(
    await screen.findByRole('option', { name: new RegExp(`^${instanceType.replace('.', '\\.')}`) }),
  );
}

describe('CreateLaunchTemplatePage', () => {
  it('should create a template with only the included fields and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({
        [`POST ${launchApiUrls.templates}`]: {
          status: 201,
          body: { launchTemplate: CREATED_TEMPLATE },
        },
        [launchApiUrls.template(TEMPLATE_ID)]: {
          body: { launchTemplate: launchTemplate(emptyTemplateData()) },
        },
      }),
    );
    renderApp(ec2Paths.createLaunchTemplate());
    await user.type(await screen.findByPlaceholderText('MyTemplate'), 'web-servers');
    await user.type(screen.getByPlaceholderText('A prod webserver for MyApp'), 'web');
    await user.click(screen.getByRole('radio', { name: 'Amazon Linux' }));
    await screen.findByText(AL2023_TITLE);
    await chooseInstanceType(user, 't3.small');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create launch template' }));

    // Assert
    expect(
      await screen.findByText(`Successfully created web-servers (${TEMPLATE_ID}).`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.templates)).toEqual([
      {
        launchTemplateName: 'web-servers',
        versionDescription: 'web',
        data: { imageId: 'ami-0000000000000004c', instanceType: 't3.small' },
        tags: [],
      },
    ]);
  });

  it.each([
    ['choose the own AMI of the link', 200, 'ami-0000000000000009a'],
    ['say that the AMI of the link is missing', 404, undefined],
  ])('should %s', async (_name, status, chosenId) => {
    // Arrange
    const user = userEvent.setup();
    const imageId = 'ami-0000000000000009a';
    const fetchMock = mockApi(
      launchFormRoutes({
        [`/api/ec2/images/${imageId}`]: {
          status,
          body:
            status === 200
              ? { image: image({ imageId, name: 'web-server-golden', public: false }) }
              : errorBody('InvalidAMIID.NotFound', 'The image id does not exist'),
        },
        [`POST ${launchApiUrls.templates}`]: {
          status: 201,
          body: { launchTemplate: CREATED_TEMPLATE },
        },
      }),
    );
    renderApp(ec2Paths.createLaunchTemplate({ imageId }));
    await user.type(await screen.findByPlaceholderText('MyTemplate'), 'web-servers');
    const expectedText = chosenId ? 'web-server-golden' : /^The AMI ami-0000000000000009a does not/;
    expect(await screen.findAllByText(expectedText)).not.toHaveLength(0);
    await chooseInstanceType(user, 't3.small');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create launch template' }));

    // Assert
    await screen.findByText(`Successfully created web-servers (${TEMPLATE_ID}).`);
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.templates) as Array<{
      data: { imageId?: string };
    }>;
    expect(body?.data.imageId).toBe(chosenId);
  });

  it('should offer the Quick Start tiles once the AMIs are loaded', async () => {
    const user = userEvent.setup();
    const routes = launchFormRoutes();
    let finishLoading = () => {};
    const loaded = new Promise<void>((resolve) => {
      finishLoading = resolve;
    });
    mockApi({
      ...routes,
      [PUBLIC_IMAGES_URL]: async () => {
        await loaded;
        return routes[PUBLIC_IMAGES_URL] as { body: unknown };
      },
    });
    renderApp(ec2Paths.createLaunchTemplate());

    expect(await screen.findByRole('radio', { name: 'Amazon Linux' })).toBeDisabled();
    const quickStart = within(screen.getByRole('radiogroup', { name: 'Quick Start' }));
    expect(quickStart.getByRole('radio', { name: /^Don't include/ })).toBeEnabled();
    finishLoading();
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Amazon Linux' })).toBeEnabled());
    await user.click(screen.getByRole('radio', { name: 'Amazon Linux' }));

    expect(await screen.findByText(AL2023_TITLE)).toBeVisible();
  });

  it('should start from the settings of the instance it was opened for', async () => {
    // Arrange
    const user = userEvent.setup();
    const instanceId = 'i-0000000000000000a';
    const fetchMock = mockApi(
      launchFormRoutes({
        [`${launchApiUrls.templates}/instance-data/${instanceId}`]: {
          body: {
            data: emptyTemplateData({
              imageId: 'ami-0000000000000004c',
              instanceType: 't3.small',
              keyName: 'deploy',
              securityGroupIds: [DEFAULT_GROUP_ID],
              subnetId: SUBNET_A,
              stopProtection: true,
            }),
          },
        },
        [`POST ${launchApiUrls.templates}`]: {
          status: 201,
          body: { launchTemplate: CREATED_TEMPLATE },
        },
        [launchApiUrls.template(TEMPLATE_ID)]: {
          body: { launchTemplate: launchTemplate(emptyTemplateData()) },
        },
      }),
    );
    renderApp(ec2Paths.createLaunchTemplate({ fromInstanceId: instanceId }));
    await user.type(await screen.findByPlaceholderText('MyTemplate'), 'web-servers');
    expect(screen.getByText(/Its private IP addresses, its IPv6 addresses/)).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create launch template' }));

    // Assert
    await screen.findByText(`Successfully created web-servers (${TEMPLATE_ID}).`);
    const settings = {
      imageId: 'ami-0000000000000004c',
      instanceType: 't3.small',
      keyName: 'deploy',
      subnetId: SUBNET_A,
      securityGroupIds: [DEFAULT_GROUP_ID],
      stopProtection: true,
    };
    // The source lets the API keep what the form has no field for
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.templates)).toMatchObject([
      { source: { instanceId, settings }, data: settings },
    ]);
  });

  it('should open an empty form with the reason when the instance cannot be read', async () => {
    mockApi(
      launchFormRoutes({
        [`${launchApiUrls.templates}/instance-data/i-0a`]: {
          status: 404,
          body: errorBody('InvalidInstanceID.NotFound', 'The instance does not exist.'),
        },
      }),
    );

    renderApp(ec2Paths.createLaunchTemplate({ fromInstanceId: 'i-0a' }));

    expect(
      await screen.findByText(
        'The settings of i-0a could not be copied: The instance does not exist.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText('MyTemplate')).toHaveValue('');
  });

  it('should add a network interface with the chosen subnet', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({
        [`POST ${launchApiUrls.templates}`]: {
          status: 201,
          body: { launchTemplate: CREATED_TEMPLATE },
        },
        [launchApiUrls.template(TEMPLATE_ID)]: {
          body: { launchTemplate: launchTemplate(emptyTemplateData()) },
        },
      }),
    );
    renderApp(ec2Paths.createLaunchTemplate());
    await user.type(await screen.findByPlaceholderText('MyTemplate'), 'web-servers');

    // Act
    await user.click(screen.getByRole('button', { name: /^Subnet/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${SUBNET_A}`) }));
    await user.click(screen.getByText('Advanced network configuration'));
    await user.type(screen.getByRole('spinbutton', { name: 'Secondary IP' }), '2');
    await user.click(screen.getByRole('button', { name: 'Create launch template' }));

    // Assert
    await screen.findByText(`Successfully created web-servers (${TEMPLATE_ID}).`);
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.templates)).toMatchObject([
      { data: { subnetId: SUBNET_A, primaryInterface: { secondaryPrivateIpAddressCount: 2 } } },
    ]);
  });

  it('should include a volume from a snapshot next to the root volume', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      launchFormRoutes({
        '/api/ec2/snapshots?scope=self': {
          body: { snapshots: [snapshot({ snapshotId: 'snap-0a', volumeSizeGiB: 30 })] },
        },
        [`POST ${launchApiUrls.templates}`]: {
          status: 201,
          body: { launchTemplate: CREATED_TEMPLATE },
        },
      }),
    );
    renderApp(ec2Paths.createLaunchTemplate());
    await user.type(await screen.findByPlaceholderText('MyTemplate'), 'web-servers');
    await user.click(screen.getByRole('button', { name: 'Add new volume' }));
    await user.click(screen.getByRole('button', { name: 'Add new volume' }));
    await user.click(screen.getByRole('button', { name: /^Snapshot/ }));
    await user.click(await screen.findByRole('option', { name: /snap-0a/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create launch template' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.templates)).toHaveLength(1),
    );
    const [body] = getRequestBodies(fetchMock, 'POST', launchApiUrls.templates) as Array<{
      data: Record<string, unknown>;
    }>;
    expect(body?.data).toMatchObject({
      rootVolume: { deviceName: '/dev/xvda', sizeGiB: 8 },
      additionalVolumes: [{ deviceName: '/dev/sdf', snapshotId: 'snap-0a', sizeGiB: 30 }],
    });
  });

  it('should refuse a name with spaces and a template that includes nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(launchFormRoutes());
    renderApp(ec2Paths.createLaunchTemplate());
    await user.type(await screen.findByPlaceholderText('MyTemplate'), 'web servers');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create launch template' }));

    // Assert
    expect(
      await screen.findByText(
        'Enter a name of 3 to 128 characters: letters, digits and ( ) . / - _',
      ),
    ).toBeInTheDocument();
    const emptyMessage = 'Include at least one setting in the launch template.';
    expect(screen.getByText(emptyMessage)).toBeInTheDocument();
    const name = screen.getByPlaceholderText('MyTemplate');
    await waitFor(() => expect(name).toHaveFocus());

    // Act
    await user.clear(name);
    await user.type(name, 'web-servers');
    await user.click(screen.getByRole('button', { name: 'Create launch template' }));

    // Assert
    expect(document.activeElement).toContainElement(screen.getByText(emptyMessage));
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.templates)).toEqual([]);
  });

  it('should require an AMI and mark Auto Scaling notes with Auto Scaling guidance', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(launchFormRoutes());
    renderApp(ec2Paths.createLaunchTemplate());
    await user.type(await screen.findByPlaceholderText('MyTemplate'), 'asg-template');

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Provide guidance/ }));
    await chooseInstanceType(user, 't3.micro');
    await user.click(screen.getByRole('button', { name: 'Create launch template' }));

    // Assert
    expect(
      screen.getByText('Application and OS Images (Amazon Machine Image) - required'),
    ).toBeInTheDocument();
    // Only the AMI is required: other fields can still be left out of the template
    const images = within(screen.getByRole('radiogroup', { name: 'Quick Start' }));
    expect(images.queryByRole('radio', { name: "Don't include in launch template" })).toBeNull();
    expect(await screen.findByText('Select an AMI.')).toBeInTheDocument();
    expect(screen.getAllByText('Not applicable for EC2 Auto Scaling').length).toBeGreaterThan(0);
  });

  it('should show a refusal at the top, with the focus, until the next try', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      launchFormRoutes({
        [`POST ${launchApiUrls.templates}`]: {
          status: 409,
          body: errorBody(
            'InvalidLaunchTemplateName.AlreadyExistsException',
            'Launch template name already in use.',
          ),
        },
      }),
    );
    renderApp(ec2Paths.createLaunchTemplate());
    await user.type(await screen.findByPlaceholderText('MyTemplate'), 'web-servers');
    await chooseInstanceType(user, 't3.micro');

    // Act
    const submit = screen.getByRole('button', { name: 'Create launch template' });
    await user.click(submit);

    // Assert
    const message = await screen.findByText('Launch template name already in use.');
    // The button is far below in the Summary
    await waitFor(() => expect(document.activeElement).toContainElement(message));
    expect(submit.closest('form')).toContainElement(message);

    // Act
    await user.clear(screen.getByPlaceholderText('MyTemplate'));
    await user.click(submit);

    // Assert
    expect(message).not.toBeInTheDocument();
  });

  it('should say that the AMI of a link is missing when its ID is not one', async () => {
    // Arrange
    mockApi(launchFormRoutes());

    // Act
    renderApp(ec2Paths.createLaunchTemplate({ imageId: 'nonsense' }));

    // Assert
    expect(await screen.findByText(/^The AMI nonsense does not exist/)).toBeInTheDocument();
  });
});

describe('CreateLaunchTemplateVersionPage', () => {
  const sourceData = emptyTemplateData({
    imageId: 'ami-0000000000000004c',
    instanceType: 't3.micro',
    securityGroupIds: [DEFAULT_GROUP_ID],
    monitoring: true,
  });

  function mockVersionApi(data: LaunchTemplateData = sourceData) {
    return mockApi(
      launchFormRoutes({
        [launchApiUrls.template(TEMPLATE_ID)]: {
          body: { launchTemplate: launchTemplate(data) },
        },
        [`POST ${launchApiUrls.versions(TEMPLATE_ID)}`]: {
          status: 201,
          body: {
            launchTemplateVersion: {
              ...launchTemplate(data).versions[0],
              versionNumber: 2,
              defaultVersion: false,
            },
          },
        },
      }),
    );
  }

  it('should start from the source version and send it as the source', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVersionApi();
    renderApp(launchTemplatePaths.createVersion(TEMPLATE_ID, { sourceVersion: 1 }));
    await screen.findByText(AL2023_TITLE);
    await chooseInstanceType(user, 't3.small');
    await user.type(screen.getByPlaceholderText('A prod webserver for MyApp'), 'bigger');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create template version' }));

    // Assert
    expect(
      await screen.findByText('Successfully created version 2 of web-servers.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.versions(TEMPLATE_ID))).toEqual([
      {
        versionDescription: 'bigger',
        source: {
          launchTemplateId: TEMPLATE_ID,
          version: '1',
          settings: {
            imageId: 'ami-0000000000000004c',
            instanceType: 't3.micro',
            securityGroupIds: [DEFAULT_GROUP_ID],
            monitoring: true,
          },
        },
        data: {
          imageId: 'ami-0000000000000004c',
          instanceType: 't3.small',
          securityGroupIds: [DEFAULT_GROUP_ID],
          monitoring: true,
        },
      },
    ]);
  });

  it('should show a refusal at the top, with the focus', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      launchFormRoutes({
        [launchApiUrls.template(TEMPLATE_ID)]: {
          body: { launchTemplate: launchTemplate(sourceData) },
        },
        [`POST ${launchApiUrls.versions(TEMPLATE_ID)}`]: {
          status: 400,
          body: errorBody('InvalidSubnetID.NotFound', 'The subnet does not exist.'),
        },
      }),
    );
    renderApp(launchTemplatePaths.createVersion(TEMPLATE_ID));
    await screen.findByText(AL2023_TITLE);

    // Act
    const submit = screen.getByRole('button', { name: 'Create template version' });
    await user.click(submit);

    // Assert
    const message = await screen.findByText('The subnet does not exist.');
    await waitFor(() => expect(document.activeElement).toContainElement(message));
    expect(submit.closest('form')).toContainElement(message);
  });

  it('should ask for another version when the source version does not exist', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVersionApi();
    renderApp(launchTemplatePaths.createVersion(TEMPLATE_ID, { sourceVersion: 99 }));
    await screen.findByText(
      'Version 99 of the launch template does not exist. Select another one.',
    );
    await chooseInstanceType(user, 't3.small');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create template version' }));

    // Assert
    const version = screen.getByRole('button', { name: /^Source template version/ });
    await waitFor(() => expect(version).toHaveFocus());
    expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.versions(TEMPLATE_ID))).toEqual([]);
  });

  it('should let the user encrypt the root volume of a template with hibernation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVersionApi({ ...sourceData, hibernation: true, blockDevices: [ROOT] });
    renderApp(launchTemplatePaths.createVersion(TEMPLATE_ID));
    await screen.findByText(AL2023_TITLE);
    expect(screen.getByText('Hibernation needs an encrypted root volume.')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /^Encrypted/ }));
    await user.click(await screen.findByRole('option', { name: 'Encrypted' }));
    await user.click(screen.getByRole('button', { name: 'Create template version' }));

    // Assert
    await screen.findByText('Successfully created version 2 of web-servers.');
    const [body] = getRequestBodies(
      fetchMock,
      'POST',
      launchApiUrls.versions(TEMPLATE_ID),
    ) as Array<{ source: { settings: unknown }; data: unknown }>;
    expect(body?.source.settings).toMatchObject({ rootVolume: { encrypted: false } });
    expect(body?.data).toMatchObject({ rootVolume: { encrypted: true } });
  });

  it('should name the settings without a field, and the addresses that another subnet drops', async () => {
    // Arrange
    const user = userEvent.setup();
    mockVersionApi({
      ...sourceData,
      subnetId: SUBNET_A,
      networkInterfaces: [
        emptyTemplateInterface({ subnetId: SUBNET_A, listedAddresses: ['172.31.0.9'] }),
      ],
      otherSettings: [{ name: 'KernelId', of: null, value: 'aki-0a' }],
    });
    renderApp(launchTemplatePaths.createVersion(TEMPLATE_ID));
    await screen.findByText(AL2023_TITLE);
    expect(
      screen.getByText(/stay as they are: KernelId; 172\.31\.0\.9 of network interface 1\.$/),
    ).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /^Subnet/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${SUBNET_C}`) }));

    // Assert
    expect(screen.getByText(/stay as they are: KernelId\.$/)).toBeInTheDocument();
    expect(
      screen.getByText(
        /leave out addresses that the source lists: 172\.31\.0\.9 of network interface 1\./,
      ),
    ).toBeInTheDocument();
  });

  it('should name the source also when a field of it is no longer included', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockVersionApi();
    renderApp(launchTemplatePaths.createVersion(TEMPLATE_ID));
    await screen.findByText(AL2023_TITLE);
    await user.click(screen.getByText('Advanced details'));
    await user.click(screen.getByRole('button', { name: /^Detailed CloudWatch monitoring/ }));
    await user.click(
      await screen.findByRole('option', { name: "Don't include in launch template" }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create template version' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', launchApiUrls.versions(TEMPLATE_ID))).toEqual([
        {
          // The API takes the monitoring away, and keeps what the form has no field for
          source: {
            launchTemplateId: TEMPLATE_ID,
            version: '1',
            settings: {
              imageId: 'ami-0000000000000004c',
              instanceType: 't3.micro',
              securityGroupIds: [DEFAULT_GROUP_ID],
              monitoring: true,
            },
          },
          data: {
            imageId: 'ami-0000000000000004c',
            instanceType: 't3.micro',
            securityGroupIds: [DEFAULT_GROUP_ID],
          },
        },
      ]),
    );
  });
});
