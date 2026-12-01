'use client';
import { Badge, Flex, Table, Text } from '@radix-ui/themes';
import { useListAllFeedback, useListOrganizationFeedback } from '@/api/admin';
import { usePagination } from '@/providers/use-pagination';
import { formatIsoDateTimeLocal } from '@/services/date-utils';
import { XSpinner } from '@/components/ui/x-spinner';
import { GenericErrorCallout } from '@/components/ui/generic-error';
import { EmptyStateCard } from '@/components/ui/cards/empty-state-card';
import { PaginationButtons } from '@/components/ui/pagination/pagination-buttons';
import { EditFeedbackDialog } from '@/components/features/feedback/edit-feedback-dialog';
import { DeleteFeedbackDialog } from '@/components/features/feedback/delete-feedback-dialog';
import { FeedbackResolvedToggle } from '@/components/features/feedback/feedback-resolved-toggle';
import {
  FEEDBACK_TAG_LABELS,
  FEEDBACK_VISIBILITY_CONFIG,
  feedbackAuthorLabel,
} from '@/components/features/feedback/feedback-utils';

interface FeedbackTableProps {
  organizationId: string;
  // Privileged users only: lists feedback from every organization.
  allOrganizations: boolean;
  hideResolved: boolean;
}

export function FeedbackTable({ organizationId, allOrganizations, hideResolved }: FeedbackTableProps) {
  const pagination = usePagination({ resetKey: `${organizationId}:${allOrganizations}:${hideResolved}` });

  const params = {
    page_size: pagination.pageSize,
    page_token: pagination.currentPageToken,
    resolved: hideResolved ? false : undefined,
  };
  const organizationFeedback = useListOrganizationFeedback(organizationId, params, {
    swr: { keepPreviousData: true, enabled: !allOrganizations },
  });
  const allFeedback = useListAllFeedback(params, {
    swr: { keepPreviousData: true, enabled: allOrganizations },
  });

  const { data, isLoading, error } = allOrganizations ? allFeedback : organizationFeedback;
  const items = data?.items ?? [];
  const nextPageToken = data?.next_page_token ?? '';

  if (error) {
    return <GenericErrorCallout title="Failed to fetch feedback" error={error as Error} />;
  }

  if (isLoading && data === undefined) {
    return <XSpinner message="Loading feedback…" />;
  }

  if (items.length === 0 && !pagination.hasPreviousPage) {
    return (
      <EmptyStateCard
        title={hideResolved ? 'No open feedback' : 'No feedback yet'}
        description="Feedback and questions sent from this page will appear here."
      />
    );
  }

  return (
    <Flex direction="column" gap="2">
      <Table.Root variant="surface">
        <Table.Header>
          <Table.Row>
            {allOrganizations ? <Table.ColumnHeaderCell>Organization</Table.ColumnHeaderCell> : null}
            <Table.ColumnHeaderCell>Feedback</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Tags</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell justify="center">Visibility</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Submitted By</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Date</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell justify="center">Resolved</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {items.map((feedback) => (
            <Table.Row key={feedback.id}>
              {allOrganizations ? <Table.Cell>{feedback.organization_name}</Table.Cell> : null}
              <Table.Cell minWidth="280px">
                <Text size="2" style={{ whiteSpace: 'pre-wrap' }}>
                  {feedback.text}
                </Text>
              </Table.Cell>
              <Table.Cell>
                <Flex gap="1" wrap="wrap">
                  {feedback.tags.map((tag) => (
                    <Badge key={tag} color="gray" variant="outline">
                      {FEEDBACK_TAG_LABELS[tag]}
                    </Badge>
                  ))}
                </Flex>
              </Table.Cell>
              <Table.Cell justify="center">
                <Badge color={FEEDBACK_VISIBILITY_CONFIG[feedback.visibility].color} variant="soft">
                  {FEEDBACK_VISIBILITY_CONFIG[feedback.visibility].label}
                </Badge>
              </Table.Cell>
              <Table.Cell>{feedbackAuthorLabel(feedback)}</Table.Cell>
              <Table.Cell>{formatIsoDateTimeLocal(feedback.created_at)}</Table.Cell>
              <Table.Cell justify="center">
                <FeedbackResolvedToggle feedback={feedback} />
              </Table.Cell>
              <Table.Cell>
                <Flex gap="2">
                  {feedback.can_edit ? <EditFeedbackDialog feedback={feedback} /> : null}
                  {feedback.can_delete ? <DeleteFeedbackDialog feedback={feedback} /> : null}
                </Flex>
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>

      <Flex justify="end" gap="2">
        <PaginationButtons pagination={pagination} isLoading={isLoading} nextPageToken={nextPageToken} />
      </Flex>
    </Flex>
  );
}
