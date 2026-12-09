import type { ComponentType } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { amplifyPaths } from '../amplify-paths';
import { useAmplifyApp } from '../amplify-queries';
import type { AmplifyApp } from '../amplify-types';
import {
  AmplifyLayout,
  AppNotFound,
  ErrorState,
  LoadingState,
  type AmplifyBreadcrumb,
} from '../ui';
import './hosting.css';

export interface AppPageContentProps {
  app: AmplifyApp;
}

export interface AppPageProps {
  /** The crumbs after the app name; the last one is the current page. */
  crumbs: readonly AmplifyBreadcrumb[];
  /**
   * The page body, rendered once the app has loaded. It is a component, not a render function,
   * so the queries it reads subscribe in the component that renders them: a closure called by
   * the frame would keep the query results of the render that made it.
   */
  content: ComponentType<AppPageContentProps>;
}

/** The route's app id; the route always has one. */
export function useAppIdParam(): string {
  return useParams().appId ?? '';
}

/**
 * The frame of the app's Hosting, Monitoring and App settings pages: the Amplify layout with
 * the app navbar and the "All apps" > <app name> crumbs, and the app's loading, not found and
 * error states.
 */
export function AppPage({ crumbs, content: Content }: AppPageProps) {
  const appId = useAppIdParam();
  const app = useAmplifyApp(appId);
  const appName = app.data?.name;
  return (
    <AmplifyLayout
      nav="app"
      appId={appId}
      appName={appName}
      breadcrumbs={[{ text: appName ?? appId, href: amplifyPaths.overview(appId) }, ...crumbs]}
    >
      <div className="pg-amh-page">
        {app.isPending && <LoadingState text="Loading app" />}
        {app.isError &&
          (isNotFound(app.error) ? (
            <AppNotFound appId={appId} />
          ) : (
            <ErrorState
              heading="Failed to load the app"
              error={app.error}
              onRetry={() => void app.refetch()}
            />
          ))}
        {app.data && <Content app={app.data} />}
      </div>
    </AmplifyLayout>
  );
}
