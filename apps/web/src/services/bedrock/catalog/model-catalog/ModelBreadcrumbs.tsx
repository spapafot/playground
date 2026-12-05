import type { Breadcrumb, RouteChromeProps } from '../../../types';
import { useFoundationModel } from '../catalog-queries';

/** "Model catalog" > model: the crumb shows the model id until the model name has loaded. */
const MODEL_CRUMB_INDEX = 1;

export function ModelBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data: model } = useFoundationModel(params.modelId ?? '');
  if (!model) return render(defaultItems);
  return render(
    defaultItems.map((item, index) =>
      index === MODEL_CRUMB_INDEX ? { ...item, text: model.modelName } : item,
    ),
  );
}
