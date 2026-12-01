'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Flex, Heading, Switch, Text } from '@radix-ui/themes';
import { PlusIcon } from '@radix-ui/react-icons';
import { useAuth } from '@/providers/auth-provider';
import { useCurrentOrganization } from '@/providers/organization-provider';
import { XSpinner } from '@/components/ui/x-spinner';
import { AddFeedbackDialog } from '@/components/features/feedback/add-feedback-dialog';
import { FeedbackTable } from '@/components/features/feedback/feedback-table';

export default function FeedbackPage() {
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [hideResolved, setHideResolved] = useState(false);
  const [allOrganizations, setAllOrganizations] = useState(false);
  const auth = useAuth();
  const orgContext = useCurrentOrganization();

  const router = useRouter();

  const isPrivileged = auth.isAuthenticated && auth.isPrivileged;

  useEffect(() => {
    if (!isPrivileged) router.replace('/');
  }, [isPrivileged, router]);

  if (!isPrivileged) return null;

  if (orgContext === null) {
    return <XSpinner message="Loading organization…" />;
  }

  const organizationId = orgContext.current.id;

  return (
    <>
      <Flex direction="column" gap="4">
        <Flex justify="between" align="center">
          <Heading size="8">Feedback & Help</Heading>
          <Button onClick={() => setAddDialogOpen(true)}>
            <PlusIcon /> Add Feedback or Ask for Help
          </Button>
        </Flex>

        <Flex align="center" gap="5">
          <Text as="label" size="2">
            <Flex gap="2" align="center">
              <Switch checked={hideResolved} onCheckedChange={setHideResolved} />
              Hide resolved
            </Flex>
          </Text>

          <Text as="label" size="2">
            <Flex gap="2" align="center">
              <Switch checked={allOrganizations} onCheckedChange={setAllOrganizations} />
              Show all organizations
            </Flex>
          </Text>
        </Flex>

        <FeedbackTable
          organizationId={organizationId}
          allOrganizations={allOrganizations}
          hideResolved={hideResolved}
        />
      </Flex>

      <AddFeedbackDialog organizationId={organizationId} open={addDialogOpen} onOpenChange={setAddDialogOpen} />
    </>
  );
}
