'use client';
import { Badge, Flex, Switch, Text } from '@radix-ui/themes';
import { useUpdateFeedback } from '@/api/admin';
import { FeedbackSummary } from '@/api/methods.schemas';
import { invalidateFeedbackLists } from '@/components/features/feedback/feedback-utils';

interface FeedbackResolvedToggleProps {
  feedback: FeedbackSummary;
}

export function FeedbackResolvedToggle({ feedback }: FeedbackResolvedToggleProps) {
  const { trigger, isMutating, error } = useUpdateFeedback(feedback.organization_id, feedback.id, {
    swr: {
      onSuccess: () => invalidateFeedbackLists(feedback.organization_id),
    },
  });

  const handleToggle = async (resolved: boolean) => {
    await trigger({ resolved }, { throwOnError: false });
  };

  if (!feedback.can_resolve) {
    return (
      <Badge color={feedback.resolved ? 'green' : 'gray'} variant="soft">
        {feedback.resolved ? 'Resolved' : 'Open'}
      </Badge>
    );
  }

  return (
    <Flex direction="column" align="center" gap="1">
      <Switch checked={feedback.resolved} onCheckedChange={handleToggle} disabled={isMutating} aria-label="Resolved" />
      {error ? (
        <Text size="1" color="red">
          Update failed.
        </Text>
      ) : null}
    </Flex>
  );
}
