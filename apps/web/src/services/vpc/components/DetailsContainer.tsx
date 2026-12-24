import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';

const DETAILS_COLUMNS = 4;

/** The "Details" container at the top of a details page. */
export function DetailsContainer({ items }: { items: readonly KeyValuePairsProps.Item[] }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs columns={DETAILS_COLUMNS} items={items} />
    </Container>
  );
}
