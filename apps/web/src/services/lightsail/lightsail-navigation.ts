import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import { lightsailPaths } from './lightsail-paths';

function link(text: string, href: string): SideNavigationProps.Link {
  return { type: 'link', text, href };
}

/**
 * The console's side navigation (docs/screens/lightsail.md "Shared chrome") with only what
 * Playground builds, in console order. Left out: Lightsail web addresses (the emulator has no
 * web address operations), Documentation, Lightsail for Research and Get the mobile app.
 */
export function buildLightsailNavItems(): SideNavigationProps.Item[] {
  return [
    link('Getting started', lightsailPaths.gettingStarted),
    link('Instances', lightsailPaths.instances),
    link('Containers', lightsailPaths.containers),
    link('Databases', lightsailPaths.databases),
    link('Networking', lightsailPaths.networking),
    link('Storage', lightsailPaths.storage),
    link('Domains & DNS', lightsailPaths.domains),
    link('Snapshots', lightsailPaths.snapshots),
    { type: 'divider' },
    link('Certificates', lightsailPaths.certificates),
    link('Exports', lightsailPaths.exports),
    link('Alarm notifications', lightsailPaths.notifications),
  ];
}
