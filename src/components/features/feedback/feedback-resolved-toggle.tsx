'use client';
import { useState } from 'react';
import { Flex, Switch } from '@radix-ui/themes';
import { useUpdateFeedback } from '@/api/admin';
import { FeedbackSummary } from '@/api/methods.schemas';
import { GenericErrorCallout } from '@/components/ui/generic-error';
import { invalidateFeedbackLists } from '@/components/features/feedback/feedback-utils';

interface FeedbackResolvedToggleProps {
  feedback: FeedbackSummary;
}

export function FeedbackResolvedToggle({ feedback }: FeedbackResolvedToggleProps) {
  const [isSaving, setIsSaving] = useState(false);

  const { trigger, error } = useUpdateFeedback(feedback.organization_id, feedback.id);

  const handleToggle = async (resolved: boolean) => {
    setIsSaving(true);
    await trigger({ resolved }, { throwOnError: false });
    await invalidateFeedbackLists(feedback.organization_id);
    setIsSaving(false);
  };

  return (
    <Flex direction="column" align="center" gap="1">
      <Switch checked={feedback.resolved} onCheckedChange={handleToggle} disabled={isSaving} aria-label="Resolved" />
      {error ? <GenericErrorCallout title="Failed to update feedback" error={error} /> : null}
    </Flex>
  );
}
