'use client';
import { CheckboxCards, Flex, RadioGroup, Switch, Text, TextArea } from '@radix-ui/themes';
import { FeedbackTag, FeedbackVisibility } from '@/api/methods.schemas';
import { PRODUCT_NAME } from '@/services/constants';
import { FEEDBACK_TAG_LABELS, FEEDBACK_VISIBILITY_CONFIG } from '@/components/features/feedback/feedback-utils';

const MAX_TEXT_LENGTH = 5000;

export interface FeedbackFormData {
  text: string;
  tags: FeedbackTag[];
  visibility: FeedbackVisibility;
  signed: boolean;
}

interface FeedbackFormFieldsProps {
  value: FeedbackFormData;
  onChange: (value: FeedbackFormData) => void;
  showPrivacyFields: boolean;
}

export function FeedbackFormFields({ value, onChange, showPrivacyFields }: FeedbackFormFieldsProps) {
  return (
    <Flex direction="column" gap="4">
      <label>
        <Text as="div" size="2" mb="1" weight="bold">
          Feedback
        </Text>
        <TextArea
          value={value.text}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
          placeholder="Tell us what's working, what isn't, or what you need help with."
          rows={5}
          maxLength={MAX_TEXT_LENGTH}
          required
        />
      </label>

      <Flex direction="column" gap="1">
        <Text size="2" weight="bold">
          Tags
        </Text>
        <Text size="1" color="gray">
          Optional. Choose the areas this is about.
        </Text>
        <CheckboxCards.Root
          value={value.tags}
          onValueChange={(tags) => onChange({ ...value, tags: tags as FeedbackTag[] })}
          columns={{ initial: '1', sm: '2' }}
          size="1"
          gap="2"
        >
          {Object.values(FeedbackTag).map((tag) => (
            <CheckboxCards.Item key={tag} value={tag}>
              <Text size="2">{FEEDBACK_TAG_LABELS[tag]}</Text>
            </CheckboxCards.Item>
          ))}
        </CheckboxCards.Root>
      </Flex>

      {showPrivacyFields ? (
        <>
          <Flex direction="column" gap="2">
            <Text size="2" weight="bold">
              Who can see this
            </Text>
            <RadioGroup.Root
              value={value.visibility}
              onValueChange={(visibility) => onChange({ ...value, visibility: visibility as FeedbackVisibility })}
            >
              <Flex direction="column" gap="2">
                {Object.values(FeedbackVisibility).map((visibility) => (
                  <RadioGroup.Item key={visibility} value={visibility}>
                    <Flex direction="column">
                      <Text size="2" weight="medium">
                        {FEEDBACK_VISIBILITY_CONFIG[visibility].label}
                      </Text>
                      <Text size="1" color="gray">
                        {FEEDBACK_VISIBILITY_CONFIG[visibility].description}
                      </Text>
                    </Flex>
                  </RadioGroup.Item>
                ))}
              </Flex>
            </RadioGroup.Root>
          </Flex>

          <Text as="label" size="2">
            <Flex gap="2" align="start">
              <Switch checked={value.signed} onCheckedChange={(signed) => onChange({ ...value, signed })} />
              <Flex direction="column">
                <Text weight="medium">Show my email address with this feedback</Text>
                <Text size="1" color="gray">
                  When off, no one can see who sent it, including the {PRODUCT_NAME} team.
                </Text>
              </Flex>
            </Flex>
          </Text>
        </>
      ) : null}
    </Flex>
  );
}
