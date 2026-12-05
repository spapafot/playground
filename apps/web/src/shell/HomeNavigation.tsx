import SideNavigation, {
  type SideNavigationProps,
} from '@cloudscape-design/components/side-navigation';

import { useFollowLink } from '../components/RouterLink';
import { CONSOLE_HOME_TITLE } from '../pages/dashboard/console-home-title';
import { findServicesInCategory, REGISTERED_CATEGORIES } from './service-categories';

const HOME_NAVIGATION_ITEMS: SideNavigationProps.Item[] = REGISTERED_CATEGORIES.map((category) => ({
  type: 'section',
  text: category,
  items: findServicesInCategory(category).map((service) => ({
    type: 'link',
    text: service.fullName,
    href: service.homePath,
  })),
}));

/** Side navigation of Console Home: the services of Playground, grouped like the Services menu. */
export function HomeNavigation() {
  const followLink = useFollowLink();

  return (
    <SideNavigation
      header={{ text: CONSOLE_HOME_TITLE, href: '/' }}
      items={HOME_NAVIGATION_ITEMS}
      activeHref="/"
      onFollow={followLink}
    />
  );
}
