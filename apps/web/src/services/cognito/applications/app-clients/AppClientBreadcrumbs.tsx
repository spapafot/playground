import type { Breadcrumb, RouteChromeProps } from '../../../types';
import { useUserPool } from '../../cognito-queries';
import { withPoolNameCrumb } from '../../pool/pool-navigation-model';
import { useAppClient } from '../applications-queries';

/** App client pages' crumbs: "User pools" > pool > "App clients" > client > ... */
const CLIENT_CRUMB_INDEX = 3;

/** Swaps in the pool name and the client name once loaded; the IDs show until then. */
export function AppClientBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const poolId = params.poolId ?? '';
  const clientId = params.clientId ?? '';
  const { data: pool } = useUserPool(poolId);
  const { data: appClient } = useAppClient(poolId, clientId);
  const items = withPoolNameCrumb(defaultItems, pool?.name);
  if (!appClient) return render(items);
  return render(
    items.map((item, index) =>
      index === CLIENT_CRUMB_INDEX ? { ...item, text: appClient.clientName } : item,
    ),
  );
}
