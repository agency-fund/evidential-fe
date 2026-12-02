import { FeedbackTag } from '@/api/methods.schemas';
import { invalidatePath } from '@/services/swr-cache';

export const FEEDBACK_TAG_LABELS: Record<FeedbackTag, string> = {
  experiment_design: 'Experiment design & creation',
  datasource_setup: 'Data source setup',
  experiment_analysis: 'Experiment analysis & results',
  assignments: 'Assignments',
  integrations: 'Integrations',
  organization_settings: 'Organization & member settings',
  bug: 'Bug report',
  feature_request: 'Feature request',
  help: 'I need help',
  other: 'Other',
};

export const invalidateFeedbackLists = (organizationId: string) =>
  invalidatePath([`/v1/m/organizations/${organizationId}/feedback`, '/v1/m/feedback']);
