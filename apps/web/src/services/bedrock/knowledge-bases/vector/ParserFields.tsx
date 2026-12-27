import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../components/InfoLink';
import type { ModelSelection } from '../../components/model-selection';
import { ModelSelectField } from '../../components/ModelSelectField';
import {
  canParse,
  formatParser,
  isOfferedParser,
  type ParserChoice,
  type ParserErrors,
  type ParserInstructions,
} from './data-source-form';

const LABEL = 'Parsing strategy';
const PROMPT_LABEL = 'Instructions for the parser';

const PARSERS: { value: ParserChoice; description: string; parsed: string[]; output: string[] }[] =
  [
    {
      value: 'DEFAULT',
      description:
        'Best if only parsing text. This parser will ignore multimodal content. Commonly used with multimodal embedding model.',
      parsed: ['Text documents (e.g. Word, Excel, html, markdown, .txt, .csv)'],
      output: ['Extracted text'],
    },
    {
      value: 'BEDROCK_DATA_AUTOMATION',
      description:
        'Allows you to parse text and store multimodal content as text. Use this for high accuracy speech retrieval on audio/video files.',
      parsed: ['PDFs', 'Images', 'Audio', 'Video'],
      output: [
        'Extracted text',
        'Descriptions for images, visuals, figures, charts',
        'Transcription for audio/video',
        'Video summarization',
      ],
    },
    {
      value: 'BEDROCK_FOUNDATION_MODEL',
      description:
        'Optimal for more advanced text and image parsing use cases. You can use the default parser prompt or customize it for your use case.',
      parsed: ['PDFs', 'Images', 'Structured/formatted text documents', 'Visually rich documents'],
      output: ['Extracted text', 'Descriptions for images, visuals, figures, charts'],
    },
  ];

function BulletList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <Box variant="strong" fontSize="body-s">
        {title}
      </Box>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

const PARSER_TILES = PARSERS.map(({ value, description, parsed, output }) => ({
  value,
  label: formatParser(value),
  description: (
    <SpaceBetween size="xs">
      <div>{description}</div>
      <BulletList title="Data parsed:" items={parsed} />
      <BulletList title="Parser output:" items={output} />
    </SpaceBetween>
  ),
}));

interface ParserFieldsProps {
  value: ParserInstructions;
  /** The model of the foundation model parser. */
  modelName: string | null;
  /** The parser that an existing data source has, which may be one that is not offered. */
  storedParser?: ParserChoice;
  errors: ParserErrors | null;
  onChange: (changes: Partial<ParserInstructions>) => void;
  onModelChange: (model: ModelSelection) => void;
}

export function ParserFields({
  value,
  modelName,
  storedParser = 'DEFAULT',
  errors,
  onChange,
  onModelChange,
}: ParserFieldsProps) {
  const tiles = isOfferedParser(storedParser)
    ? PARSER_TILES
    : [
        ...PARSER_TILES,
        {
          value: storedParser,
          label: formatParser(storedParser),
          description: 'The parser that this data source has now.',
        },
      ];
  return (
    <SpaceBetween size="m">
      <FormField
        stretch
        label={LABEL}
        info={<InfoLink topic={LABEL} />}
        description="The Amazon Bedrock Default parser handles common text formats, while specialized parsers are needed for other content types. Any remaining non-parseable content is processed according to the chosen embedding model's capabilities."
      >
        <Tiles
          columns={3}
          value={value.parser}
          items={tiles}
          onChange={({ detail }) => onChange({ parser: detail.value as ParserChoice })}
        />
      </FormField>
      <Alert type="info">
        The emulator stores the parsing and chunking settings but does not apply them: it indexes
        the text of each file as one chunk.
      </Alert>
      {value.parser === 'BEDROCK_FOUNDATION_MODEL' && (
        <SpaceBetween size="m">
          <FormField label="Choose foundation model for parsing" errorText={errors?.parserModel}>
            <SpaceBetween size="xs">
              {modelName && <Box>{modelName}</Box>}
              <ModelSelectField
                value={null}
                selectText={modelName ? 'Change' : undefined}
                filterModel={canParse}
                onChange={onModelChange}
              />
            </SpaceBetween>
          </FormField>
          <FormField
            stretch
            label={
              <>
                {PROMPT_LABEL} - <i>optional</i>
              </>
            }
            description="Leave this empty to use the default prompt of Amazon Bedrock."
            errorText={errors?.parserPrompt}
          >
            <Textarea
              value={value.parserPrompt}
              ariaLabel={PROMPT_LABEL}
              onChange={({ detail }) => onChange({ parserPrompt: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
