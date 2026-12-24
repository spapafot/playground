import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import { describe, expect, it } from 'vitest';

import { findActiveNavigationHref, findActiveRoute } from '../../shell/active-route';
import { ec2Paths } from './ec2-paths';
import { ec2Service } from './ec2-service';

/** Resolves the route the way the shell does, from the raw, still encoded pathname. */
function findRoute(pathname: string) {
  const activeRoute = findActiveRoute(pathname);
  if (activeRoute?.service.id !== 'ec2') throw new Error(`No EC2 route for ${pathname}`);
  return activeRoute;
}

function titleOf(pathname: string): string {
  const { route, params } = findRoute(pathname);
  return route.pageTitle(params, new URLSearchParams());
}

function crumbsOf(pathname: string): string[] {
  const { route, params } = findRoute(pathname);
  return route.breadcrumbs(params, new URLSearchParams()).map((crumb) => crumb.text);
}

function linkTexts(items: ReadonlyArray<SideNavigationProps.Item>): string[] {
  return items.flatMap((item) => [
    ...('href' in item ? [item.text] : []),
    ...('items' in item ? linkTexts(item.items) : []),
  ]);
}

describe('ec2Service', () => {
  it('should list only the side navigation items Playground builds, in the console order', () => {
    // Act
    const sections = ec2Service.navItems.flatMap((item) =>
      item.type === 'section' ? [item.text] : [],
    );

    // Assert
    expect(sections).toEqual([
      'Instances',
      'Images',
      'Elastic Block Store',
      'Network & Security',
      'Load Balancing',
      'Auto Scaling',
    ]);
    expect(linkTexts(ec2Service.navItems)).toEqual([
      'Dashboard',
      'Instances',
      'Instance Types',
      'Launch Templates',
      'Spot Requests',
      'Reserved Instances',
      'Dedicated Hosts',
      'Capacity Reservations',
      'AMIs',
      'AMI Catalog',
      'Volumes',
      'Snapshots',
      'Security Groups',
      'Elastic IPs',
      'Placement Groups',
      'Key Pairs',
      'Network Interfaces',
      'Load Balancers',
      'Target Groups',
      'Trust Stores',
      'Auto Scaling Groups',
      'Settings',
    ]);
  });

  it('should keep the list link active on detail and create pages', () => {
    expect(findActiveNavigationHref(ec2Service.navItems, ec2Paths.instance('i-0abc'))).toBe(
      ec2Paths.instances,
    );
    expect(findActiveNavigationHref(ec2Service.navItems, ec2Paths.createVolume)).toBe(
      ec2Paths.volumes,
    );
  });

  it('should match "launch" before an instance ID', () => {
    expect(titleOf(ec2Paths.launchInstancePattern)).toBe('Launch an instance');
    expect(crumbsOf(ec2Paths.launchInstancePattern)).toEqual(['Instances', 'Launch an instance']);
    expect(findRoute(ec2Paths.launchInstancePattern).route.closesNavigation).toBe(true);
    expect(titleOf(ec2Paths.instance('i-0abc'))).toBe('Instance details');
    expect(crumbsOf(ec2Paths.instance('i-0abc'))).toEqual(['Instances', 'i-0abc']);
  });

  it('should match the create pages before the pages of one resource', () => {
    expect(titleOf(ec2Paths.createVolume)).toBe('Create volume');
    expect(titleOf(ec2Paths.createSnapshot)).toBe('Create snapshot');
    expect(titleOf(ec2Paths.createSecurityGroup)).toBe('Create security group');
    expect(titleOf(ec2Paths.allocateElasticIp)).toBe('Allocate Elastic IP address');
    expect(titleOf(ec2Paths.createLaunchTemplate())).toBe('Create launch template');
    expect(titleOf(ec2Paths.createNetworkInterface)).toBe('Create network interface');
    expect(titleOf(ec2Paths.createTargetGroup)).toBe('Create target group');
    expect(titleOf(ec2Paths.createAutoScalingGroup)).toBe('Create Auto Scaling group');
  });

  it('should route the type chooser and the four load balancer forms before a name', () => {
    expect(titleOf(ec2Paths.createLoadBalancer)).toBe('Compare and select load balancer');
    expect(titleOf(ec2Paths.createApplicationLoadBalancer)).toBe(
      'Create application load balancer',
    );
    expect(titleOf(ec2Paths.createNetworkLoadBalancer)).toBe('Create network load balancer');
    expect(titleOf(ec2Paths.createGatewayLoadBalancer)).toBe('Create gateway load balancer');
    expect(titleOf(ec2Paths.createClassicLoadBalancer)).toBe('Create classic load balancer');
    // The last crumb repeats the form's heading, which capitalises the product name
    expect(crumbsOf(ec2Paths.createClassicLoadBalancer)).toEqual([
      'Load balancers',
      'Create Classic Load Balancer',
    ]);
  });

  it('should keep ?type=classic in the breadcrumb of a Classic Load Balancer', () => {
    // Arrange
    const { route, params } = findRoute(ec2Paths.loadBalancer('web'));

    // Act
    const crumbs = route.breadcrumbs(params, new URLSearchParams('type=classic'));

    // Assert
    expect(crumbs.at(-1)).toEqual({ text: 'web', href: '/ec2/load-balancers/web?type=classic' });
  });

  it('should title the list pages like the console', () => {
    expect(titleOf(ec2Paths.dashboard)).toBe('Dashboard');
    expect(titleOf(ec2Paths.instances)).toBe('Instances');
    expect(titleOf(ec2Paths.instanceTypes)).toBe('Instance types');
    expect(titleOf(ec2Paths.launchTemplates)).toBe('Launch templates');
    expect(titleOf(ec2Paths.amis)).toBe('AMIs');
    expect(titleOf(ec2Paths.amiCatalog)).toBe('AMI Catalog');
    expect(titleOf(ec2Paths.securityGroups)).toBe('Security Groups');
    expect(titleOf(ec2Paths.elasticIps)).toBe('Elastic IP addresses');
    expect(titleOf(ec2Paths.keyPairs)).toBe('Key pairs');
    expect(titleOf(ec2Paths.autoScalingGroups)).toBe('Auto Scaling groups');
    expect(titleOf(ec2Paths.settings)).toBe('Settings');
  });

  it('should decode names with special characters in titles and breadcrumbs', () => {
    // Arrange
    const groupName = 'web+api@blue';

    // Act
    const crumbs = crumbsOf(ec2Paths.autoScalingGroup(groupName));

    // Assert
    expect(crumbs).toEqual(['Auto Scaling groups', groupName]);
    expect(titleOf(ec2Paths.autoScalingGroup(groupName))).toBe(groupName);
  });

  it('should close the side navigation on every form page', () => {
    const formPaths = [
      ec2Paths.createVolume,
      ec2Paths.createKeyPair,
      ec2Paths.importKeyPair,
      ec2Paths.editInboundRules('sg-0abc'),
      ec2Paths.createApplicationLoadBalancer,
      ec2Paths.createClassicLoadBalancer,
    ];
    for (const path of formPaths) {
      expect(findRoute(path).route.closesNavigation, path).toBe(true);
    }
    expect(findRoute(ec2Paths.volumes).route.closesNavigation).toBeUndefined();
  });
});

describe('ec2Paths', () => {
  it('should put the launch prefill options in the query string', () => {
    expect(ec2Paths.launchInstance()).toBe('/ec2/instances/launch');
    expect(ec2Paths.launchInstance({ launchTemplateId: 'lt-0abc', version: '2' })).toBe(
      '/ec2/instances/launch?launchTemplateId=lt-0abc&version=2',
    );
    expect(ec2Paths.createLaunchTemplate({ imageId: 'ami-0abc' })).toBe(
      '/ec2/launch-templates/create?imageId=ami-0abc',
    );
  });

  it('should encode IDs and names as one path segment', () => {
    expect(ec2Paths.loadBalancer('my/lb')).toBe('/ec2/load-balancers/my%2Flb');
    expect(ec2Paths.loadBalancer('web', { classic: true })).toBe(
      '/ec2/load-balancers/web?type=classic',
    );
    expect(ec2Paths.editOutboundRules('sg-0abc')).toBe(
      '/ec2/security-groups/sg-0abc/outbound-rules',
    );
  });
});
