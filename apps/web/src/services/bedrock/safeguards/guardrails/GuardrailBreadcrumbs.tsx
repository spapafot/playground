import type { Breadcrumb, RouteChromeProps } from '../../../types';
import { useGuardrail } from '../safeguards-queries';

// The crumbs after "Amazon Bedrock": "Guardrails" > the guardrail > the form
const GUARDRAIL_CRUMB_INDEX = 1;

/** Swaps in the guardrail's name once loaded; the id shows until then. */
export function GuardrailBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { data: guardrail } = useGuardrail(params.guardrailId ?? '');
  if (!guardrail) return render(defaultItems);
  return render(
    defaultItems.map((item, index) =>
      index === GUARDRAIL_CRUMB_INDEX ? { ...item, text: guardrail.name } : item,
    ),
  );
}
