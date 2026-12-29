import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { FormattedJson } from '../FormattedJson';

export function DefinitionContainer({ definition }: { definition: string }) {
  return (
    <Container header={<Header variant="h2">Definition</Header>}>
      <FormattedJson label="Definition" text={definition} />
    </Container>
  );
}
