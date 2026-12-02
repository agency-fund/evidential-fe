'use client';
import { useState } from 'react';
import { Flex, Heading, Select, Switch, Text } from '@radix-ui/themes';
import { useListOrganizations } from '@/api/admin';
import { FeedbackTag, ListOrganizationsScope } from '@/api/methods.schemas';
import RequirePrivileged from '@/components/require-privileged';
import { FeedbackTable } from '@/components/features/feedback/feedback-table';
import { FEEDBACK_TAG_LABELS } from '@/components/features/feedback/feedback-utils';

const ALL = 'all';
const NO_TAGS = 'none';

const TAG_OPTIONS = Object.entries(FEEDBACK_TAG_LABELS) as [FeedbackTag, string][];

function FeedbackManager() {
  const [hideResolved, setHideResolved] = useState(false);
  const [organizationFilter, setOrganizationFilter] = useState(ALL);
  const [tagFilter, setTagFilter] = useState(ALL);

  const { data: orgsResponse } = useListOrganizations({ scope: ListOrganizationsScope.all, page_size: 100 });

  const organizations = orgsResponse?.items ?? [];
  const organizationId = organizationFilter === ALL ? undefined : organizationFilter;
  const untagged = tagFilter === NO_TAGS;
  const tag = tagFilter === ALL || untagged ? undefined : (tagFilter as FeedbackTag);

  return (
    <Flex direction="column" gap="4">
      <Heading size="8">Manage Feedback</Heading>

      <Flex align="center" gap="5" wrap="wrap">
        <Text as="label" size="2">
          <Flex gap="2" align="center">
            <Switch checked={hideResolved} onCheckedChange={setHideResolved} />
            Hide resolved
          </Flex>
        </Text>

        <Select.Root value={organizationFilter} onValueChange={setOrganizationFilter}>
          <Select.Trigger />
          <Select.Content position="popper">
            <Select.Item value={ALL}>All organizations</Select.Item>
            {organizations.map((org) => (
              <Select.Item key={org.id} value={org.id}>
                {org.name}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>

        <Select.Root value={tagFilter} onValueChange={setTagFilter}>
          <Select.Trigger />
          <Select.Content position="popper">
            <Select.Item value={ALL}>All tags</Select.Item>
            <Select.Item value={NO_TAGS}>No tags</Select.Item>
            <Select.Separator />
            {TAG_OPTIONS.map(([value, label]) => (
              <Select.Item key={value} value={value}>
                {label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </Flex>

      <FeedbackTable organizationId={organizationId} tag={tag} untagged={untagged} hideResolved={hideResolved} />
    </Flex>
  );
}

export default function FeedbackPage() {
  return (
    <RequirePrivileged>
      <FeedbackManager />
    </RequirePrivileged>
  );
}
