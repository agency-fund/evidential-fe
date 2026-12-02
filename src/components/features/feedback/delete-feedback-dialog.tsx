'use client';
import { IconButton } from '@radix-ui/themes';
import { TrashIcon } from '@radix-ui/react-icons';
import { useDeleteFeedback } from '@/api/admin';
import { FeedbackSummary } from '@/api/methods.schemas';
import { DeleteAlertDialog } from '@/components/ui/delete-alert-dialog';
import { invalidateFeedbackLists } from '@/components/features/feedback/feedback-utils';

interface DeleteFeedbackDialogProps {
  feedback: FeedbackSummary;
}

export function DeleteFeedbackDialog({ feedback }: DeleteFeedbackDialogProps) {
  const { trigger, isMutating, error } = useDeleteFeedback(
    feedback.organization_id,
    feedback.id,
    { allow_missing: true },
    {
      swr: {
        onSuccess: () => invalidateFeedbackLists(feedback.organization_id),
      },
    },
  );

  return (
    <DeleteAlertDialog
      title="Delete Feedback"
      description="Are you sure you want to delete this feedback? This action cannot be undone."
      trigger={trigger}
      loading={isMutating}
      error={error}
      renderTrigger={() => (
        <IconButton color="red" variant="soft" aria-label="Delete feedback">
          <TrashIcon />
        </IconButton>
      )}
    />
  );
}
