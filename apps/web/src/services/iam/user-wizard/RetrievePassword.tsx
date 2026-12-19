import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import {
  ConsoleSignInPairs,
  downloadConsoleCredentials,
} from '../user-credentials/ConsoleSignInDetails';

interface RetrievePasswordProps {
  userName: string;
  password: string;
  onDone: () => void;
}

/**
 * The page after Create user with console access (built without a capture). The password exists
 * only in this component's props: it is shown once and never stored.
 */
export function RetrievePassword({ userName, password, onDone }: RetrievePasswordProps) {
  return (
    <Form
      header={
        <Header variant="h1" info={<InfoLink topic="Retrieve password" />}>
          Retrieve password
        </Header>
      }
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            iconName="download"
            onClick={() => downloadConsoleCredentials(userName, password)}
          >
            Download .csv file
          </Button>
          <Button variant="primary" onClick={onDone}>
            Return to users list
          </Button>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="l">
        <Alert type="success" header="User created successfully">
          You can view and download the user&apos;s password below. This is the last time this
          password will be available. You can set a new password from the user&apos;s Security
          credentials tab at any time.
        </Alert>
        <Container header={<Header variant="h2">Console sign-in details</Header>}>
          <ConsoleSignInPairs userName={userName} password={password} />
        </Container>
      </SpaceBetween>
    </Form>
  );
}
