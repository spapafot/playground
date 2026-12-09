import { Button } from '@aws-amplify/ui-react';
import { useId, useLayoutEffect } from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import { Icon, type IconName } from './Icon';
import { setNavbarCollapsed, setNavbarSectionExpanded, useNavbarState } from './navbar-state';

/** Lucide's chevrons fill 10 of 24 units; at 28 px they match the console's 14 px glyph. */
const NAVBAR_TOGGLE_ICON_SIZE = 28;

interface NavbarLink {
  text: string;
  href: string;
}

interface NavbarTopLink extends NavbarLink {
  kind: 'link';
  icon: IconName;
}

interface NavbarSection {
  kind: 'section';
  id: string;
  text: string;
  icon: IconName;
  links: readonly NavbarLink[];
}

type NavbarItem = NavbarTopLink | NavbarSection;

function appNavbarItems(appId: string): readonly NavbarItem[] {
  return [
    { kind: 'link', text: 'Overview', href: amplifyPaths.overview(appId), icon: 'notepad-text' },
    {
      kind: 'section',
      id: 'hosting',
      text: 'Hosting',
      icon: 'cloud',
      links: [
        { text: 'Access control', href: amplifyPaths.accessControl(appId) },
        { text: 'Build notifications', href: amplifyPaths.notifications(appId) },
        { text: 'Custom domains', href: amplifyPaths.domains(appId) },
        { text: 'Custom headers and cache', href: amplifyPaths.headers(appId) },
        { text: 'Firewall', href: amplifyPaths.firewall(appId) },
        { text: 'Rewrites and redirects', href: amplifyPaths.redirects(appId) },
      ],
    },
    {
      kind: 'section',
      id: 'monitoring',
      text: 'Monitoring',
      icon: 'chart-column',
      links: [
        { text: 'Access logs', href: amplifyPaths.accessLogs(appId) },
        { text: 'Alarms', href: amplifyPaths.alarms(appId) },
        { text: 'Metrics', href: amplifyPaths.metrics(appId) },
      ],
    },
    {
      kind: 'section',
      id: 'app-settings',
      text: 'App settings',
      icon: 'settings',
      links: [
        { text: 'General settings', href: amplifyPaths.generalSettings(appId) },
        { text: 'Branch settings', href: amplifyPaths.branchSettings(appId) },
      ],
    },
  ];
}

function branchNavbarItems(appId: string, branchName: string): readonly NavbarItem[] {
  return [
    {
      kind: 'link',
      text: 'Deployments',
      href: amplifyPaths.deployments(appId, branchName),
      icon: 'cloud',
    },
  ];
}

function allLinks(items: readonly NavbarItem[]): readonly NavbarLink[] {
  return items.flatMap((item) => (item.kind === 'link' ? [item] : item.links));
}

/** A link matches its own page and the pages under it ("general" covers "general/edit"). */
function matchesPath(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The link whose path is the longest prefix of the location, so nested pages stay active. */
function findActiveHref(items: readonly NavbarItem[], pathname: string): string | undefined {
  let activeHref: string | undefined;
  for (const link of allLinks(items)) {
    if (matchesPath(link.href, pathname) && link.href.length > (activeHref?.length ?? -1)) {
      activeHref = link.href;
    }
  }
  return activeHref;
}

function NavLink({
  link,
  icon,
  isActive,
  isChild,
}: {
  link: NavbarLink;
  icon?: IconName;
  isActive: boolean;
  isChild: boolean;
}) {
  return (
    <RouterLink
      to={link.href}
      className={isChild ? 'amplify-nav-link amplify-nav-link--child' : 'amplify-nav-link'}
      aria-current={isActive ? 'page' : undefined}
      data-active={isActive ? '' : undefined}
    >
      {icon && (
        <span className="playground-amplify-nav-link__icon">
          <Icon name={icon} size={16} />
        </span>
      )}
      {link.text}
    </RouterLink>
  );
}

function NavSection({
  section,
  activeHref,
  isExpanded,
}: {
  section: NavbarSection;
  activeHref: string | undefined;
  isExpanded: boolean;
}) {
  const listId = useId();
  const hasActiveLink = section.links.some((link) => link.href === activeHref);
  const classes = ['amplify-nav-expander'];
  if (isExpanded) {
    classes.push('amplify-nav-expander--expanded');
  }
  if (hasActiveLink) {
    classes.push(
      isExpanded ? 'amplify-nav-expander--expandedActive' : 'amplify-nav-expander--active',
    );
  }
  return (
    <li className="playground-amplify-nav-item">
      <button
        type="button"
        className={classes.join(' ')}
        aria-expanded={isExpanded}
        aria-controls={listId}
        onClick={() => setNavbarSectionExpanded(section.id, !isExpanded)}
      >
        <span className="playground-amplify-nav-expander__label">
          <Icon name={section.icon} size={16} />
          {section.text}
        </span>
        <Icon name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} />
      </button>
      <ul className="playground-amplify-nav-group" id={listId} hidden={!isExpanded}>
        {section.links.map((link) => (
          <li key={link.href} className="playground-amplify-nav-item">
            <NavLink link={link} isActive={link.href === activeHref} isChild />
          </li>
        ))}
      </ul>
    </li>
  );
}

export type AmplifyNavbarProps =
  | { nav: 'app'; appId: string; appName?: string }
  | { nav: 'branch'; appId: string; branchName: string };

/**
 * The app's (or the branch's) left navigation: a title with a Close button, then links and
 * expandable sections. The section holding the current page opens by itself on navigation.
 */
export function AmplifyNavbar(props: AmplifyNavbarProps) {
  const { pathname } = useLocation();
  const { isCollapsed, expandedSections } = useNavbarState();
  const navLinksId = useId();
  const items =
    props.nav === 'app'
      ? appNavbarItems(props.appId)
      : branchNavbarItems(props.appId, props.branchName);
  const title = props.nav === 'app' ? props.appName : props.branchName;
  const activeHref = findActiveHref(items, pathname);
  const activeSectionId = items.find(
    (item): item is NavbarSection =>
      item.kind === 'section' && item.links.some((link) => link.href === activeHref),
  )?.id;

  // Before paint, so the section of the current page never flashes closed.
  useLayoutEffect(() => {
    if (activeSectionId) {
      setNavbarSectionExpanded(activeSectionId, true);
    }
  }, [activeSectionId, pathname]);

  if (isCollapsed) {
    return (
      <div className="playground-amplify-nav-rail">
        <Button
          className="playground-amplify-navbar__toggle"
          aria-label="Open navigation"
          aria-expanded={false}
          onClick={() => setNavbarCollapsed(false)}
        >
          <Icon name="chevrons-right" size={NAVBAR_TOGGLE_ICON_SIZE} />
        </Button>
      </div>
    );
  }

  return (
    <nav className="amplify-navbar" aria-label={props.nav === 'app' ? 'App' : 'Branch'}>
      <div className="amplify-navbar__header">
        <div className="amplify-navbar__titleContainer">
          <p className="amplify-text amplify-text--truncated amplify-navbar__title" title={title}>
            {title || '-'}
          </p>
          <Button
            className="playground-amplify-navbar__toggle"
            aria-label="Close"
            aria-expanded
            aria-controls={navLinksId}
            onClick={() => setNavbarCollapsed(true)}
          >
            <Icon name="chevrons-left" size={NAVBAR_TOGGLE_ICON_SIZE} />
          </Button>
        </div>
      </div>
      <ul className="amplify-navbar__navLinks" id={navLinksId}>
        {items.map((item) =>
          item.kind === 'link' ? (
            <li key={item.href} className="playground-amplify-nav-item">
              <NavLink
                link={item}
                icon={item.icon}
                isActive={item.href === activeHref}
                isChild={false}
              />
            </li>
          ) : (
            <NavSection
              key={item.id}
              section={item}
              activeHref={activeHref}
              isExpanded={expandedSections.has(item.id)}
            />
          ),
        )}
      </ul>
    </nav>
  );
}
