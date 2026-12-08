import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';

import { JsonBlock } from '../../../../components/JsonBlock';
import type { TaskDefinition } from '../task-definitions-types';

function download(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** The task definition as DescribeTaskDefinition returns it (built without a capture). */
export function JsonTab({ taskDefinition }: { taskDefinition: TaskDefinition }) {
  const text = JSON.stringify(taskDefinition, null, 2);
  const fileName = `${taskDefinition.family ?? 'task-definition'}-revision${taskDefinition.revision ?? ''}.json`;
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={<Button onClick={() => download(fileName, text)}>Download JSON</Button>}
        >
          JSON
        </Header>
      }
    >
      <JsonBlock text={text} label="Task definition JSON" showCopyButton />
    </Container>
  );
}
