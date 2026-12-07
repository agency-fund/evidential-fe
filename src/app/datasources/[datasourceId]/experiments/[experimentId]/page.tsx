'use client';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { mutate } from 'swr';
import { Badge, Flex, Heading, Separator, Text } from '@radix-ui/themes';
import { CalendarIcon, FileTextIcon, InfoCircledIcon, LayersIcon, PersonIcon } from '@radix-ui/react-icons';
import {
  getGetExperimentForUiKey,
  useGetExperimentForUi,
  useInspectTableInDatasource,
  useUpdateExperiment,
} from '@/api/admin';
import { ExperimentTypeBadge } from '@/components/features/experiments/experiment-type-badge';
import { ExperimentStatusBadge } from '@/components/features/experiments/experiment-status-badge';
import { ArmsAndAllocationsTable } from '@/components/features/experiments/arms-and-allocations-table';
import { IntegrationGuideDialog } from '@/components/features/experiments/integration-guide-dialog';
import { DownloadAssignmentsCsvButton } from '@/components/features/experiments/download-assignments-csv-button';
import { UpdateBanditArmsButton } from '@/components/features/experiments/update-bandit-arms-button';
import { ExperimentDetailsDropdownMenu } from '@/components/features/experiments/experiment-details-dropdown-menu';
import { DecisionAndImpactSection } from '@/components/features/experiments/decision-and-impact-section';
import { AnalysisSection } from '@/components/features/experiments/analysis-section';
import { ExperimentCompletionCallout } from '@/components/features/experiments/experiment-completion-callout';
import { XSpinner } from '@/components/ui/x-spinner';
import { GenericErrorCallout } from '@/components/ui/generic-error';
import { SectionCard } from '@/components/ui/cards/section-card';
import { EditableTextField } from '@/components/ui/inputs/editable-text-field';
import { EditableDateField } from '@/components/ui/inputs/editable-date-field';
import { EditableTextArea } from '@/components/ui/inputs/editable-text-area';
import { ReadMoreText } from '@/components/ui/read-more-text';
import { useCurrentOrganization } from '@/providers/organization-provider';
import {
  getExperimentStatus,
  isBanditSpec,
  isClusteredPreassignedSpec,
  isFrequentistSpec,
} from '@/services/experiment-utils';
import { TableNameBadge } from '@/components/features/participants/table-name-badge';
import { TargetingDialog } from '@/components/features/experiments/targeting-dialog';

export default function ExperimentViewPage() {
  const params = useParams();
  const orgCtx = useCurrentOrganization();
  const organizationId = orgCtx?.current.id || '';
  const datasourceId = (params.datasourceId as string) || '';
  const experimentId = (params.experimentId as string) || '';

  const {
    data: experiment,
    isLoading: isLoadingExperiment,
    error: experimentError,
  } = useGetExperimentForUi(datasourceId, experimentId, {
    swr: {
      enabled: !!datasourceId,
    },
  });

  // Only committed Google Sheets experiments have this link. Their table is a tab ID, so inspect
  // the tab to show its readable name.
  const googleSheetsExperimentUrl = experiment?.config.spreadsheet_full_url ?? null;
  const sheetsTabId =
    experiment && isFrequentistSpec(experiment.config.design_spec) ? experiment.config.design_spec.table_name : '';
  const { data: sheetsTab } = useInspectTableInDatasource(datasourceId, sheetsTabId, undefined, {
    swr: { enabled: googleSheetsExperimentUrl !== null && !!sheetsTabId },
  });

  const { trigger: updateExperiment } = useUpdateExperiment(datasourceId, experimentId, {
    swr: {
      onSuccess: async () => {
        await mutate(getGetExperimentForUiKey(datasourceId, experimentId));
      },
    },
  });

  if (experimentError) {
    return <GenericErrorCallout title="Error loading experiment" error={experimentError} />;
  }

  if (isLoadingExperiment) {
    return <XSpinner message="Loading experiment details..." />;
  }

  if (!experiment) {
    return <Text>No experiment data found</Text>;
  }
  const { design_spec, assign_summary, decision, impact } = experiment.config;
  const { experiment_name, description, start_date, end_date, arms, design_url } = design_spec;
  const contexts = isBanditSpec(design_spec) ? (design_spec.contexts ?? []) : [];
  const showTotalClusterCount = isClusteredPreassignedSpec(design_spec);
  const totalClusterCount =
    assign_summary?.arm_sizes?.reduce((sum, armSize) => sum + (armSize.cluster_count ?? 0), 0) ?? 0;

  return (
    <Flex direction="column" gap="6">
      <Flex direction="column" gap="3">
        <Flex direction="row" justify="between" gap="2" align="center">
          <EditableTextField value={experiment_name} onSubmit={(value) => updateExperiment({ name: value })} size="2">
            <Heading size="8">{experiment_name}</Heading>
          </EditableTextField>
          <Flex gap="2" align="center">
            <IntegrationGuideDialog
              experimentId={experimentId}
              datasourceId={datasourceId}
              organizationId={organizationId}
              arms={arms}
              contexts={contexts}
            />
            <ExperimentDetailsDropdownMenu datasourceId={datasourceId} experimentId={experimentId} />
          </Flex>
        </Flex>

        <ExperimentCompletionCallout endDate={end_date} hasImpact={!!impact} hasDecision={!!decision} />

        <Flex gap="4" align="center">
          <Flex align="center" gap="2">
            <CalendarIcon />
            <EditableDateField
              value={start_date}
              onSubmit={(value) => updateExperiment({ start_date: value })}
              size="1"
            />
            <Text>→</Text>
            <EditableDateField value={end_date} onSubmit={(value) => updateExperiment({ end_date: value })} size="1" />
          </Flex>
          <Separator orientation="vertical" />
          <ExperimentStatusBadge status={getExperimentStatus(start_date, end_date)} />
        </Flex>
        <Flex gap="4" align="center">
          <ExperimentTypeBadge type={design_spec.experiment_type} />
          <Separator orientation="vertical" />
          {isFrequentistSpec(design_spec) && (
            <>
              <TableNameBadge tableName={sheetsTab?.display_name ?? design_spec.table_name} />
              <Separator orientation="vertical" />
            </>
          )}
          <>
            <TargetingDialog designSpec={design_spec} webhookIds={experiment.config.webhooks ?? []} />
            <Separator orientation="vertical" />
          </>
          <Flex align="center" gap="2">
            <FileTextIcon />
            <EditableTextField
              value={design_url ?? ''}
              onSubmit={(value) => updateExperiment({ design_url: value })}
              size="1"
            >
              {design_url ? (
                <Link href={design_url} target="_blank" rel="noopener noreferrer">
                  <Text color="blue" style={{ textDecoration: 'underline' }}>
                    {design_url.slice(0, 30)}
                    {design_url.length > 30 ? '...' : ''}
                  </Text>
                </Link>
              ) : (
                <Text color="gray">No design doc</Text>
              )}
            </EditableTextField>
          </Flex>
        </Flex>
      </Flex>
      <Flex direction="column" gap="4">
        {/* Hypothesis Section */}
        <SectionCard title="Hypothesis">
          <EditableTextArea value={description} onSubmit={(value) => updateExperiment({ description: value })} size="2">
            <ReadMoreText text={description} maxWords={30} />
          </EditableTextArea>
        </SectionCard>

        {/* Arms & Allocations Section */}
        {assign_summary && (
          <SectionCard
            headerLeft={
              <Flex gap="3" align="center">
                <Heading size="3">Arms & Allocations</Heading>
                <DownloadAssignmentsCsvButton
                  datasourceId={experiment.config.datasource_id}
                  experimentId={experimentId}
                />
                {isBanditSpec(design_spec) ? (
                  <UpdateBanditArmsButton datasourceId={experiment.config.datasource_id} experimentId={experimentId} />
                ) : null}
              </Flex>
            }
            headerRight={
              <Flex gap="2" align="center">
                {showTotalClusterCount && (
                  <Badge color="green" variant="soft">
                    <LayersIcon />
                    <Text size="2">{totalClusterCount.toLocaleString()} clusters</Text>
                  </Badge>
                )}
                {isBanditSpec(design_spec) && design_spec.enable_autofail && (
                  <Badge variant="soft">
                    <InfoCircledIcon />
                    <Text size="2">
                      Autofail: {design_spec.autofail_window}h window, outcome {design_spec.autofail_outcome_value}
                    </Text>
                  </Badge>
                )}
                <Badge>
                  <PersonIcon />
                  <Text size="2">{assign_summary.sample_size.toLocaleString()} participants</Text>
                </Badge>
              </Flex>
            }
          >
            <ArmsAndAllocationsTable
              datasourceId={datasourceId}
              experimentId={experimentId}
              arms={arms}
              sampleSize={assign_summary.sample_size}
              armSizes={assign_summary.arm_sizes}
            />
          </SectionCard>
        )}

        <AnalysisSection
          organizationId={organizationId}
          datasourceId={datasourceId}
          experimentId={experimentId}
          experiment={experiment}
        />

        <div id="decision-and-impact" />
        <DecisionAndImpactSection
          impact={impact}
          decision={decision}
          onUpdate={(updates) => updateExperiment(updates)}
        />
      </Flex>
    </Flex>
  );
}
