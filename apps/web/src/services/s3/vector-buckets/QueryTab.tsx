import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { wholeNumberError } from '../shared/whole-number';
import { useQueryVectors } from './vector-buckets-queries';
import type { VectorIndexDetail, VectorIndexId } from './vector-buckets-types';
import { formatMetadata, parseJsonObject, parseVector } from './vector-text';

const DEFAULT_TOP_K = '10';
const TOP_K_RANGE = { min: 1, max: 10_000 };
const TEXT_ROWS = 3;

type QuerySource = 'stored' | 'data';

/** Finds the vectors nearest to a stored one or to typed numbers. */
export function QueryTab({ index, id }: { index: VectorIndexDetail; id: VectorIndexId }) {
  const queryVectors = useQueryVectors(id);
  const [source, setSource] = useState<QuerySource>('stored');
  const [vectorKey, setVectorKey] = useState('');
  const [dataText, setDataText] = useState('');
  const [topK, setTopK] = useState(DEFAULT_TOP_K);
  const [filterText, setFilterText] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const keyError = vectorKey.trim() ? undefined : 'Enter the key of a stored vector.';
  const data = parseVector(dataText, index.dimension);
  const filter = parseJsonObject(filterText);
  const topKError = wholeNumberError(topK, TOP_K_RANGE);
  const matches = queryVectors.data;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    const sourceError = source === 'stored' ? keyError : data.error;
    if (sourceError || topKError || filter.value === undefined) return;
    queryVectors.mutate({
      ...(source === 'stored' ? { vectorKey } : { vector: data.value }),
      topK: Number(topK),
      ...(filter.value ? { filter: filter.value } : {}),
    });
  }

  return (
    <SpaceBetween size="l">
      <form onSubmit={submit}>
        <Form
          actions={
            <Button variant="primary" loading={queryVectors.isPending}>
              Run query
            </Button>
          }
        >
          <Container
            header={
              <Header variant="h2" description="Returns the vectors most similar to the query.">
                Query vectors
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Query vector">
                <RadioGroup
                  value={source}
                  onChange={({ detail }) => setSource(detail.value as QuerySource)}
                  items={[
                    { value: 'stored', label: 'A vector of this index' },
                    { value: 'data', label: 'Vector data' },
                  ]}
                />
              </FormField>
              {source === 'stored' ? (
                <FormField label="Vector key" errorText={isSubmitted ? keyError : undefined}>
                  <Input value={vectorKey} onChange={({ detail }) => setVectorKey(detail.value)} />
                </FormField>
              ) : (
                <FormField
                  label="Query vector data"
                  description={`${index.dimension ?? 'The'} numbers, separated by commas.`}
                  errorText={isSubmitted ? data.error : undefined}
                >
                  <Textarea
                    rows={TEXT_ROWS}
                    value={dataText}
                    placeholder="[0.1, 0.2, 0.3]"
                    onChange={({ detail }) => setDataText(detail.value)}
                  />
                </FormField>
              )}
              <FormField
                label="Number of results (top K)"
                constraintText="1 to 10000"
                errorText={isSubmitted ? topKError : undefined}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  value={topK}
                  onChange={({ detail }) => setTopK(detail.value)}
                />
              </FormField>
              <FormField
                label={
                  <>
                    Metadata filter - <i>optional</i>
                  </>
                }
                description='A JSON object, such as {"genre": "drama"} or {"year": {"$gte": 2020}}.'
                errorText={isSubmitted ? filter.error : undefined}
              >
                <Textarea
                  rows={TEXT_ROWS}
                  value={filterText}
                  onChange={({ detail }) => setFilterText(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          </Container>
        </Form>
      </form>
      {queryVectors.error && (
        <Alert type="error" header="Failed to query vectors">
          {queryVectors.error.message}
        </Alert>
      )}
      {matches && (
        <Table
          items={matches}
          trackBy="key"
          header={
            <Header variant="h2" counter={`(${matches.length})`} description="Nearest first.">
              Results
            </Header>
          }
          empty={
            <EmptyState title="No matches" description="No vector matches the metadata filter." />
          }
          columnDefinitions={[
            { id: 'key', header: 'Key', cell: ({ key }) => key, isRowHeader: true },
            {
              id: 'distance',
              header: 'Distance',
              cell: ({ distance }) => distance ?? EMPTY_VALUE,
            },
            {
              id: 'metadata',
              header: 'Metadata',
              cell: ({ metadata }) => formatMetadata(metadata),
            },
          ]}
        />
      )}
    </SpaceBetween>
  );
}
