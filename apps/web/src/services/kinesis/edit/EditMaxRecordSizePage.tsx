import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { InfoLink } from '../../../components/InfoLink';
import { MAX_RECORD_SIZE_DESCRIPTION, MaxRecordSizeField } from '../fields/MaxRecordSizeField';
import { findRecordSizeError, MIN_RECORD_SIZE_KIB } from '../fields/stream-rules';
import { EditStreamPage } from './EditStreamPage';
import { type SettingDefinition, SettingForm } from './SettingForm';

const DEFINITION: SettingDefinition<'max-record-size', { size: string }> = {
  setting: 'max-record-size',
  label: 'maximum record size',
  title: (name) => `Edit maximum record size for ${name}`,
  read: (stream) => stream.maxRecordSizeKib,
  toValues: (size) => ({ size: String(size ?? MIN_RECORD_SIZE_KIB) }),
  toSetting: ({ size }) => Number(size),
  findError: ({ size }) => findRecordSizeError(size),
  describe: ({ size }) => ({ 'Maximum record size': `${size} KiB` }),
};

export function EditMaxRecordSizePage() {
  return (
    <EditStreamPage>
      {(openedWith) => (
        <SettingForm openedWith={openedWith} definition={DEFINITION}>
          {({ values, change, errorText }) => (
            <Container
              header={
                <Header
                  variant="h2"
                  info={<InfoLink topic="Maximum record size" />}
                  description={MAX_RECORD_SIZE_DESCRIPTION}
                >
                  Maximum record size
                </Header>
              }
            >
              <MaxRecordSizeField
                value={values.size}
                errorText={errorText}
                onChange={(size) => change({ size })}
              />
            </Container>
          )}
        </SettingForm>
      )}
    </EditStreamPage>
  );
}
