import { QueryState } from '../components/QueryState';
import { useMicrovms } from './microvms-api';
import { MicrovmsTable } from './MicrovmsTable';

/** Side navigation > MicroVMs > MicroVMs. */
export function MicrovmListPage() {
  const query = useMicrovms();
  return (
    <QueryState query={query} resourceLabel="MicroVMs">
      {(microvms) => (
        <MicrovmsTable
          microvms={microvms}
          isLoading={false}
          variant="full-page"
          headerVariant="h1"
        />
      )}
    </QueryState>
  );
}
