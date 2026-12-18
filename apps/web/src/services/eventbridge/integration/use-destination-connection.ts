import { useReportError } from '../../../shell/notifications';
import {
  type ApiDestinationFormValues,
  buildNewConnectionInput,
} from './api-destination-form-model';
import { useCreateConnection } from './integration-queries';

/**
 * The connection an API destination form chose: the existing one, or a new one created first.
 * Null when creating it failed, which is already reported.
 */
export function useDestinationConnection(): {
  resolveConnectionArn: (values: ApiDestinationFormValues) => Promise<string | null>;
  isPending: boolean;
} {
  const reportError = useReportError();
  const createConnection = useCreateConnection();

  function resolveConnectionArn(values: ApiDestinationFormValues): Promise<string | null> {
    const input = buildNewConnectionInput(values);
    if (!input) return Promise.resolve(values.connectionArn);
    return new Promise((resolve) => {
      createConnection.mutate(input, {
        onSuccess: ({ arn }) => resolve(arn),
        onError: (error) => {
          reportError(error, 'Failed to create connection');
          resolve(null);
        },
      });
    });
  }

  return { resolveConnectionArn, isPending: createConnection.isPending };
}
