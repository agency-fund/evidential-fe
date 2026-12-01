'use client';
import * as Collapsible from '@radix-ui/react-collapsible';
import { ChevronDownIcon, ChevronRightIcon } from '@radix-ui/react-icons';
import { useState } from 'react';
import { CheckboxCards, Flex, Text, TextArea } from '@radix-ui/themes';
import { FeedbackTag } from '@/api/methods.schemas';
import { FEEDBACK_TAG_LABELS } from '@/components/features/feedback/feedback-utils';

const MAX_TEXT_LENGTH = 5000;

export interface FeedbackFormData {
  text: string;
  tags: FeedbackTag[];
}

interface FeedbackFormFieldsProps {
  value: FeedbackFormData;
  onChange: (value: FeedbackFormData) => void;
  showPrivacyFields: boolean;
}

export function FeedbackFormFields({ value, onChange }: FeedbackFormFieldsProps) {
  const [showTags, setShowTags] = useState(value.tags.length > 0);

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

      <Collapsible.Root open={showTags} onOpenChange={setShowTags}>
        <Collapsible.Trigger style={{ all: 'unset', cursor: 'pointer' }}>
          <Flex align="center" gap="1">
            {showTags ? <ChevronDownIcon /> : <ChevronRightIcon />}
            <Text size="2" weight="bold">
              Add more information
            </Text>
          </Flex>
        </Collapsible.Trigger>
        <Collapsible.Content>
          <Flex direction="column" gap="1" mt="2">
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
        </Collapsible.Content>
      </Collapsible.Root>
    </Flex>
  );
}
