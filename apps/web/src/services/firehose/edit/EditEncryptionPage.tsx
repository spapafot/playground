import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { InfoLink } from '../../../components/InfoLink';
import {
  describeEncryption,
  type EncryptionValues,
  findEncryptionError,
  readEncryption,
  toEncryption,
  toEncryptionValues,
} from '../fields/encryption-values';
import { EncryptionFields } from '../fields/EncryptionFields';
import type { FirehoseStreamDetails } from '../firehose-types';
import { EditStreamPage } from './EditStreamPage';
import { type SectionDefinition, SectionForm } from './SectionForm';

const TITLE = 'Edit server-side encryption';

const DEFINITION: SectionDefinition<'encryption', EncryptionValues, { keyArn?: string }> = {
  section: 'encryption',
  label: 'server-side encryption',
  verb: 'was',
  title: TITLE,
  read: readEncryption,
  toValues: (stream) => toEncryptionValues(readEncryption(stream)),
  toSection: (_stream, _opened, values) => toEncryption(values),
  findErrors: (values) => ({ keyArn: findEncryptionError(values) }),
  describe: describeEncryption,
  groups: [['isEnabled', 'usesOwnKey', 'keyArn']],
};

function findKinesisSource({ kinesisSource }: FirehoseStreamDetails): string | undefined {
  return kinesisSource
    ? 'Amazon Data Firehose does not support SSE for Firehose stream with Kinesis data stream source as no data is stored at rest. Turn on the encryption of the Kinesis data stream instead.'
    : undefined;
}

export function EditEncryptionPage() {
  return (
    <EditStreamPage title={TITLE} findReasonAgainst={findKinesisSource}>
      {(openedWith) => (
        <SectionForm openedWith={openedWith} definition={DEFINITION}>
          {({ values, change, errors }) => (
            <Container
              header={
                <Header variant="h2" info={<InfoLink topic="Server-side encryption" />}>
                  Server-side encryption (SSE)
                </Header>
              }
            >
              <EncryptionFields values={values} errorText={errors?.keyArn} onChange={change} />
            </Container>
          )}
        </SectionForm>
      )}
    </EditStreamPage>
  );
}
