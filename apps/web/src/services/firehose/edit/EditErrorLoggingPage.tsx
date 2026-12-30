import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { InfoLink } from '../../../components/InfoLink';
import { ErrorLoggingField } from '../fields/ErrorLoggingField';
import { enabledLabel } from '../firehose-format';
import { EditStreamPage, findUnknownDestination } from './EditStreamPage';
import { type SectionDefinition, SectionForm } from './SectionForm';

const TITLE = 'Edit Amazon CloudWatch error logging';

const DEFINITION: SectionDefinition<'error-logging', { isEnabled: boolean }, object> = {
  section: 'error-logging',
  label: 'error logging',
  verb: 'was',
  title: TITLE,
  read: ({ errorLogging }) => errorLogging?.isEnabled ?? false,
  toValues: ({ errorLogging }) => ({ isEnabled: errorLogging?.isEnabled ?? false }),
  toSection: (_stream, _opened, { isEnabled }) => isEnabled,
  findErrors: () => ({}),
  describe: ({ isEnabled }) => ({ 'Amazon CloudWatch error logging': enabledLabel(isEnabled) }),
};

export function EditErrorLoggingPage() {
  return (
    <EditStreamPage title={TITLE} findReasonAgainst={findUnknownDestination}>
      {(openedWith) => (
        <SectionForm openedWith={openedWith} definition={DEFINITION}>
          {({ values, change }) => (
            <Container
              header={
                <Header variant="h2" info={<InfoLink topic="Amazon CloudWatch error logging" />}>
                  Amazon CloudWatch error logging
                </Header>
              }
            >
              <ErrorLoggingField
                value={values.isEnabled}
                onChange={(isEnabled) => change({ isEnabled })}
              />
            </Container>
          )}
        </SectionForm>
      )}
    </EditStreamPage>
  );
}
