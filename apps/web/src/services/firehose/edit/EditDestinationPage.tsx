import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import {
  describeDestination,
  findHttpDestinationErrors,
  findS3DestinationErrors,
  type HttpDestinationErrors,
  type HttpDestinationValues,
  NEW_HTTP_DESTINATION,
  NEW_S3_DESTINATION,
  type S3DestinationErrors,
  type S3DestinationValues,
  toEditedDestination,
  toHttpValues,
  toS3Values,
} from '../fields/destination-values';
import { HttpDestinationFields } from '../fields/HttpDestinationFields';
import { S3DestinationFields } from '../fields/S3DestinationFields';
import { EditStreamPage, findUnknownDestination } from './EditStreamPage';
import { type SectionDefinition, SectionForm } from './SectionForm';

const TITLE = 'Edit destination settings';

const SHARED_DEFINITION = {
  section: 'destination',
  label: 'destination settings',
  verb: 'were',
  title: TITLE,
  read: (stream) => stream.destination,
  toSection: (stream, opened, values) => toEditedDestination(stream.destination, opened, values),
  describe: describeDestination,
} as const satisfies Partial<
  SectionDefinition<'destination', S3DestinationValues | HttpDestinationValues, object>
>;

const S3_DEFINITION: SectionDefinition<'destination', S3DestinationValues, S3DestinationErrors> = {
  ...SHARED_DEFINITION,
  toValues: ({ destination }) =>
    destination.type === 'S3' ? toS3Values(destination) : NEW_S3_DESTINATION,
  findErrors: (values, opened, { transformation }) =>
    findS3DestinationErrors(values, { opened, hasFunction: transformation.lambda !== null }),
  groups: [
    ['usesKmsKey', 'kmsKeyArn'],
    ['deaggregation', 'delimiter'],
    ['hasInlineParsing', 'partitionKeys', 'customQuery'],
  ],
};

const HTTP_DEFINITION: SectionDefinition<
  'destination',
  HttpDestinationValues,
  HttpDestinationErrors
> = {
  ...SHARED_DEFINITION,
  toValues: ({ destination }) =>
    destination.type === 'HttpEndpoint' ? toHttpValues(destination) : NEW_HTTP_DESTINATION,
  findErrors: findHttpDestinationErrors,
};

function DestinationContainer({ children }: { children: ReactNode }) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Destination settings" />}
          description="Specify the destination settings for your Firehose stream."
        >
          Destination settings
        </Header>
      }
    >
      {children}
    </Container>
  );
}

export function EditDestinationPage() {
  return (
    <EditStreamPage title={TITLE} findReasonAgainst={findUnknownDestination}>
      {(openedWith) =>
        openedWith.destination.type === 'S3' ? (
          <SectionForm openedWith={openedWith} definition={S3_DEFINITION}>
            {({ values, change, errors = {} }) => (
              <DestinationContainer>
                <S3DestinationFields
                  values={values}
                  errors={errors}
                  isNew={false}
                  onChange={change}
                />
              </DestinationContainer>
            )}
          </SectionForm>
        ) : (
          <SectionForm openedWith={openedWith} definition={HTTP_DEFINITION}>
            {({ values, opened, change, errors = {} }) => (
              <DestinationContainer>
                <HttpDestinationFields
                  values={values}
                  errors={errors}
                  opened={opened}
                  onChange={change}
                />
              </DestinationContainer>
            )}
          </SectionForm>
        )
      }
    </EditStreamPage>
  );
}
