import { useCollection } from '@cloudscape-design/collection-hooks';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';

import type { PromptTest } from './use-prompt-test';

interface TestVariablesProps {
  /** The names of the variables. */
  variables: readonly string[];
  test: PromptTest;
}

/** The variables of a prompt with the values for a test. They are not saved with the prompt. */
export function TestVariables({
  variables,
  test: { testValues, setTestValue },
}: TestVariablesProps) {
  const { items, collectionProps } = useCollection(
    variables.map((name) => ({ name })),
    { sorting: {} },
  );
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText="Test variables"
      headerCounter={`(${variables.length})`}
      headerDescription="The variables you define in the prompt are listed here. You can add values to test the prompt output in the test window. These values are temporary and aren't saved to your prompt."
    >
      <Table
        {...collectionProps}
        variant="borderless"
        items={items}
        trackBy="name"
        ariaLabels={{ tableLabel: 'Test variables' }}
        empty="No variables"
        columnDefinitions={[
          {
            id: 'name',
            header: 'Variable name',
            cell: ({ name }) => name,
            sortingField: 'name',
            isRowHeader: true,
          },
          {
            id: 'value',
            header: (
              <>
                Variable value - <i>Optional</i>
              </>
            ),
            cell: ({ name }) => (
              <Textarea
                value={testValues.get(name) ?? ''}
                rows={1}
                ariaLabel={`Value of ${name}`}
                placeholder="Enter value"
                onChange={({ detail }) => setTestValue(name, detail.value)}
              />
            ),
          },
        ]}
      />
    </ExpandableSection>
  );
}
