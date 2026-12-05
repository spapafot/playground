import { NotFoundState } from '../../../../components/NotFoundState';

interface ResourceNotFoundProps {
  /** For example "Memory". */
  resourceLabel: string;
  id: string;
  backHref: string;
  backText: string;
}

export function ResourceNotFound({ resourceLabel, id, backHref, backText }: ResourceNotFoundProps) {
  return (
    <NotFoundState
      title={`${resourceLabel} not found`}
      message={`${resourceLabel} ${id} does not exist in the emulator.`}
      backHref={backHref}
      backText={backText}
    />
  );
}
