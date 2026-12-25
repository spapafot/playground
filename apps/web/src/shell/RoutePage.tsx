import { useParams, useSearchParams } from 'react-router-dom';

import type { ServiceRoute } from '../services/types';

interface RoutePageProps {
  route: ServiceRoute;
}

/**
 * The page of a route. React Router keeps a page mounted when only the parameters of its path
 * change, for example with a jump in the browser history. The page would then show, and save, what
 * it loaded for the last resource, so it is mounted anew for each one.
 */
export function RoutePage({ route }: RoutePageProps) {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const identity = [
    ...Object.entries(params),
    ...(route.closesNavigation ? searchParams.entries() : []),
  ].filter(([name]) => !route.innerParams?.includes(name));

  return <route.component key={JSON.stringify(identity)} />;
}
