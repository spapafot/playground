import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../../ec2/ec2-paths';
import { CREATE_VPC_MORE_MODE, vpcPaths } from '../vpc-paths';
import {
  createResourceMap,
  createVpcDetail,
  VPC_ID,
  vpcApi,
  VPCS_API,
} from '../vpcs/vpc-test-data';
import type { VpcWorkflowResult } from './create-vpc-api';

const WORKFLOWS_API = '/api/vpc/vpc-workflows';
const ZONES_API = '/api/ec2/network/availability-zones';

const availabilityZones = ['a', 'b', 'c'].map((letter, index) => ({
  zoneName: `us-east-1${letter}`,
  zoneId: `use1-az${index + 1}`,
  zoneType: 'availability-zone',
  state: 'available',
  regionName: 'us-east-1',
}));

const workflow: VpcWorkflowResult = {
  vpcId: VPC_ID,
  status: 'failed',
  steps: [
    { label: 'Create VPC', resourceId: VPC_ID, status: 'complete' },
    { label: 'Create subnet', resourceId: 'subnet-0aaa', status: 'complete' },
    {
      label: 'Create subnet',
      status: 'failed',
      error: 'The CIDR conflicts with another subnet',
    },
    { label: 'Create internet gateway', status: 'not-started' },
  ],
};

function mockCreate(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [ZONES_API]: { body: { availabilityZones } },
    [`POST ${VPCS_API}`]: { status: 201, body: { vpc: createVpcDetail() } },
    [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail() } },
    [vpcApi(VPC_ID, '/resource-map')]: { body: { resourceMap: createResourceMap() } },
    ...routes,
  });
}

describe('CreateVpcPage', () => {
  describe('when "VPC only" is chosen', () => {
    it('should create the VPC with its settings and open its details', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreate();
      renderApp(vpcPaths.createVpc());
      await screen.findByRole('heading', { level: 1, name: /Create VPC/ });

      // Act
      await user.type(screen.getByPlaceholderText('my-vpc-01'), 'lc-vpc-a-app');
      await user.type(screen.getByPlaceholderText('10.0.0.0/24'), '10.200.0.0/16');
      await user.click(screen.getByRole('radio', { name: 'Amazon-provided IPv6 CIDR block' }));
      await user.click(screen.getByRole('radio', { name: /Enforce mode/ }));
      await user.click(screen.getByRole('button', { name: 'Add tag' }));
      await user.type(screen.getByPlaceholderText('Enter key'), 'team');
      await user.type(screen.getByPlaceholderText('Enter value'), 'web');
      await user.click(screen.getByRole('button', { name: 'Create VPC' }));

      // Assert
      expect(
        await screen.findByText(`You successfully created ${VPC_ID} / lc-vpc-a-app`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', VPCS_API)).toEqual([
        {
          name: 'lc-vpc-a-app',
          cidrBlock: '10.200.0.0/16',
          amazonProvidedIpv6CidrBlock: true,
          tenancy: 'default',
          encryptionControl: 'enforce',
          tags: [{ key: 'team', value: 'web' }],
        },
      ]);
      expect(await screen.findByRole('heading', { level: 1, name: VPC_ID })).toBeInTheDocument();
    });

    it('should show the size constraint error and send nothing for a /8 block', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreate();
      renderApp(vpcPaths.createVpc());
      await screen.findByRole('heading', { level: 1, name: /Create VPC/ });

      // Act
      await user.type(screen.getByPlaceholderText('10.0.0.0/24'), '10.0.0.0/8');
      await user.click(screen.getByRole('button', { name: 'Create VPC' }));

      // Assert
      expect(screen.getAllByText('CIDR block size must be between /16 and /28.')).toHaveLength(2);
      expect(getRequestBodies(fetchMock, 'POST', VPCS_API)).toEqual([]);
    });

    it('should not create anything when Enter is pressed in a field', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreate();
      renderApp(vpcPaths.createVpc());
      await screen.findByRole('heading', { level: 1, name: /Create VPC/ });

      // Act
      await user.type(screen.getByPlaceholderText('10.0.0.0/24'), '10.200.0.0/16{Enter}');

      // Assert
      expect(getRequestBodies(fetchMock, 'POST', VPCS_API)).toEqual([]);
    });

    it('should report the emulator error and stay on the form', async () => {
      // Arrange
      const user = userEvent.setup();
      mockCreate({
        [`POST ${VPCS_API}`]: {
          status: 400,
          body: errorBody('InvalidVpc.Range', "The CIDR '10.200.0.0/16' is invalid."),
        },
      });
      renderApp(vpcPaths.createVpc());
      await screen.findByRole('heading', { level: 1, name: /Create VPC/ });

      // Act
      await user.type(screen.getByPlaceholderText('10.0.0.0/24'), '10.200.0.0/16');
      await user.click(screen.getByRole('button', { name: 'Create VPC' }));

      // Assert
      expect(await screen.findByText('Failed to create VPC')).toBeInTheDocument();
      expect(screen.getByText("The CIDR '10.200.0.0/16' is invalid.")).toBeInTheDocument();
    });
  });

  describe('when "VPC and more" is chosen', () => {
    it('should open from ?mode=more with the captured defaults in the Preview', async () => {
      // Arrange
      mockCreate();

      // Act
      renderApp(vpcPaths.createVpc(CREATE_VPC_MORE_MODE));

      // Assert
      expect(await screen.findByRole('radio', { name: 'VPC and more' })).toBeChecked();
      expect(
        await screen.findByRole('button', { name: /project-subnet-public1-us-east-1a/ }),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 4, name: 'Subnets (4)' })).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 4, name: 'Route tables (3)' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 4, name: 'Network connections (2)' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'project-vpce-s3' })).toBeInTheDocument();
      expect(screen.getByText('65,536 IPs')).toBeInTheDocument();
    });

    it('should rename the Preview nodes as the Name tag value changes', async () => {
      // Arrange
      mockCreate();
      renderApp(vpcPaths.createVpc(CREATE_VPC_MORE_MODE));
      const nameInput = await screen.findByRole('textbox', {
        name: 'Name tag auto-generation value',
      });

      // Act
      fireEvent.change(nameInput, { target: { value: 'shop' } });

      // Assert
      expect(await screen.findByRole('button', { name: 'shop-vpc' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'shop-igw' })).toBeInTheDocument();
    });

    it('should switch the URL when the tile changes', async () => {
      // Arrange
      const user = userEvent.setup();
      mockCreate();
      renderApp(vpcPaths.createVpc());

      // Act
      await user.click(await screen.findByRole('radio', { name: 'VPC and more' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 2, name: 'Preview' })).toBeVisible();
      expect(
        screen.getByText(
          'A VPC is an isolated portion of the AWS Cloud populated by AWS objects, such as Amazon EC2 instances. Mouse over a resource to highlight the related resources.',
        ),
      ).toBeInTheDocument();
    });

    it('should say what stays when the workflow stops at a failed step', async () => {
      // Arrange
      const user = userEvent.setup();
      const stopped: VpcWorkflowResult = {
        vpcId: 'vpc-0new',
        status: 'failed',
        steps: [
          { label: 'Create VPC', status: 'complete', resourceId: 'vpc-0new' },
          { label: 'Allocate elastic IP', status: 'complete', resourceId: 'eipalloc-0new' },
          { label: 'Create NAT gateway', status: 'complete', resourceId: 'nat-0new' },
          { label: 'Create NAT gateway', status: 'failed', error: 'The limit is reached.' },
          { label: 'Create S3 endpoint', status: 'not-started' },
        ],
      };
      mockCreate({ [`POST ${WORKFLOWS_API}`]: { status: 201, body: { workflow: stopped } } });
      renderApp(vpcPaths.createVpc(CREATE_VPC_MORE_MODE));
      await screen.findByRole('button', { name: /project-subnet-public1-us-east-1a/ });

      // Act
      await user.click(screen.getByRole('button', { name: 'Create VPC' }));

      // Assert
      expect(
        await screen.findByText('The workflow stopped at the failed step'),
      ).toBeInTheDocument();
      expect(screen.getByText('The limit is reached.')).toBeInTheDocument();
      const notice = screen.getByText(/were created and stay/);
      expect(within(notice).getByRole('link', { name: 'Elastic IPs' })).toHaveAttribute(
        'href',
        ec2Paths.elasticIps,
      );
      expect(screen.getByRole('link', { name: 'nat-0new' })).toHaveAttribute(
        'href',
        '/vpc/nat-gateways/nat-0new',
      );
    });

    it('should run the workflow with the form values and show its steps', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreate({
        [`POST ${WORKFLOWS_API}`]: { status: 201, body: { workflow } },
      });
      renderApp(vpcPaths.createVpc(CREATE_VPC_MORE_MODE));
      await screen.findByRole('button', { name: /project-subnet-public1-us-east-1a/ });

      // Act
      await user.click(screen.getByRole('button', { name: 'Zonal' }));
      await user.click(screen.getByRole('radio', { name: 'Amazon-provided IPv6 CIDR block' }));
      const egressOnly = screen.getByRole('toolbar', { name: 'Egress-only internet gateway' });
      await user.click(within(egressOnly).getByRole('button', { name: 'Yes' }));
      await user.click(screen.getByRole('button', { name: 'Create VPC' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Create VPC workflow' }),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', WORKFLOWS_API)).toEqual([
        {
          namePrefix: 'project',
          cidrBlock: '10.0.0.0/16',
          tenancy: 'default',
          encryptionControl: 'none',
          availabilityZones: ['us-east-1a', 'us-east-1b'],
          publicSubnetCidrs: ['10.0.0.0/20', '10.0.16.0/20'],
          privateSubnetCidrs: ['10.0.128.0/20', '10.0.144.0/20'],
          natGateways: 'zonal',
          vpcEndpoints: 's3-gateway',
          ipv6: 'amazon',
          egressOnlyInternetGateway: true,
          dnsHostnames: true,
          dnsResolution: true,
          tags: [],
        },
      ]);
      const steps = within(screen.getByRole('list', { name: 'Workflow steps' }));
      expect(steps.getByRole('link', { name: VPC_ID })).toHaveAttribute(
        'href',
        `/vpc/vpcs/${VPC_ID}`,
      );
      expect(steps.getByText('The CIDR conflicts with another subnet')).toBeInTheDocument();
      expect(steps.getByText('Create internet gateway')).toBeInTheDocument();
      expect(screen.getByText('Failed')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'View VPC' })).toBeInTheDocument();
    });

    it('should disable Zonal NAT gateways without public subnets', async () => {
      // Arrange
      const user = userEvent.setup();
      mockCreate();
      renderApp(vpcPaths.createVpc(CREATE_VPC_MORE_MODE));
      const publicSubnets = await screen.findByRole('toolbar', {
        name: 'Number of public subnets',
      });

      // Act
      await user.click(within(publicSubnets).getByRole('button', { name: '0' }));

      // Assert
      expect(screen.getByRole('button', { name: 'Zonal' })).toBeDisabled();
      expect(screen.getByRole('heading', { level: 4, name: 'Subnets (2)' })).toBeInTheDocument();
    });

    it('should not offer a zone that another AZ already uses', async () => {
      // Arrange
      const user = userEvent.setup();
      mockCreate();
      renderApp(vpcPaths.createVpc(CREATE_VPC_MORE_MODE));
      await user.click(await screen.findByRole('button', { name: 'Customize AZs' }));

      // Act
      await user.click(screen.getByRole('button', { name: /Second availability zone/ }));

      // Assert
      const options = screen.getAllByRole('option').map((option) => option.textContent ?? '');
      expect(options.some((text) => text.includes('us-east-1b'))).toBe(true);
      expect(options.some((text) => text.includes('us-east-1c'))).toBe(true);
      expect(options.some((text) => text.includes('us-east-1a'))).toBe(false);
    });

    it('should refuse a Name tag among the additional tags', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreate();
      renderApp(vpcPaths.createVpc(CREATE_VPC_MORE_MODE));
      await screen.findByRole('button', { name: /project-subnet-public1-us-east-1a/ });
      await user.click(screen.getByRole('button', { name: 'Additional tags' }));
      await user.click(screen.getByRole('button', { name: 'Add new tag' }));

      // Act
      await user.type(screen.getByPlaceholderText('Enter key'), 'Name');
      await user.click(screen.getByRole('button', { name: 'Create VPC' }));

      // Assert
      expect(screen.getByText('Do not set the Name tag here.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', WORKFLOWS_API)).toEqual([]);
    });
  });
});
