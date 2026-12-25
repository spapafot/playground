import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { EditFunctionForm } from '../components/EditFunctionForm';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { useFunctionCodeSigningConfig, useSetFunctionCodeSigningConfig } from './code-signing-api';
import { CodeSigningConfigSelect } from './CodeSigningConfigSelect';

function CodeSigningForm({
  functionName,
  currentArn,
}: {
  functionName: string;
  currentArn: string;
}) {
  const mutation = useSetFunctionCodeSigningConfig(functionName);
  const [arn, setArn] = useState(currentArn);
  const [isSubmitted, setIsSubmitted] = useState(false);

  function getInput(): string | undefined {
    setIsSubmitted(true);
    return arn || undefined;
  }

  return (
    <EditFunctionForm
      functionName={functionName}
      title="Edit code signing"
      backPath={lambdaPaths.function(functionName, 'configure', 'codeSigning')}
      mutation={mutation}
      getInput={getInput}
      openedWith={currentArn}
    >
      <Container header={<Header variant="h2">Code signing</Header>}>
        <CodeSigningConfigSelect
          value={arn}
          onChange={setArn}
          errorText={isSubmitted && !arn ? 'Choose a code signing configuration.' : undefined}
        />
      </Container>
    </EditFunctionForm>
  );
}

export function EditFunctionCodeSigningPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunctionCodeSigningConfig(functionName);
  return (
    <FormQueryState query={query} resourceLabel="code signing configuration">
      {(config) => <CodeSigningForm functionName={functionName} currentArn={config?.arn ?? ''} />}
    </FormQueryState>
  );
}
