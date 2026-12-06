'use client';
import { Badge, Flex, Table, Text } from '@radix-ui/themes';
import { useListAllFeedback } from '@/api/admin';
import { FeedbackTag } from '@/api/methods.schemas';
import { usePagination } from '@/providers/use-pagination';
import { formatIsoDateTimeLocal } from '@/services/date-utils';
import { XSpinner } from '@/components/ui/x-spinner';
import { GenericErrorCallout } from '@/components/ui/generic-error';
import { EmptyStateCard } from '@/components/ui/cards/empty-state-card';
import { PaginationButtons } from '@/components/ui/pagination/pagination-buttons';
import { DeleteFeedbackDialog } from '@/components/features/feedback/delete-feedback-dialog';
import { FeedbackResolvedToggle } from '@/components/features/feedback/feedback-resolved-toggle';
import { FEEDBACK_TAG_LABELS } from '@/components/features/feedback/feedback-utils';

interface FeedbackTableProps {
  organizationId?: string;
  tag?: FeedbackTag;
  untagged: boolean;
  hideResolved: boolean;
}

export function FeedbackTable({ organizationId, tag, untagged, hideResolved }: FeedbackTableProps) {
  const pagination = usePagination({ resetKey: `${organizationId}:${tag}:${untagged}:${hideResolved}` });

  const { data, isLoading, error } = useListAllFeedback(
    {
      page_size: pagination.pageSize,
      page_token: pagination.currentPageToken,
      resolved: hideResolved ? false : undefined,
      organization_id: organizationId,
      tag,
      untagged: untagged || undefined,
    },
    { swr: { keepPreviousData: true } },
  );

  const items = data?.items ?? [];
  const nextPageToken = data?.next_page_token ?? '';
  const isFiltered = organizationId !== undefined || tag !== undefined || untagged;
  const openOrAllTitle = hideResolved ? 'No open feedback' : 'No feedback yet';
  const emptyTitle = isFiltered ? 'No matching feedback' : openOrAllTitle;

  if (error) {
    return <GenericErrorCallout title="Failed to fetch feedback" error={error as Error} />;
  }

  if (isLoading && data === undefined) {
    return <XSpinner message="Loading feedback…" />;
  }

  if (items.length === 0 && !pagination.hasPreviousPage) {
    return <EmptyStateCard title={emptyTitle} description="Feedback and questions from users will appear here." />;
  }

  return (
    <Flex direction="column" gap="2">
      <Table.Root variant="surface">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeaderCell>Organization</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Feedback</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Tags</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Submitted By</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Date</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell justify="center">Resolved</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {items.map((feedback) => (
            <Table.Row key={feedback.id}>
              <Table.Cell>{feedback.organization_name}</Table.Cell>
              <Table.Cell minWidth="280px">
                <Text size="2" style={{ whiteSpace: 'pre-wrap' }}>
                  {feedback.text}
                </Text>
              </Table.Cell>
              <Table.Cell>
                <Flex gap="1" wrap="wrap">
                  {[...feedback.tags]
                    .sort((a, b) => FEEDBACK_TAG_LABELS[a].localeCompare(FEEDBACK_TAG_LABELS[b]))
                    .map((tag) => (
                      <Badge key={tag} color="gray" variant="outline">
                        {FEEDBACK_TAG_LABELS[tag]}
                      </Badge>
                    ))}
                </Flex>
              </Table.Cell>
              <Table.Cell>
                {feedback.author_deleted ? <Text color="gray">Deleted user</Text> : feedback.author_email}
              </Table.Cell>
              <Table.Cell>{formatIsoDateTimeLocal(feedback.created_at)}</Table.Cell>
              <Table.Cell justify="center">
                <FeedbackResolvedToggle feedback={feedback} />
              </Table.Cell>
              <Table.Cell>
                <DeleteFeedbackDialog feedback={feedback} />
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
