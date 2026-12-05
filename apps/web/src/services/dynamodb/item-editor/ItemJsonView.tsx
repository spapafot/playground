import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Toggle from '@cloudscape-design/components/toggle';

import { JsonEditor } from '../../../components/JsonEditor';
import { useNotifications } from '../../../shell/notifications';

const EDITOR_HEIGHT_PX = 480;
export const ITEM_JSON_LABEL = 'Item JSON';

interface ItemJsonViewProps {
  text: string;
  isDynamoDbJson: boolean;
  /** A conversion or validation problem; the editor shows syntax errors by itself. */
  errorText: string | null;
  onTextChange: (text: string) => void;
  onDynamoDbJsonChange: (isDynamoDbJson: boolean) => void;
}

/** The JSON view of the item editor, in DynamoDB JSON or plain JSON. */
export function ItemJsonView({
  text,
  isDynamoDbJson,
  errorText,
  onTextChange,
  onDynamoDbJsonChange,
}: ItemJsonViewProps) {
  const { notify } = useNotifications();

  async function copyText(): Promise<void> {
    const id = 'copy-item-json';
    try {
      await navigator.clipboard.writeText(text);
      notify({ id, type: 'success', content: 'Attributes copied.' });
    } catch {
      notify({ id, type: 'error', content: 'Failed to copy the attributes.' });
    }
  }

  return (
    <Container
      header={
        <Header
          info={
            <Toggle
              checked={isDynamoDbJson}
              onChange={({ detail }) => onDynamoDbJsonChange(detail.checked)}
            >
              View DynamoDB JSON
            </Toggle>
          }
          actions={
            <Button iconName="copy" formAction="none" onClick={() => void copyText()}>
              Copy
            </Button>
          }
        >
          Attributes
        </Header>
      }
    >
      <JsonEditor
        value={text}
        onChange={onTextChange}
        ariaLabel={ITEM_JSON_LABEL}
        height={EDITOR_HEIGHT_PX}
        errorText={errorText ?? undefined}
      />
    </Container>
  );
}
