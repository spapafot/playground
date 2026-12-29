import type { Breadcrumb, RouteChromeProps } from '../../../types';
import { toolName } from '../tools-format';
import {
  useBrowser,
  useBrowserProfile,
  useCodeInterpreter,
  useConfigurationBundle,
  useGateway,
  useTarget,
} from '../tools-queries';

/** Replaces the text of the crumb at an index once the name has loaded; the id shows until then. */
function withCrumbText(
  items: readonly Breadcrumb[],
  index: number,
  text: string | undefined,
): Breadcrumb[] {
  if (!text) return [...items];
  return items.map((item, itemIndex) => (itemIndex === index ? { ...item, text } : item));
}

export function BrowserBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data } = useBrowser(params.browserId ?? '');
  return render(withCrumbText(defaultItems, 1, data ? toolName(data) : undefined));
}

export function ProfileBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data } = useBrowserProfile(params.profileId ?? '');
  return render(withCrumbText(defaultItems, 1, data?.name));
}

export function CodeInterpreterBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { data } = useCodeInterpreter(params.codeInterpreterId ?? '');
  return render(withCrumbText(defaultItems, 1, data ? toolName(data) : undefined));
}

/** The gateway is the second crumb on its details, edit and add-target pages. */
export function GatewayBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data } = useGateway(params.gatewayId ?? '');
  return render(withCrumbText(defaultItems, 1, data?.name));
}

export function TargetBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const gatewayId = params.gatewayId ?? '';
  const { data: gateway } = useGateway(gatewayId);
  const { data: target } = useTarget(gatewayId, params.targetId ?? '');
  return render(withCrumbText(withCrumbText(defaultItems, 1, gateway?.name), 2, target?.name));
}

/** A bundle comes after "Gateways" and "Configuration bundles". */
export function BundleBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data } = useConfigurationBundle(params.bundleId ?? '');
  return render(withCrumbText(defaultItems, 2, data?.name));
}
