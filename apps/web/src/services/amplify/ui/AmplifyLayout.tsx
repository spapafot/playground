import type { ReactNode } from 'react';

import { AmplifyHeader, type AmplifyBreadcrumb } from './AmplifyHeader';
import { AmplifyNavbar } from './AmplifyNavbar';
import { AmplifyRoot } from './AmplifyRoot';
import { useNavbarState } from './navbar-state';

/** Which left navigation the page shows: the app's, the branch's, or none (All apps). */
export type AmplifyLayoutNav =
  | { nav: 'none' }
  | { nav: 'app'; appId: string; appName?: string }
  | { nav: 'branch'; appId: string; branchName: string };

export type AmplifyLayoutProps = AmplifyLayoutNav & {
  /** The crumbs after "All apps"; the last one is the current page. */
  breadcrumbs: readonly AmplifyBreadcrumb[];
  /** A full-width slot between the header and the page body, for example a banner. */
  actionsBelowHeader?: ReactNode;
  children: ReactNode;
};

function bodyClassName(hasNavbar: boolean, isCollapsed: boolean): string {
  if (!hasNavbar) {
    return 'playground-amplify-body';
  }
  return isCollapsed
    ? 'playground-amplify-body playground-amplify-body--nav-collapsed'
    : 'playground-amplify-body playground-amplify-body--with-nav';
}

/**
 * The frame of every Amplify page after Create app: the console header with breadcrumbs, the
 * optional app or branch navbar on the left, and the grey content column. Includes AmplifyRoot.
 */
export function AmplifyLayout(props: AmplifyLayoutProps) {
  const { breadcrumbs, actionsBelowHeader, children } = props;
  const { isCollapsed } = useNavbarState();
  const hasNavbar = props.nav !== 'none';
  return (
    <AmplifyRoot>
      <div className="playground-amplify-shell">
        <AmplifyHeader breadcrumbs={breadcrumbs} />
        {actionsBelowHeader && (
          <div className="playground-amplify-below-header">{actionsBelowHeader}</div>
        )}
        <div className={bodyClassName(hasNavbar, isCollapsed)}>
          {props.nav === 'app' && (
            <div className="amplify-app-shell__navbar">
              <AmplifyNavbar nav="app" appId={props.appId} appName={props.appName} />
            </div>
          )}
          {props.nav === 'branch' && (
            <div className="amplify-app-shell__navbar">
              <AmplifyNavbar nav="branch" appId={props.appId} branchName={props.branchName} />
            </div>
          )}
          <main className="amplify-app-shell__main">
            <div className="playground-amplify-content">{children}</div>
          </main>
        </div>
      </div>
    </AmplifyRoot>
  );
}
