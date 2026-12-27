import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../../../components/InfoLink';
import { S3Field } from './CommonFields';

interface LocationTexts {
  label: string;
  description: string;
  placeholder: string;
}

export interface DatasetsTexts {
  title: string;
  description?: ReactNode;
  infoTopic?: string;
  dataset: LocationTexts;
  results: LocationTexts;
}

interface DatasetLocations {
  datasetS3Uri: string;
  outputS3Uri: string;
}

interface DatasetsContainerProps extends DatasetLocations {
  texts: DatasetsTexts;
  errors: Partial<DatasetLocations> | null;
  onChange: (changes: Partial<DatasetLocations>) => void;
}

/** Where the prompts are and where the results go. */
export function DatasetsContainer({
  texts,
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
          info={texts.infoTopic && <InfoLink topic={texts.infoTopic} />}
          description={texts.description}
        >
          {texts.title}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <S3Field
          {...texts.dataset}
          value={datasetS3Uri}
          errorText={errors?.datasetS3Uri}
          onChange={(value) => onChange({ datasetS3Uri: value })}
        />
        <S3Field
          {...texts.results}
          value={outputS3Uri}
          errorText={errors?.outputS3Uri}
          onChange={(value) => onChange({ outputS3Uri: value })}
        />
      </SpaceBetween>
    </Container>
  );
}
