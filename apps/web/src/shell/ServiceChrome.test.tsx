import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import createWrapper from '@cloudscape-design/components/test-utils/dom';
import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type {
  Breadcrumb,
  RouteChromeProps,
  ServiceDefinition,
  ServiceRoute,
} from '../services/types';
import type { ActiveRoute } from './active-route';
import { ServiceBreadcrumbs, ServiceSideNavigation } from './ServiceChrome';

const SERVICE_NAV_ITEMS: SideNavigationProps.Item[] = [
  { type: 'link', text: 'Widgets', href: '/demo/widgets' },
];

function DemoPage() {
  return null;
}

function buildActiveRoute(
  route: Partial<ServiceRoute>,
  params = {},
  serviceOverrides: Partial<ServiceDefinition> = {},
): ActiveRoute {
  const service: ServiceDefinition = {
    id: 'demo',
    name: 'Demo',
    fullName: 'Demo Service',
    documentTitleName: 'Demo Service',
    description: 'A service for shell tests.',
    category: 'Compute',
    icon: { name: 'lambda' },
    basePath: '/demo',
    homePath: '/demo/widgets',
    navItems: SERVICE_NAV_ITEMS,
    routes: [],
    ...serviceOverrides,
  };
  return {
    service,
    route: {
      path: '/demo/widgets/:widgetId',
      component: DemoPage,
      pageTitle: () => 'Widget',
      breadcrumbs: (routeParams) => [
        { text: 'Widgets', href: '/demo/widgets' },
        { text: routeParams.widgetId ?? '', href: `/demo/widgets/${routeParams.widgetId}` },
      ],
      ...route,
    },
    params,
  };
}

function renderWithQueries(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

function WidgetNavigation({
  params,
  render: renderItems,
}: RouteChromeProps<SideNavigationProps.Item>) {
  const { data: name } = useQuery({
    queryKey: ['widget-name', params.widgetId],
    queryFn: () => Promise.resolve('Blue widget'),
  });
  const widgetHref = `/demo/widgets/${params.widgetId}`;
  return renderItems([
    { type: 'link', text: 'Widgets', href: '/demo/widgets' },
    { type: 'divider' },
    { type: 'link', text: `Widget: ${name ?? params.widgetId}`, href: widgetHref },
    { type: 'link', text: 'Parts', href: `${widgetHref}/parts` },
  ]);
}

function WidgetSearch() {
  return <input type="search" aria-label="Search widgets" />;
}

function WidgetBreadcrumbs({ defaultItems, render: renderItems }: RouteChromeProps<Breadcrumb>) {
  const items = defaultItems.map((item, index) =>
    index === 1 ? { ...item, text: `Blue widget (${item.text})` } : item,
  );
  return renderItems(items);
}

// Outside the app layout the side navigation has no landmark; it is the only thing rendered.
function getNavigation() {
  return screen;
}

describe('ServiceSideNavigation', () => {
  it('should show the service navigation when the route has none of its own', () => {
    // Arrange
    const activeRoute = buildActiveRoute({}, { widgetId: 'w-1' });

    // Act
    renderWithQueries(
      <ServiceSideNavigation
        activeRoute={activeRoute}
        pathname="/demo/widgets/w-1"
        onFollow={vi.fn()}
      />,
    );

    // Assert
    const widgetsLink = getNavigation().getByRole('link', { name: 'Widgets' });
    expect(widgetsLink).toHaveAttribute('aria-current', 'page');
  });

  it('should show the items the route navigation renders once its data loads', async () => {
    // Arrange
    const activeRoute = buildActiveRoute({ sideNavigation: WidgetNavigation }, { widgetId: 'w-1' });

    // Act
    renderWithQueries(
      <ServiceSideNavigation
        activeRoute={activeRoute}
        pathname="/demo/widgets/w-1/parts"
        onFollow={vi.fn()}
      />,
    );

    // Assert
    expect(await getNavigation().findByRole('link', { name: 'Widget: Blue widget' })).toBeVisible();
    expect(getNavigation().getByRole('link', { name: 'Parts' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('should highlight the link the route navigation names over the one the path matches', () => {
    // Arrange
    const navItems: SideNavigationProps.Item[] = [
      ...SERVICE_NAV_ITEMS,
      { type: 'link', text: 'Special widgets', href: '/demo/special-widgets' },
    ];
    function SpecialWidgetNavigation({
      render: renderItems,
    }: RouteChromeProps<SideNavigationProps.Item>) {
      return renderItems(navItems, '/demo/special-widgets');
    }
    const activeRoute = buildActiveRoute(
      { sideNavigation: SpecialWidgetNavigation },
      { widgetId: 'w-1' },
    );

    // Act
    renderWithQueries(
      <ServiceSideNavigation
        activeRoute={activeRoute}
        pathname="/demo/widgets/w-1"
        onFollow={vi.fn()}
      />,
    );

    // Assert
    expect(getNavigation().getByRole('link', { name: 'Special widgets' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(getNavigation().getByRole('link', { name: 'Widgets' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('should keep the service title and home link in the route navigation header', () => {
    // Arrange
    const activeRoute = buildActiveRoute({ sideNavigation: WidgetNavigation }, { widgetId: 'w-1' });

    // Act
    renderWithQueries(
      <ServiceSideNavigation
        activeRoute={activeRoute}
        pathname="/demo/widgets/w-1"
        onFollow={vi.fn()}
      />,
    );

    // Assert
    expect(getNavigation().getByRole('link', { name: 'Demo Service' })).toHaveAttribute(
      'href',
      '/demo/widgets',
    );
  });

  it('should show no control above the items when the service has none', () => {
    // Arrange
    const activeRoute = buildActiveRoute({}, { widgetId: 'w-1' });

    // Act
    const { container } = renderWithQueries(
      <ServiceSideNavigation
        activeRoute={activeRoute}
        pathname="/demo/widgets/w-1"
        onFollow={vi.fn()}
      />,
    );

    // Assert
    const sideNavigation = createWrapper(container).findSideNavigation();
    expect(sideNavigation?.findItemsControl()).toBeNull();
    expect(sideNavigation?.findHeaderLink()?.getElement()).toHaveTextContent('Demo Service');
    expect(getNavigation().getByRole('link', { name: 'Widgets' })).toBeInTheDocument();
  });

  it('should show the service control between the title and the items', () => {
    // Arrange
    const activeRoute = buildActiveRoute(
      {},
      { widgetId: 'w-1' },
      { navigationItemsControl: WidgetSearch },
    );

    // Act
    const { container } = renderWithQueries(
      <ServiceSideNavigation
        activeRoute={activeRoute}
        pathname="/demo/widgets/w-1"
        onFollow={vi.fn()}
      />,
    );

    // Assert
    const itemsControl = createWrapper(container).findSideNavigation()?.findItemsControl();
    expect(itemsControl?.getElement()).toContainElement(
      screen.getByRole('searchbox', { name: 'Search widgets' }),
    );
    expect(getNavigation().getByRole('link', { name: 'Widgets' })).toBeInTheDocument();
  });
});

describe('ServiceBreadcrumbs', () => {
  it('should start with the service root followed by the route breadcrumbs', () => {
    // Arrange
    const activeRoute = buildActiveRoute({}, { widgetId: 'w-1' });

    // Act
    renderWithQueries(
      <ServiceBreadcrumbs
        activeRoute={activeRoute}
        searchParams={new URLSearchParams()}
        onFollow={vi.fn()}
        onPageTitleChange={vi.fn()}
      />,
    );

    // Assert
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(breadcrumbs.getByRole('link', { name: 'Demo Service' })).toBeInTheDocument();
    expect(breadcrumbs.getByRole('link', { name: 'Widgets' })).toBeInTheDocument();
  });

  it('should show the crumbs the route breadcrumbs component replaces', () => {
    // Arrange
    const activeRoute = buildActiveRoute(
      { breadcrumbGroup: WidgetBreadcrumbs },
      { widgetId: 'w-1' },
    );

    // Act
    renderWithQueries(
      <ServiceBreadcrumbs
        activeRoute={activeRoute}
        searchParams={new URLSearchParams()}
        onFollow={vi.fn()}
        onPageTitleChange={vi.fn()}
      />,
    );

    // Assert
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(breadcrumbs.getAllByText('Blue widget (w-1)').length).toBeGreaterThan(0);
    expect(breadcrumbs.getByRole('link', { name: 'Demo Service' })).toBeInTheDocument();
  });

  it.each([
    { title: 'w-1', expected: 'Blue widget (w-1)' },
    { title: 'Edit w-1', expected: 'Edit Blue widget (w-1)' },
    { title: 'Parts | w-1 | Widgets', expected: 'Parts | Blue widget (w-1) | Widgets' },
    { title: 'Parts of w-12', expected: 'Parts of w-12' },
  ])('should put the loaded name into the page title "$title"', ({ title, expected }) => {
    // Arrange
    const onPageTitleChange = vi.fn();
    const activeRoute = buildActiveRoute(
      { breadcrumbGroup: WidgetBreadcrumbs, pageTitle: () => title },
      { widgetId: 'w-1' },
    );

    // Act
    const { unmount } = renderWithQueries(
      <ServiceBreadcrumbs
        activeRoute={activeRoute}
        searchParams={new URLSearchParams()}
        onFollow={vi.fn()}
        onPageTitleChange={onPageTitleChange}
      />,
    );

    // Assert
    expect(onPageTitleChange).toHaveBeenLastCalledWith(expected);
    unmount();
    expect(onPageTitleChange).toHaveBeenLastCalledWith(null);
  });
});
