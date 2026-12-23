import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import type { RouteChromeProps } from '../types';
import { ecrPaths } from './ecr-paths';

export const PRIVATE_REGISTRY_SECTION = 'Private registry';
export const REPOSITORIES_TITLE = 'Repositories';
export const FEATURES_SETTINGS_TITLE = 'Features & Settings';

/** The service side nav: the console's "Private registry" section with only what Playground has. */
export function buildEcrNavItems(repositoryName?: string): SideNavigationProps.Item[] {
  const repositories: SideNavigationProps.Item = repositoryName
    ? {
        type: 'link-group',
        text: REPOSITORIES_TITLE,
        href: ecrPaths.repositories,
        items: [{ type: 'link', text: repositoryName, href: ecrPaths.repository(repositoryName) }],
      }
    : { type: 'link', text: REPOSITORIES_TITLE, href: ecrPaths.repositories };
  return [
    {
      type: 'section',
      text: PRIVATE_REGISTRY_SECTION,
      items: [
        repositories,
        { type: 'link', text: FEATURES_SETTINGS_TITLE, href: ecrPaths.featuresSettings },
      ],
    },
  ];
}

/** Inside a repository the console lists it under "Repositories" as the active link. */
export function RepositoryNavigation({
  params,
  render,
}: RouteChromeProps<SideNavigationProps.Item>) {
  return render(buildEcrNavItems(params.name));
}
