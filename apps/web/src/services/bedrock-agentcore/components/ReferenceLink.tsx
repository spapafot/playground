import { RouterLink } from '../../../components/RouterLink';
import { toolsPaths } from '../tools/tools-paths';
import { useGateways } from '../tools/tools-queries';

interface ReferenceLinkProps {
  href: string;
  name: string;
  /** False while that is not known, so that nothing is called deleted by mistake. */
  isDeleted: boolean;
}

/** A link to what a resource refers to, or its name alone once that was deleted. */
export function ReferenceLink({ href, name, isDeleted }: ReferenceLinkProps) {
  return isDeleted ? `${name} (deleted)` : <RouterLink href={href}>{name}</RouterLink>;
}

export function GatewayLink({ id }: { id: string }) {
  const { data: gateways } = useGateways();
  const isDeleted = gateways !== undefined && !gateways.some((gateway) => gateway.id === id);
  return <ReferenceLink href={toolsPaths.gateway(id)} name={id} isDeleted={isDeleted} />;
}
