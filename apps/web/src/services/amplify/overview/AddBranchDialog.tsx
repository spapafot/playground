import { Alert, Button, TextField } from '@aws-amplify/ui-react';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { useCreateAmplifyBranch } from '../amplify-queries';
import { branchNameProblem, errorMessage } from '../create/create-validation';
import { AmplifyDialog, useAmplifyToast } from '../ui';

export interface AddBranchDialogProps {
  appId: string;
  open: boolean;
  onClose: () => void;
}

/** "Add branch" and "Connect a new branch" (built without a capture): one branch name. */
export function AddBranchDialog(props: AddBranchDialogProps) {
  // Each opening starts with an empty form.
  return props.open ? <OpenAddBranchDialog {...props} /> : null;
}

function OpenAddBranchDialog({ appId, onClose }: AddBranchDialogProps) {
  const toast = useAmplifyToast();
  const createBranch = useCreateAmplifyBranch(appId);
  const [branchName, setBranchName] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const problem = isSubmitted ? branchNameProblem(branchName) : null;

  function submit(): void {
    setIsSubmitted(true);
    if (branchNameProblem(branchName)) {
      return;
    }
    createBranch.mutate(
      { branchName: branchName.trim() },
      {
        onSuccess: (branch) => {
          toast.show({ type: 'success', message: `Successfully added ${branch.branchName}.` });
          onClose();
        },
      },
    );
  }

  return (
    <AmplifyDialog
      open
      onClose={onClose}
      heading="Add branch"
      maxWidth={560}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <DoubleClickGuard>
            <Button
              variation="primary"
              isLoading={createBranch.isPending}
              loadingText="Add branch"
              onClick={submit}
            >
              Add branch
            </Button>
          </DoubleClickGuard>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <TextField
          label="Branch name"
          data-autofocus
          value={branchName}
          onChange={(event) => setBranchName(event.target.value)}
          hasError={Boolean(problem)}
          errorMessage={problem ?? undefined}
        />
      </form>
      {createBranch.isError && (
        <Alert variation="error" marginTop="medium">
          {errorMessage(createBranch.error)}
        </Alert>
      )}
    </AmplifyDialog>
  );
}
