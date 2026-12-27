import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { KmsKeyFields, type KmsKeyFieldsProps } from './KmsKeyFields';

/** The console's "KMS key selection" container of a create form. */
export function KmsKeySelection(props: KmsKeyFieldsProps) {
  return (
    <Container
      header={
        <Header
          variant="h3"
          description="Your data is encrypted by default with a key that AWS owns and manages for you. To choose a different key, customize your encryption settings."
        >
          KMS key selection
        </Header>
      }
    >
      <KmsKeyFields {...props} />
    </Container>
  );
}
