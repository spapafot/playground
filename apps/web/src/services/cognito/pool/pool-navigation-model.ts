import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import type { ReactNode } from 'react';
import { matchPath } from 'react-router-dom';

import type { Breadcrumb } from '../../types';
import { cognitoPaths, type PoolSection } from '../cognito-paths';
import { isUserPoolId } from '../cognito-queries';

/** Pool routes' breadcrumbs start with "User pools", then the pool itself. */
const POOL_CRUMB_INDEX = 1;
/** A plain string: the router reads parameter names from a literal type and misses this one. */
const POOL_PAGE_PATTERN: string = `${cognitoPaths.poolPattern}/*`;

/** The pool of a pool page; null on the lists and on /user-pools/provisioned-limits. */
export function findPoolIdInPath(pathname: string): string | null {
  const poolId = matchPath(POOL_PAGE_PATTERN, pathname)?.params.poolId;
  return poolId !== undefined && isUserPoolId(poolId) ? poolId : null;
}

/**
 * The console's pool side navigation below the pool switcher, with only the items Playground builds. Left out, as the
 * emulator does not support them: MCP auth and Point-in-time recovery.
 */
export function buildPoolNavItems(poolId: string, newBadge: ReactNode): SideNavigationProps.Item[] {
  const link = (
    text: string,
    section: PoolSection,
    info?: ReactNode,
  ): SideNavigationProps.Link => ({
    type: 'link',
    text,
    href: cognitoPaths.section(poolId, section),
    ...(info ? { info } : {}),
  });
  return [
    { type: 'divider' },
    link('Overview', 'overview'),
    {
      type: 'section',
      text: 'Applications',
      items: [link('App clients', 'appClients'), link('Resource servers', 'resourceServers')],
    },
    {
      type: 'section',
      text: 'User management',
      items: [link('Users', 'users'), link('Groups', 'groups')],
    },
    {
      type: 'section',
      text: 'Authentication',
      items: [
        link('Authentication methods', 'authenticationMethods'),
        link('Sign-in', 'signIn', newBadge),
        link('Sign-up', 'signUp'),
        link('Social and external providers', 'providers'),
        link('Extensions', 'extensions'),
      ],
    },
    {
      type: 'section',
      text: 'Security',
      items: [
        link('AWS WAF', 'awsWaf'),
        link('Threat protection', 'threatProtection'),
        link('Log streaming', 'logStreaming'),
      ],
    },
    {
      type: 'section',
      text: 'Branding',
      items: [
        link('Domain', 'domain'),
        link('Managed login', 'managedLogin', newBadge),
        link('Message templates', 'messageTemplates'),
      ],
    },
    {
      type: 'section',
      text: 'Settings',
      items: [
        link('Feature plan', 'featurePlan'),
        link('Multi-Region replication', 'multiRegionReplication', newBadge),
        link('Tags', 'tags'),
        link('User pool security', 'userPoolSecurity'),
      ],
    },
    { type: 'link', text: 'Identity pools', href: cognitoPaths.identityPools },
  ];
}

/** Turns the pool crumb, which holds the ID, into the pool name once it is loaded. */
export function withPoolNameCrumb(
  items: readonly Breadcrumb[],
  poolName: string | undefined,
): Breadcrumb[] {
  if (poolName === undefined) return [...items];
  return items.map((item, index) =>
    index === POOL_CRUMB_INDEX ? { ...item, text: poolName } : item,
  );
}
