import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../../components/InfoLink';
import { DEFAULT_REGION } from '../../../../../config';
import { S3Field } from './CommonFields';

interface DatasetLocations {
  datasetS3Uri: string;
  outputS3Uri: string;
}

interface DatasetsContainerProps extends DatasetLocations {
  title: string;
  resultsDescription: string;
  datasetPlaceholder: string;
  outputPlaceholder: string;
  errors: Partial<DatasetLocations> | null;
  onChange: (changes: Partial<DatasetLocations>) => void;
}

/** Where the prompts are and where the results go. */
export function DatasetsContainer({
  title,
  resultsDescription,
  datasetPlaceholder,
  outputPlaceholder,
  datasetS3Uri,
  outputS3Uri,
  errors,
  onChange,
}: DatasetsContainerProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic={title} />}
          description={
            <>
              Choose input and output S3 locations. Buckets must be in your current AWS region,
              which is <b>{DEFAULT_REGION}</b>.
            </>
          }
        >
          {title}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <S3Field
          label="Choose a prompt dataset"
          description="This is the location in S3 where your prompt dataset is stored."
          placeholder={datasetPlaceholder}
          value={datasetS3Uri}
          errorText={errors?.datasetS3Uri}
          onChange={(value) => onChange({ datasetS3Uri: value })}
        />
        <S3Field
          label="Evaluation results"
          description={resultsDescription}
          placeholder={outputPlaceholder}
          value={outputS3Uri}
          errorText={errors?.outputS3Uri}
          onChange={(value) => onChange({ outputS3Uri: value })}
        />
      </SpaceBetween>
    </Container>
  );
}
