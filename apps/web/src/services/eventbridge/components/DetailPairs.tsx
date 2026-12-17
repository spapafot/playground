import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';

const DETAIL_COLUMNS = 3;

interface DetailPairsProps {
  title: string;
  items: KeyValuePairsProps.Item[];
}

/** A container of labels and values on a details page. */
export function DetailPairs({ title, items }: DetailPairsProps) {
  return (
    <Container header={<Header variant="h2">{title}</Header>}>
      <KeyValuePairs columns={DETAIL_COLUMNS} items={items} />
    </Container>
  );
}
