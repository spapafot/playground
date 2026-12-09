import { Navigate, useParams } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';

/** The console opens an app on its overview. */
export function AppRedirect() {
  const { appId = '' } = useParams();
  return <Navigate to={amplifyPaths.overview(appId)} replace />;
}
