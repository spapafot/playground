import { Alert, Flex } from '@aws-amplify/ui-react';
import { Link } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';

/** The error every app page shows when its app does not exist (the API answered 404). */
export function AppNotFound({ appId }: { appId: string }) {
  return (
    <Alert variation="error" heading="App not found">
      <Flex direction="column" gap="small" alignItems="flex-start">
        <span>The app {appId} does not exist in this Region.</span>
        <Link className="amplify-button playground-amplify-link-button" to={amplifyPaths.apps}>
          View all apps
        </Link>
      </Flex>
    </Alert>
  );
}
