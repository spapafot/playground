import Flashbar, { type FlashbarProps } from '@cloudscape-design/components/flashbar';
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { useEmulatorConnection, type EmulatorConnection } from '../api/queries';
import { LoadingState } from '../components/LoadingState';
import { useFollowLink } from '../components/RouterLink';
import { DEFAULT_REGION, PRODUCT_NAME } from '../config';
import { CONSOLE_HOME_TITLE } from '../pages/dashboard/console-home-title';
import { ConsoleHomeHelp } from '../pages/dashboard/ConsoleHomeHelp';
import { DashboardPage } from '../pages/dashboard/DashboardPage';
import { recordServiceVisit } from '../pages/dashboard/recently-visited';
import { NotFoundPage } from '../pages/NotFoundPage';
import { serviceRegistry } from '../services/registry';
import { findActiveRoute, type ActiveRoute } from './active-route';
import { Footer, FOOTER_ELEMENT_ID } from './Footer';
import { HelpPanelContext, useHelpPanelController } from './help-panel';
import { HomeNavigation } from './HomeNavigation';
import { NotificationList } from './NotificationList';
import { useDismissStaleNotifications, useNotificationItems } from './notifications';
import { GLOBAL_REGION_LABEL, isGlobalService } from './regions';
import { RoutePage } from './RoutePage';
import { ServiceBreadcrumbs, ServiceSideNavigation } from './ServiceChrome';
import { ServiceHelpPanel } from './ServiceHelpPanel';
import { ServicesMenuContext, useServicesMenuState } from './services-menu-state';
import { SplitPanelContext, useSplitPanelController } from './split-panel';
import { SplitPanelLayout } from './SplitPanelLayout';
import { TopicHelpPanel } from './TopicHelpPanel';
import { TopNav, TOP_NAV_ELEMENT_ID } from './TopNav';
import { useNarrowScreen } from './use-narrow-screen';

const HOME_PATH = '/';
const SIDE_NAVIGATION_WIDTH = 280;
/** Console Home is a centred dashboard of this width, as in the console captures. */
const HOME_MAX_CONTENT_WIDTH = 1280;
const DISCONNECTED_NOTIFICATION_ID = 'emulator-disconnected';

function buildDocumentTitle(
  activeRoute: ActiveRoute | null,
  searchParams: URLSearchParams,
  region: string,
  loadedPageTitle: string | null,
): string {
  if (!activeRoute) {
    return `${CONSOLE_HOME_TITLE} | ${PRODUCT_NAME} | ${region}`;
  }
  const { service, route, params } = activeRoute;
  const pageTitle = loadedPageTitle ?? route.pageTitle(params, searchParams);
  const titleRegion = isGlobalService(service.id) ? GLOBAL_REGION_LABEL : region;
  return `${pageTitle} | ${service.documentTitleName} | ${titleRegion}`;
}

function buildDisconnectedNotification(
  connection: EmulatorConnection,
): FlashbarProps.MessageDefinition {
  const endpoint = connection.health?.endpoint;
  const target = endpoint ? `the emulator at ${endpoint}` : 'the emulator';
  const reason = connection.reason ? ` ${connection.reason}` : '';
  return {
    id: DISCONNECTED_NOTIFICATION_ID,
    type: 'warning',
    header: 'Emulator disconnected',
    content:
      `${PRODUCT_NAME} cannot reach ${target}.${reason} ` +
      'Resources cannot be loaded until it is back.',
  };
}

export function AppShell() {
  const { pathname, search } = useLocation();
  const followLink = useFollowLink();
  const notificationItems = useNotificationItems();
  const dismissStaleNotifications = useDismissStaleNotifications();
  const connection = useEmulatorConnection();
  const helpPanel = useHelpPanelController();
  const servicesMenu = useServicesMenuState();
  const splitPanel = useSplitPanelController();
  const isNarrowScreen = useNarrowScreen();
  const [isNavigationOpenBeside, setIsNavigationOpenBeside] = useState(true);
  // On a narrow screen it covers the page, so it opens only with its button and for one choice
  const [isNavigationOpenOver, setIsNavigationOpenOver] = useState(false);
  // A panel that needs its room has a state of its own, so the user's choice is back after the panel
  const [isNavigationOpenWithPanel, setIsNavigationOpenWithPanel] = useState(false);
  const [isNavigationOpen, setIsNavigationOpen] = isNarrowScreen
    ? ([isNavigationOpenOver, setIsNavigationOpenOver] as const)
    : splitPanel.closesNavigation
      ? ([isNavigationOpenWithPanel, setIsNavigationOpenWithPanel] as const)
      : ([isNavigationOpenBeside, setIsNavigationOpenBeside] as const);
  const [loadedPageTitle, setLoadedPageTitle] = useState<string | null>(null);

  const activeRoute = findActiveRoute(pathname);
  const searchParams = useMemo(() => new URLSearchParams(search), [search]);
  const activeService = activeRoute?.service;
  const activeServiceId = activeService?.id;
  const isHome = pathname === HOME_PATH;
  // The not found page has neither a side navigation nor help to show.
  const hidesPanels = !activeService && !isHome;
  const region = connection.health?.region ?? DEFAULT_REGION;
  const documentTitle = buildDocumentTitle(activeRoute, searchParams, region, loadedPageTitle);
  // Form pages and Console Home open with the side navigation closed, as in the console.
  const opensWithNavigationClosed = isHome || (activeRoute?.route.closesNavigation ?? false);
  const { resetTopic: resetHelpTopic } = helpPanel;
  const isStandalone = activeService?.layout === 'standalone';

  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);

  // Only entering or leaving such a page changes the side navigation; elsewhere the user's choice stays
  useEffect(() => {
    setIsNavigationOpenBeside(!opensWithNavigationClosed);
  }, [opensWithNavigationClosed]);

  useEffect(() => {
    setIsNavigationOpenOver(false);
  }, [pathname, isNarrowScreen]);

  useEffect(() => {
    setIsNavigationOpenWithPanel(false);
  }, [splitPanel.closesNavigation]);

  useEffect(() => {
    dismissStaleNotifications();
    resetHelpTopic();
  }, [pathname, dismissStaleNotifications, resetHelpTopic]);

  useEffect(() => {
    if (activeServiceId) {
      recordServiceVisit(activeServiceId);
    }
  }, [activeServiceId]);

  const flashbarItems =
    connection.state === 'disconnected'
      ? [buildDisconnectedNotification(connection), ...notificationItems]
      : notificationItems;

  const pageRoutes = (
    <Suspense fallback={<LoadingState text="Loading page" />}>
      <Routes>
        <Route path={HOME_PATH} element={<DashboardPage />} />
        {serviceRegistry.map((service) => (
          <Route
            key={service.id}
            path={service.basePath}
            element={<Navigate to={service.homePath} replace />}
          />
        ))}
        {serviceRegistry.flatMap((service) =>
          service.routes.map((route) => (
            <Route key={route.path} path={route.path} element={<RoutePage route={route} />} />
          )),
        )}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );

  function renderNavigation(): ReactNode {
    if (activeRoute) {
      return (
        <ServiceSideNavigation
          activeRoute={activeRoute}
          pathname={pathname}
          onFollow={followLink}
        />
      );
    }
    // The closed navigation stays in the DOM, so Console Home renders its links only when open.
    return isHome && isNavigationOpen ? <HomeNavigation /> : null;
  }

  function renderHelpPanel(): ReactNode {
    // A closed help panel stays in the DOM too; rendering it only when open keeps its text out
    // of the page.
    if (!helpPanel.isOpen) {
      return null;
    }
    if (helpPanel.topicContent) {
      return helpPanel.topicContent;
    }
    if (!activeService) {
      return <ConsoleHomeHelp />;
    }
    return helpPanel.topic ? (
      <TopicHelpPanel service={activeService} topic={helpPanel.topic} />
    ) : (
      <ServiceHelpPanel service={activeService} />
    );
  }

  if (isStandalone) {
    // The service's pages draw their own header, navigation and notifications
    return (
      <HelpPanelContext.Provider value={helpPanel.contextValue}>
        <ServicesMenuContext.Provider value={servicesMenu}>
          <TopNav activeService={activeService} />
          <div className="playground-standalone-page">
            {connection.state === 'disconnected' && (
              <Flashbar items={[buildDisconnectedNotification(connection)]} />
            )}
            <SplitPanelContext.Provider value={splitPanel.contextValue}>
              {pageRoutes}
            </SplitPanelContext.Provider>
          </div>
          <Footer />
        </ServicesMenuContext.Provider>
      </HelpPanelContext.Provider>
    );
  }

  return (
    <HelpPanelContext.Provider value={helpPanel.contextValue}>
      <ServicesMenuContext.Provider value={servicesMenu}>
        <TopNav activeService={activeService} />
        <SplitPanelLayout
          {...splitPanel.layoutProps}
          headerSelector={`#${TOP_NAV_ELEMENT_ID}`}
          footerSelector={`#${FOOTER_ELEMENT_ID}`}
          contentType={isHome ? 'dashboard' : 'default'}
          maxContentWidth={isHome ? HOME_MAX_CONTENT_WIDTH : undefined}
          navigationHide={hidesPanels}
          navigationWidth={SIDE_NAVIGATION_WIDTH}
          navigationOpen={isNavigationOpen}
          onNavigationChange={({ detail }) => setIsNavigationOpen(detail.open)}
          toolsHide={hidesPanels}
          tools={renderHelpPanel()}
          toolsOpen={helpPanel.isOpen}
          onToolsChange={({ detail }) => helpPanel.setIsOpen(detail.open)}
          ariaLabels={{
            navigation: 'Service navigation',
            navigationToggle: 'Open service navigation',
            navigationClose: 'Close service navigation',
            notifications: 'Notifications',
            tools: 'Help panel',
            toolsToggle: 'Open help panel',
            toolsClose: 'Close help panel',
          }}
          navigation={renderNavigation()}
          breadcrumbs={
            activeRoute && (
              <ServiceBreadcrumbs
                activeRoute={activeRoute}
                searchParams={searchParams}
                onFollow={followLink}
                onPageTitleChange={setLoadedPageTitle}
              />
            )
          }
          // A result stays in view on a long page
          stickyNotifications
          notifications={<NotificationList items={flashbarItems} />}
          content={
            // Only pages register a split panel; the panel itself renders outside the content
            <SplitPanelContext.Provider value={splitPanel.contextValue}>
              {pageRoutes}
            </SplitPanelContext.Provider>
          }
        />
        <Footer />
      </ServicesMenuContext.Provider>
    </HelpPanelContext.Provider>
  );
}
