'use client';
import { useState } from 'react';
import { Button, Dialog, Flex } from '@radix-ui/themes';
import { useCreateFeedback } from '@/api/admin';
import { PRODUCT_NAME } from '@/services/constants';
import { XSpinner } from '@/components/ui/x-spinner';
import { GenericErrorCallout } from '@/components/ui/generic-error';
import { FeedbackFormData, FeedbackFormFields } from '@/components/features/feedback/feedback-form-fields';
import { invalidateFeedbackLists } from '@/components/features/feedback/feedback-utils';

const defaultFormData = (): FeedbackFormData => ({
  text: '',
  tags: [],
});

interface AddFeedbackDialogProps {
  organizationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddFeedbackDialog({ organizationId, open, onOpenChange }: AddFeedbackDialogProps) {
  const [sent, setSent] = useState(false);
  const [formData, setFormData] = useState(defaultFormData);

  const { trigger, isMutating, error, reset } = useCreateFeedback(organizationId, {
    swr: {
      onSuccess: async () => {
        setSent(true);
        await invalidateFeedbackLists(organizationId);
      },
    },
  });

  const canSend = formData.text.trim() !== '';

  const handleClose = () => {
    setFormData(defaultFormData());
    setSent(false);
    reset();
    onOpenChange(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
    } else {
      handleClose();
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await trigger(formData, { throwOnError: false });
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Content maxWidth="640px">
        {isMutating ? (
          <XSpinner message="Sending feedback…" />
        ) : sent ? (
          <>
            <Dialog.Title>Feedback Sent</Dialog.Title>
            <Dialog.Description size="2">Thanks. Your feedback has been sent.</Dialog.Description>
            <Flex mt="4" justify="end">
              <Dialog.Close>
                <Button>Close</Button>
              </Dialog.Close>
            </Flex>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <Dialog.Title>Send Feedback</Dialog.Title>
            <Dialog.Description size="2" mb="4">
              Tell the {PRODUCT_NAME} team what&apos;s working, what isn&apos;t, or what you need help with.
            </Dialog.Description>

            {error ? <GenericErrorCallout title="Failed to send feedback" error={error} /> : null}

            <FeedbackFormFields value={formData} onChange={setFormData} />

            <Flex gap="3" mt="4" justify="end">
              <Dialog.Close>
                <Button variant="soft" color="gray">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" disabled={!canSend}>
                Send
              </Button>
            </Flex>
          </form>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}
