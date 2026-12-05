import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Input from '@cloudscape-design/components/input';

interface UrlListEditorProps {
  /** Names each input ("Callback URL 1") so it can be told apart. */
  itemLabel: string;
  urls: string[];
  /** One entry per URL, undefined when the URL is fine. */
  itemErrors: (string | undefined)[];
  onChange: (urls: string[]) => void;
}

interface UrlItem {
  url: string;
}

export function UrlListEditor({ itemLabel, urls, itemErrors, onChange }: UrlListEditorProps) {
  function changeUrl(index: number, url: string): void {
    onChange(urls.map((current, currentIndex) => (currentIndex === index ? url : current)));
  }

  return (
    <AttributeEditor<UrlItem>
      items={urls.map((url) => ({ url }))}
      definition={[
        {
          label: 'URL',
          control: (item, index) => (
            <Input
              value={item.url}
              placeholder="https://"
              inputMode="url"
              ariaLabel={`${itemLabel} ${index + 1}`}
              onChange={({ detail }) => changeUrl(index, detail.value)}
            />
          ),
          errorText: (_item, index) => itemErrors[index],
        },
      ]}
      addButtonText="Add URL"
      removeButtonText="Remove"
      empty="No URLs"
      onAddButtonClick={() => onChange([...urls, ''])}
      onRemoveButtonClick={({ detail }) =>
        onChange(urls.filter((_url, index) => index !== detail.itemIndex))
      }
    />
  );
}
