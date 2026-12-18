import { describe, expect, it } from 'vitest';
import { gcpServiceAccountSchema } from '@/services/gcp-schema';

describe('gcpServiceAccountSchema', () => {
  const key = {
    type: 'service_account',
    project_id: 'project-one',
    private_key_id: 'abc',
    private_key: '-----BEGIN PRIVATE ' + 'KEY-----\nabc\n-----END PRIVATE KEY-----\n',
    client_email: 'sa@project-one.iam.gserviceaccount.com',
    client_id: '1',
    auth_uri: 'https://accounts.google.com/o/oauth2/auth',
    token_uri: 'https://oauth2.googleapis.com/token',
    auth_provider_x509_cert_url: 'https://www.googleapis.com/oauth2/v1/certs',
    client_x509_cert_url: 'https://www.googleapis.com/robot/v1/metadata/x509/sa',
    universe_domain: 'googleapis.com',
  };

  it('accepts a key that names the Google endpoints', () => {
    expect(gcpServiceAccountSchema.safeParse(key).success).toBe(true);
  });

  it('accepts a key that names the older Google token endpoint', () => {
    const older = { ...key, token_uri: 'https://accounts.google.com/o/oauth2/token' };
    expect(gcpServiceAccountSchema.safeParse(older).success).toBe(true);
  });

  it('accepts a key issued before universe_domain existed', () => {
    const older: Partial<typeof key> = { ...key };
    delete older.universe_domain;
    expect(gcpServiceAccountSchema.safeParse(older).success).toBe(true);
  });

  it.each([
    ['token_uri', { token_uri: 'http://10.0.0.5/internal/admin' }],
    ['token_uri', { token_uri: 'https://oauth2.googleapis.com.attacker.example/token' }],
    ['universe_domain', { universe_domain: 'attacker.example' }],
  ])('rejects a key whose %s is not the Google one', (field, change) => {
    const result = gcpServiceAccountSchema.safeParse({ ...key, ...change });
    expect(result.success).toBe(false);
    expect(result.error?.errors.map((e) => e.path.join('.'))).toEqual([field]);
  });
});
