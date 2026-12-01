'use client';
import { useState } from 'react';
import { Button, Dialog, Flex, IconButton } from '@radix-ui/themes';
import { Pencil2Icon } from '@radix-ui/react-icons';
import { useUpdateFeedback } from '@/api/admin';
import { FeedbackSummary } from '@/api/methods.schemas';
import { XSpinner } from '@/components/ui/x-spinner';
import { GenericErrorCallout } from '@/components/ui/generic-error';
import { FeedbackFormData, FeedbackFormFields } from '@/components/features/feedback/feedback-form-fields';
import { invalidateFeedbackLists } from '@/components/features/feedback/feedback-utils';

const formDataFromFeedback = (feedback: FeedbackSummary): FeedbackFormData => ({
  text: feedback.text,
  tags: feedback.tags,
  visibility: feedback.visibility,
  signed: feedback.signed,
});

interface EditFeedbackDialogProps {
  feedback: FeedbackSummary;
}

export function EditFeedbackDialog({ feedback }: EditFeedbackDialogProps) {
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState(() => formDataFromFeedback(feedback));

  const { trigger, isMutating, error, reset } = useUpdateFeedback(feedback.organization_id, feedback.id, {
    swr: {
      onSuccess: async () => {
        handleClose();
        await invalidateFeedbackLists(feedback.organization_id);
      },
    },
  });

  const handleClose = () => {
    reset();
    setOpen(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setFormData(formDataFromFeedback(feedback));
      setOpen(true);
    } else {
      handleClose();
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    // Only the author may send visibility and signed; the API rejects them from anyone else.
    const body = feedback.can_change_privacy ? formData : { text: formData.text, tags: formData.tags };
    await trigger(body, { throwOnError: false });
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger>
        <IconButton color="gray" variant="soft" aria-label="Edit feedback">
          <Pencil2Icon />
        </IconButton>
      </Dialog.Trigger>
      <Dialog.Content maxWidth="640px">
        {isMutating ? (
          <XSpinner message="Updating feedback…" />
        ) : (
          <form onSubmit={handleSubmit}>
            <Dialog.Title>Edit Feedback</Dialog.Title>

            {error ? <GenericErrorCallout title="Failed to update feedback" error={error} /> : null}

            <FeedbackFormFields
              value={formData}
              onChange={setFormData}
              showPrivacyFields={feedback.can_change_privacy}
            />

            <Flex gap="3" mt="4" justify="end">
              <Dialog.Close>
                <Button variant="soft" color="gray">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit">Update</Button>
            </Flex>
          </form>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}
