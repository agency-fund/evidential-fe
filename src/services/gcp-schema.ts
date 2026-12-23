import { z } from 'zod';

// Google has issued service account keys naming either of these token endpoints.
const GCP_TOKEN_URIS = ['https://oauth2.googleapis.com/token', 'https://accounts.google.com/o/oauth2/token'] as const;
const GCP_UNIVERSE_DOMAIN = 'googleapis.com';

export const gcpServiceAccountSchema = z.object({
  type: z.literal('service_account'),
  project_id: z.string().min(1),
  private_key_id: z.string(),
  private_key: z.string().startsWith('-----BEGIN PRIVATE KEY-----').trim().endsWith('-----END PRIVATE KEY-----'),
  client_email: z.string().email(),
  client_id: z.string(),
  auth_uri: z.string().url(),
  token_uri: z.enum(GCP_TOKEN_URIS, {
    errorMap: () => ({ message: `must be ${GCP_TOKEN_URIS[0]}` }),
  }),
  auth_provider_x509_cert_url: z.string().url(),
  client_x509_cert_url: z.string().url(),
  universe_domain: z
    .literal(GCP_UNIVERSE_DOMAIN, {
      errorMap: () => ({ message: `must be ${GCP_UNIVERSE_DOMAIN}` }),
    })
    .optional(),
});

export type GcpServiceAccount = z.infer<typeof gcpServiceAccountSchema>;
