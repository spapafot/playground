import { CidrListEditor } from '../components/CidrListEditor';
import { MAX_STATIC_PREFIXES, validateStaticPrefixes } from './static-prefixes';

interface StaticPrefixesEditorProps {
  prefixes: readonly string[];
  showErrors: boolean;
  onChange: (prefixes: string[]) => void;
}

/** The networks behind the customer gateway, one CIDR block per row. */
export function StaticPrefixesEditor({
  prefixes,
  showErrors,
  onChange,
}: StaticPrefixesEditorProps) {
  return (
    <CidrListEditor
      label="Static IP prefixes"
      itemLabel="Static IP prefix"
      cidrs={prefixes}
      errors={showErrors ? validateStaticPrefixes(prefixes) : undefined}
      maxCount={MAX_STATIC_PREFIXES}
      placeholder="192.168.0.0/24"
      addButtonText="Add static route"
      fullText="The connection has its maximum number of routes."
      emptyText="No static routes."
      onChange={onChange}
    />
  );
}
