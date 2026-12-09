import { Breadcrumbs, Link, VisuallyHidden } from '@aws-amplify/ui-react';
import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';

import { ServiceIcon } from '../../../components/ServiceIcon';
import { SERVICE_ICONS } from '../../../components/service-icons';
import { amplifyPaths } from '../amplify-paths';
import { Icon } from './Icon';

export const FEEDBACK_URL = 'https://github.com/spapafot/playground/issues';
export const SUPPORT_URL = 'https://github.com/aws/aws-emulator';
export const DOCS_URL = 'https://docs.aws.amazon.com/amplify/latest/userguide/welcome.html';

/** The console's label on the icon of its header links. */
const NEW_TAB_ICON_LABEL = 'Opens in a new tab';

export interface AmplifyBreadcrumb {
  text: string;
  /** Where the crumb links to. The last crumb is the current page and never links. */
  href?: string;
}

function HeaderExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className="external-link" href={href} target="_blank" rel="noreferrer">
      <span className="amplify-flex playground-amplify-header__link-content">
        {children} <Icon name="external-link" size={16} label={NEW_TAB_ICON_LABEL} />
      </span>
    </Link>
  );
}

function Crumb({ crumb, isCurrent }: { crumb: AmplifyBreadcrumb; isCurrent: boolean }) {
  if (isCurrent) {
    return (
      <Breadcrumbs.Link isCurrent>
        <span className="playground-amplify-crumb-current">{crumb.text}</span>
      </Breadcrumbs.Link>
    );
  }
  if (crumb.href === undefined) {
    return <span className="playground-amplify-crumb-text">{crumb.text}</span>;
  }
  return (
    <Breadcrumbs.Link as={RouterLink} to={crumb.href}>
      {crumb.text}
    </Breadcrumbs.Link>
  );
}

/**
 * The console's 64px header: logo, "All apps" and the page's crumbs, then the feedback, support
 * and documentation links. Breadcrumbs here are the crumbs after "All apps". With none (the All
 * apps page itself) the console shows no breadcrumb trail, only the logo.
 */
export function AmplifyHeader({ breadcrumbs }: { breadcrumbs: readonly AmplifyBreadcrumb[] }) {
  const crumbs: readonly AmplifyBreadcrumb[] = [
    { text: 'All apps', href: amplifyPaths.apps },
    ...breadcrumbs,
  ];
  const lastIndex = crumbs.length - 1;
  return (
    <header className="amplify-app-header">
      <div className="playground-amplify-header__inner">
        <RouterLink
          to={amplifyPaths.apps}
          className="playground-amplify-header__logo"
          aria-label="Amplify, all apps"
        >
          <ServiceIcon icon={SERVICE_ICONS.amplify} size={24} />
        </RouterLink>
        {breadcrumbs.length > 0 && (
          <Breadcrumbs.Container>
            {crumbs.map((crumb, index) => {
              const isCurrent = index === lastIndex;
              return (
                <Breadcrumbs.Item key={`${index}-${crumb.text}`}>
                  <Crumb crumb={crumb} isCurrent={isCurrent} />
                  {!isCurrent && (
                    <Breadcrumbs.Separator>
                      <Icon name="chevron-right" size={14} />
                    </Breadcrumbs.Separator>
                  )}
                </Breadcrumbs.Item>
              );
            })}
          </Breadcrumbs.Container>
        )}
        <div className="playground-amplify-header__links">
          <a
            className="amplify-button amplify-button--link playground-amplify-header__feedback"
            href={FEEDBACK_URL}
            target="_blank"
            rel="noreferrer"
          >
            Give feedback
            <VisuallyHidden> ({NEW_TAB_ICON_LABEL.toLowerCase()})</VisuallyHidden>
          </a>
          <HeaderExternalLink href={SUPPORT_URL}>Support</HeaderExternalLink>
          <HeaderExternalLink href={DOCS_URL}>Docs</HeaderExternalLink>
        </div>
      </div>
    </header>
  );
}
