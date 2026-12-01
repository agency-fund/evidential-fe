import { FeedbackSummary, FeedbackTag, FeedbackVisibility } from '@/api/methods.schemas';
import { PRODUCT_NAME } from '@/services/constants';
import { invalidatePath } from '@/services/swr-cache';

export const FEEDBACK_TAG_LABELS: Record<FeedbackTag, string> = {
  experiment_design: 'Experiment design & creation',
  datasource_setup: 'Data source setup',
  experiment_tracking: 'Experiment tracking & results',
  assignments: 'Assignments',
  integrations: 'Integrations',
  organization_settings: 'Organization & member settings',
  bug: 'Bug report',
  feature_request: 'Feature request',
  help: 'I need help',
  other: 'Other',
};

export const FEEDBACK_VISIBILITY_CONFIG: Record<
  FeedbackVisibility,
  { label: string; description: string; color: 'gray' | 'blue' | 'green' }
> = {
  private: {
    label: 'Private',
    description: `Only you and the ${PRODUCT_NAME} team can see this.`,
    color: 'gray',
  },
  public_view: {
    label: 'Public (view only)',
    description: 'Members of your organization can see this, but cannot change it.',
    color: 'blue',
  },
  public_edit: {
    label: 'Public (editable)',
    description: 'Members of your organization can see, edit, and delete this.',
    color: 'green',
  },
};

export const feedbackAuthorLabel = (feedback: FeedbackSummary): string => {
  if (feedback.is_mine) return feedback.signed ? 'You' : 'You (anonymous)';
  if (feedback.author_email) return feedback.author_email;
  return feedback.author_deleted ? 'Former member' : 'Anonymous';
};

export const invalidateFeedbackLists = (organizationId: string) =>
  invalidatePath([`/v1/m/organizations/${organizationId}/feedback`, '/v1/m/feedback']);
