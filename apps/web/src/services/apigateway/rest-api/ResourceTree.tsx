import { RouterLink } from '../../../components/RouterLink';
import { apigatewayPaths } from '../apigateway-paths';
import type { ResourceTreeNode } from './rest-api-model';
import './rest-api.css';

const INDENT_PX = 16;
const METHOD_INDENT_LEVELS = 1;

interface ResourceTreeProps {
  apiId: string;
  nodes: ResourceTreeNode[];
  selectedResourceId: string | undefined;
}

/** Built without a capture: the console's resource tree, one line per resource and method. */
export function ResourceTree({ apiId, nodes, selectedResourceId }: ResourceTreeProps) {
  return (
    <nav aria-label="Resource tree">
      <ul className="playground-apigateway-resource-tree">
        {nodes.map(({ resource, depth, label }) => {
          const isSelected = resource.id === selectedResourceId;
          return (
            <li key={resource.id}>
              <div
                style={{ paddingInlineStart: `${depth * INDENT_PX}px` }}
                className={isSelected ? 'playground-apigateway-resource-tree-selected' : undefined}
              >
                <RouterLink
                  href={apigatewayPaths.restResource(apiId, resource.id)}
                  ariaLabel={`Resource ${resource.path}`}
                >
                  {label}
                </RouterLink>
              </div>
              {resource.methods.length > 0 && (
                <ul className="playground-apigateway-resource-tree">
                  {resource.methods.map((method) => (
                    <li
                      key={method.httpMethod}
                      className="playground-apigateway-resource-tree-method"
                      style={{
                        paddingInlineStart: `${(depth + METHOD_INDENT_LEVELS) * INDENT_PX}px`,
                      }}
                    >
                      <RouterLink
                        href={apigatewayPaths.restMethod(apiId, resource.id, method.httpMethod)}
                        ariaLabel={`${method.httpMethod} ${resource.path}`}
                      >
                        {method.httpMethod}
                      </RouterLink>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
