import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { functionKeysIn } from '../fields/partition-query';
import {
  describeTransformation,
  findTransformationErrors,
  toEditedTransformation,
  type TransformationErrors,
  toTransformationValues,
  type TransformationValues,
} from '../fields/transformation-values';
import { TransformationFields } from '../fields/TransformationFields';
import type { FirehoseStreamDetails } from '../firehose-types';
import { EditStreamPage, findUnknownDestination } from './EditStreamPage';
import { type SectionDefinition, SectionForm } from './SectionForm';

const TITLE = 'Edit transform and convert records';

const DEFINITION: SectionDefinition<'transformation', TransformationValues, TransformationErrors> =
  {
    section: 'transformation',
    label: 'transformation settings',
    verb: 'were',
    title: TITLE,
    read: (stream) => stream.transformation,
    toValues: (stream) => toTransformationValues(stream.transformation),
    toSection: (stream, opened, values) =>
      toEditedTransformation(stream.transformation, opened, values),
    findErrors: findTransformationErrors,
    describe: describeTransformation,
    groups: [
      ['usesLambda', 'functionArn'],
      ['decompressesLogs', 'extractsMessages'],
    ],
  };

/** Without the function nobody would make the keys, and every record would fail. */
function findReasonToKeepFunction({
  destination,
  transformation,
}: FirehoseStreamDetails): string | undefined {
  if (destination.type !== 'S3' || transformation.lambda === null) return undefined;
  const [key] = functionKeysIn(destination.prefix);
  return key === undefined
    ? undefined
    : `The S3 bucket prefix takes the key "${key}" from this function. To turn the function off, change the prefix in the destination settings first.`;
}

export function EditTransformationPage() {
  return (
    <EditStreamPage title={TITLE} findReasonAgainst={findUnknownDestination}>
      {(openedWith) => (
        <SectionForm openedWith={openedWith} definition={DEFINITION}>
          {({ values, change, errors = {} }) => (
            <Container
              header={
                <Header
                  variant="h2"
                  description="Configure Amazon Data Firehose to transform and convert your record data."
                >
                  Transform and convert records - <i>optional</i>
                </Header>
              }
            >
              <TransformationFields
                values={values}
                errors={errors}
                canDecompress={openedWith.destination.type === 'S3'}
                isNew={false}
                functionStaysReason={findReasonToKeepFunction(openedWith)}
                onChange={change}
              />
            </Container>
          )}
        </SectionForm>
      )}
    </EditStreamPage>
  );
}
