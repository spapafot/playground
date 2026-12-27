import { RouterLink } from '../../../../components/RouterLink';
import { bedrockPaths, pathSegment } from '../../bedrock-paths';
import { arnResourceId, type ModelNames } from '../inference-format';

interface ThroughputModelLinkProps {
  modelArn: string;
  names: ModelNames;
}

export function ThroughputModelLink({ modelArn, names }: ThroughputModelLinkProps) {
  return (
    <RouterLink href={`${bedrockPaths.modelCatalog}/${pathSegment(arnResourceId(modelArn))}`}>
      {names.modelName(modelArn)}
    </RouterLink>
  );
}
