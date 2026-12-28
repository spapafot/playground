import { Navigate, useParams } from 'react-router-dom';

import { safeguardsPaths } from '../../safeguards-paths';

/** The tests were a page of their own, so its address leads to the tab. */
export function PolicyTestsRedirect() {
  const { policyId = '' } = useParams();
  return <Navigate to={safeguardsPaths.policyTests(policyId)} replace />;
}
