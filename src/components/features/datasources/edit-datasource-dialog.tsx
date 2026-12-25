'use client';
import { Button, Dialog, Flex, IconButton, Select, Text, TextField } from '@radix-ui/themes';
import { EnableFieldSummariesField } from '@/components/features/datasources/enable-field-summaries-field';
import { ServiceAccountJsonField } from '@/components/features/datasources/service-account-json-field';
import { GenericErrorCallout } from '@/components/ui/generic-error';
import { EyeClosedIcon, EyeOpenIcon, GearIcon, InfoCircledIcon, Pencil2Icon } from '@radix-ui/react-icons';
import {
  getGetDatasourceKey,
  getGetOrganizationKey,
  getInspectDatasourceKey,
  useGetDatasource,
  useUpdateDatasource,
} from '@/api/admin';
import { useState } from 'react';
import { mutate } from 'swr';
import {
  GcpServiceAccount,
  GetDatasourceResponse,
  Hidden,
  RevealedStr,
  UpdateDatasourceRequest,
} from '@/api/methods.schemas';
import { PostgresSslModes } from '@/services/typehelper';
import { XNGIN_API_DOCS_LINK } from '@/services/constants';
import { ApiError } from '@/services/orval-fetch';
import { parsePort, passwordMustBeReentered } from '@/services/datasource-credentials';

interface FormFields {
  name: string;
  host: string;
  port: string;
  dbname: string;
  user: string;
  password: RevealedStr | Hidden;
  sslmode: PostgresSslModes;
  search_path: string;
  project_id: string;
  dataset: string;
  credentials_json: GcpServiceAccount | Hidden;
  spreadsheet_url: string;
  enable_field_summaries: boolean;
}

const defaultFormData = (): FormFields => ({
  name: '',
  host: '',
  port: '',
  dbname: '',
  user: '',
  password: { type: 'hidden' },
  search_path: '',
  sslmode: 'require',
  project_id: '',
  dataset: '',
  credentials_json: { type: 'hidden' },
  spreadsheet_url: '',
  enable_field_summaries: false,
});

const formDataForDatasource = (data: GetDatasourceResponse): FormFields => {
  const dsn = data.dsn;
  let formData: FormFields = {
    ...defaultFormData(),
    name: data.name,
    enable_field_summaries: data.enable_field_summaries,
  };

  if (dsn.type === 'api_only') {
    return formData;
  }
  if (dsn.type === 'google_sheets') {
    return { ...formData, spreadsheet_url: dsn.spreadsheet_url };
  }
  if (dsn.type === 'bigquery') {
    return {
      ...formData,
      project_id: dsn.project_id,
      dataset: dsn.dataset_id,
      credentials_json: dsn.credentials,
    };
  }
  if (dsn.type === 'postgres' || dsn.type === 'redshift') {
    formData = {
      ...formData,
      host: dsn.host,
      port: dsn.port ? dsn.port.toString() : '5432',
      dbname: dsn.dbname,
      user: dsn.user,
      password: dsn.password,
      search_path: dsn.search_path || '',
    };
    if (dsn.type === 'postgres') {
      const fallbackType = 'require';
      const obsoleteModes = ['prefer', 'allow'];
      const sslmode = dsn.sslmode
        ? obsoleteModes.includes(dsn.sslmode)
          ? fallbackType
          : (dsn.sslmode as PostgresSslModes)
        : fallbackType;
      formData = {
        ...formData,
        sslmode,
      };
    }
  }
  return formData;
};

export const EditDatasourceDialog = ({
  organizationId,
  datasourceId,
  variant = 'icon',
}: {
  organizationId?: string;
  datasourceId: string;
  variant?: 'icon' | 'button';
}) => {
  const [open, setOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState(defaultFormData);

  const { data, isLoading } = useGetDatasource(datasourceId);
  const {
    trigger: updateDatasource,
    reset,
    error,
  } = useUpdateDatasource(datasourceId, {
    swr: {
      onSuccess: async () => {
        handleClose();
        await Promise.all([
          mutate(getGetDatasourceKey(datasourceId)),
          ...(data?.dsn.type === 'google_sheets'
            ? [
                mutate(
                  (key) =>
                    Array.isArray(key) &&
                    typeof key[0] === 'string' &&
                    key[0].startsWith(`${getInspectDatasourceKey(datasourceId)[0]}/`),
                  undefined,
                ),
              ]
            : []),
          mutate(getInspectDatasourceKey(datasourceId)),
          ...(organizationId ? [mutate(getGetOrganizationKey(organizationId))] : []),
        ]);
      },
    },
  });

  if (isLoading || !data) {
    return null;
  }

  const dsn = data.dsn;
  const isBigQuery = dsn.type === 'bigquery';
  const isGoogleSheets = dsn.type === 'google_sheets';
  const isNoDWH = dsn.type === 'api_only';
  const isRedshift = dsn.type === 'redshift';
  const isDNSError =
    (dsn.type === 'postgres' || dsn.type === 'redshift') && error instanceof ApiError && error.response.status === 400;

  const mustReenterPassword =
    (dsn.type === 'postgres' || dsn.type === 'redshift') &&
    formData.password.type === 'hidden' &&
    passwordMustBeReentered(dsn, formData);

  const handleClose = () => {
    setShowPassword(false);
    reset();
    setOpen(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setFormData(formDataForDatasource(data));
      setOpen(true);
    } else {
      handleClose();
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const updateData: UpdateDatasourceRequest = {
      name: formData.name,
    };

    if (isNoDWH) {
      updateData.dsn = {
        type: 'api_only',
      };
    } else if (isGoogleSheets) {
      updateData.dsn = { type: 'google_sheets', spreadsheet_url: formData.spreadsheet_url.trim() };
    } else if (isBigQuery) {
      updateData.dsn = {
        type: 'bigquery',
        project_id: formData.project_id,
        dataset_id: formData.dataset,
        credentials: formData.credentials_json,
      };
    } else if (isRedshift) {
      updateData.dsn = {
        type: 'redshift',
        host: formData.host,
        port: parsePort(formData.port),
        dbname: formData.dbname,
        user: formData.user,
        password: formData.password,
        search_path: formData.search_path || null,
      };
    } else {
      updateData.dsn = {
        type: 'postgres',
        host: formData.host,
        port: parsePort(formData.port),
        dbname: formData.dbname,
        user: formData.user,
        password: formData.password,
        sslmode: formData.sslmode,
        search_path: formData.search_path || null,
      };
    }
    if (!isNoDWH) {
      updateData.enable_field_summaries = formData.enable_field_summaries;
    }

    await updateDatasource(updateData, {
      throwOnError: false,
    });
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger>
        {variant === 'icon' ? (
          <IconButton color="gray" variant="soft">
            <Pencil2Icon />
          </IconButton>
        ) : (
          <Button>
            <GearIcon />
            Configure
          </Button>
        )}
      </Dialog.Trigger>

      <Dialog.Content>
        <form onSubmit={handleSubmit}>
          <Dialog.Title>Edit Datasource</Dialog.Title>
          <Dialog.Description size="2" mb="4">
            Update the datasource settings.
          </Dialog.Description>

          {error && !isDNSError && <GenericErrorCallout title="Failed to update datasource" error={error} />}

          <Flex direction="column" gap="3">
            <label>
              <Text as="div" size="2" mb="1" weight="bold">
                Name
              </Text>
              <TextField.Root
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
            </label>

            {isNoDWH && (
              <label>
                <Text as="div" size="2" mb="1" weight="bold">
                  This datasource is not connected to a data warehouse.
                </Text>
                <Text as="div" size="2" mb="1">
                  Experiments associated with this source must request draws (arm assignments) and supply metric
                  outcomes through the{' '}
                  <a href={XNGIN_API_DOCS_LINK} target="_blank" rel="noopener noreferrer">
                    Experiment Integration APIs
                  </a>
                  .
                </Text>
              </label>
            )}

            {isGoogleSheets && (
              <label>
                <Text as="div" size="2" mb="1" weight="bold">
                  Spreadsheet tab URL
                </Text>
                <TextField.Root
                  type="url"
                  required
                  value={formData.spreadsheet_url}
                  onChange={(e) => setFormData((prev) => ({ ...prev, spreadsheet_url: e.target.value }))}
                />
                <Text as="p" size="2" color="gray">
                  Share the spreadsheet with the server&apos;s service account as Editor (ask your administrator for its
                  email). Evidential never changes this tab; saving an experiment adds a separate outcomes tab. You
                  can&apos;t switch to a different spreadsheet once this datasource has experiments.
                </Text>
              </label>
            )}

            {!isNoDWH && !isBigQuery && !isGoogleSheets && (
              <>
                <label>
                  <Text as="div" size="2" mb="1" weight="bold">
                    Host
                  </Text>
                  <Flex direction="column" gap="2">
                    <TextField.Root
                      value={formData.host}
                      onChange={(e) => {
                        setFormData((prev) => ({ ...prev, host: e.target.value }));
                      }}
                      color={isDNSError ? 'red' : undefined}
                      variant={isDNSError ? 'soft' : 'surface'}
                      required
                    />
                    {isDNSError && (
                      <Flex align="center" gap="2">
                        <InfoCircledIcon color="red" />
                        <Text size="1" color="red">
                          This hostname does not resolve. Please try again.
                        </Text>
                      </Flex>
                    )}
                  </Flex>
                </label>
                <label>
                  <Text as="div" size="2" mb="1" weight="bold">
                    Port
                  </Text>
                  <TextField.Root
                    type="number"
                    value={formData.port}
                    onChange={(e) => setFormData((prev) => ({ ...prev, port: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  <Text as="div" size="2" mb="1" weight="bold">
                    Database
                  </Text>
                  <TextField.Root
                    value={formData.dbname}
                    onChange={(e) => setFormData((prev) => ({ ...prev, dbname: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  <Text as="div" size="2" mb="1" weight="bold">
                    User
                  </Text>
                  <TextField.Root
                    value={formData.user}
                    onChange={(e) => setFormData((prev) => ({ ...prev, user: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  <Text as="div" size="2" mb="1" weight="bold">
                    Password
                  </Text>
                  <Flex gap="2">
                    <TextField.Root
                      type={showPassword ? 'text' : 'password'}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, password: { type: 'revealed', value: e.target.value } }))
                      }
                      placeholder={
                        mustReenterPassword
                          ? 'Enter the password again'
                          : formData.password.type === 'hidden'
                            ? '(hidden)'
                            : undefined
                      }
                      required={formData.password.type !== 'hidden' || mustReenterPassword}
                      value={formData.password.type === 'revealed' ? formData.password.value : ''}
                    />
                    <Button
                      type="button"
                      variant="soft"
                      onClick={() => setShowPassword(!showPassword)}
                      disabled={formData.password.type === 'hidden'}
                    >
                      {showPassword ? <EyeOpenIcon /> : <EyeClosedIcon />}
                    </Button>
                  </Flex>
                  {mustReenterPassword && (
                    <Text as="p" size="1" color="gray" mt="1">
                      Tip: You&apos;ve modified a setting that requires the password to be provided again.
                    </Text>
                  )}
                </label>
                {!isRedshift && (
                  <label>
                    <Text as="div" size="2" mb="1" weight="bold">
                      SSL Mode
                    </Text>
                    <Select.Root
                      value={formData.sslmode}
                      onValueChange={(value) =>
                        setFormData((prev) => ({ ...prev, sslmode: value as PostgresSslModes }))
                      }
                    >
                      <Select.Trigger />
                      <Select.Content>
                        <Select.Item value="disable">disable</Select.Item>
                        <Select.Item value="require">require</Select.Item>
                        <Select.Item value="verify-ca">verify-ca</Select.Item>
                        <Select.Item value="verify-full">verify-full</Select.Item>
                      </Select.Content>
                    </Select.Root>
                  </label>
                )}
                <label>
                  <Text as="div" size="2" mb="1" weight="bold">
                    Search Path{' '}
                    <a
                      href="https://www.postgresql.org/docs/current/ddl-schemas.html#DDL-SCHEMAS-PATH"
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Learn more about the schema search path"
                    >
                      <InfoCircledIcon style={{ verticalAlign: 'middle' }} />
                    </a>
                  </Text>
                  <TextField.Root
                    value={formData.search_path}
                    onChange={(e) => setFormData((prev) => ({ ...prev, search_path: e.target.value }))}
                  />
                </label>
              </>
            )}

            {isBigQuery && (
              <>
                <label>
                  <Text as="div" size="2" mb="1" weight="bold">
                    Project ID
                  </Text>
                  <TextField.Root
                    value={formData.project_id}
                    onChange={(e) => setFormData((prev) => ({ ...prev, project_id: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  <Text as="div" size="2" mb="1" weight="bold">
                    Dataset
                  </Text>
                  <TextField.Root
                    value={formData.dataset}
                    onChange={(e) => setFormData((prev) => ({ ...prev, dataset: e.target.value }))}
                    required
                  />
                </label>
                <ServiceAccountJsonField
                  onChange={(value) =>
                    setFormData((prev) => ({
                      ...prev,
                      credentials_json: { type: 'serviceaccountinfo', content: value },
                    }))
                  }
                  onProjectIdFound={(projectId) => setFormData((prev) => ({ ...prev, project_id: projectId }))}
                  placeholder={formData.credentials_json.type === 'hidden' ? '(hidden)' : undefined}
                  required={formData.credentials_json.type !== 'hidden'}
                  value={formData.credentials_json.type === 'hidden' ? '' : formData.credentials_json.content}
                />
              </>
            )}

            {!isNoDWH && (
              <EnableFieldSummariesField
                checked={formData.enable_field_summaries}
                onChange={(value) => setFormData((prev) => ({ ...prev, enable_field_summaries: value }))}
              />
            )}
          </Flex>

          <Flex gap="3" mt="4" justify="end">
            <Dialog.Close>
              <Button variant="soft" color="gray">
                Cancel
              </Button>
            </Dialog.Close>
            <Button type="submit">Save Changes</Button>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
};
