'use client';
import { getListOrganizationDatasourcesKey, useCreateDatasource } from '@/api/admin';
import { useCurrentOrganization } from '@/providers/organization-provider';
import { Button, Flex } from '@radix-ui/themes';
import { mutate } from 'swr';
import { ApiError } from '@/services/orval-fetch';
import { GenericErrorCallout } from '@/components/ui/generic-error';
import {
  AddDatasourceFormFields,
  buildDsn,
  datasourceFormReducer,
  defaultDatasourceFormData,
} from '@/components/features/datasources/add-datasource-form-fields';
import { useReducer } from 'react';
import { useAuth } from '@/providers/auth-provider';

interface CreateDatasourceFormProps {
  onDatasourceCreated: (datasourceId: string) => void;
  allowGoogleSheets?: boolean;
}

export const CreateDatasourceForm = ({ onDatasourceCreated, allowGoogleSheets = true }: CreateDatasourceFormProps) => {
  const orgContext = useCurrentOrganization();
  const organizationId = orgContext!.current.id;
  const [formData, dispatch] = useReducer(datasourceFormReducer, defaultDatasourceFormData());
  const auth = useAuth();
  const isPrivileged = auth.isAuthenticated && auth.isPrivileged;

  const { trigger, error, isMutating } = useCreateDatasource(
    { connectivity_check: true },
    {
      swr: {
        onSuccess: async (response) => {
          onDatasourceCreated(response.id);
          await mutate(getListOrganizationDatasourcesKey(organizationId));
        },
      },
    },
  );

  const isDNSError =
    (formData.dwhType === 'postgres' || formData.dwhType === 'redshift') &&
    error instanceof ApiError &&
    error.response.status === 400;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (formData.dwhType === 'google_sheets' && (!allowGoogleSheets || !isPrivileged)) return;

    await trigger(
      {
        organization_id: organizationId,
        name: formData.name,
        dsn: buildDsn(formData),
        enable_field_summaries: formData.enable_field_summaries,
      },
      {
        throwOnError: false,
      },
    );
  };

  return (
    <form onSubmit={handleSubmit}>
      <Flex direction="column" gap="2">
        <AddDatasourceFormFields
          data={formData}
          dispatch={dispatch}
          isDNSError={isDNSError}
          allowGoogleSheets={allowGoogleSheets}
        />
      </Flex>
      {error && !isDNSError && <GenericErrorCallout title="Failed to add datasource" error={error} />}
      <Flex gap="3" mt="4" justify="end">
        <Button
          type="submit"
          loading={isMutating}
          disabled={formData.dwhType === 'google_sheets' && (!allowGoogleSheets || !isPrivileged)}
        >
          Add Datasource
        </Button>
      </Flex>
    </form>
  );
};
