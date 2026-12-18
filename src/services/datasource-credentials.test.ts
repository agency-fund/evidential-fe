import { describe, expect, it } from 'vitest';
import { PostgresDsn, RedshiftDsn } from '@/api/methods.schemas';
import { PasswordDestinationFields, passwordMustBeReentered } from '@/services/datasource-credentials';

const savedPostgres: PostgresDsn = {
  type: 'postgres',
  host: 'db.example.com',
  port: 5432,
  user: 'analytics',
  password: { type: 'hidden' },
  dbname: 'dwh',
  sslmode: 'require',
  search_path: null,
};

const savedRedshift: RedshiftDsn = {
  type: 'redshift',
  host: 'wg.123456789012.us-east-1.redshift-serverless.amazonaws.com',
  port: 5439,
  user: 'analytics',
  password: { type: 'hidden' },
  dbname: 'dwh',
  search_path: null,
};

const unchangedPostgres: PasswordDestinationFields = {
  host: 'db.example.com',
  port: '5432',
  dbname: 'dwh',
  user: 'analytics',
  sslmode: 'require',
};

const unchangedRedshift: PasswordDestinationFields = {
  host: 'wg.123456789012.us-east-1.redshift-serverless.amazonaws.com',
  port: '5439',
  dbname: 'dwh',
  user: 'analytics',
  sslmode: 'require',
};

describe('passwordMustBeReentered', () => {
  it('keeps the stored password when the connection is unchanged', () => {
    expect(passwordMustBeReentered(savedPostgres, unchangedPostgres)).toBe(false);
    expect(passwordMustBeReentered(savedRedshift, unchangedRedshift)).toBe(false);
  });

  it.each([
    ['host', { host: 'attacker.example.com' }],
    ['host, differing only in case', { host: 'DB.example.com' }],
    ['host, differing only in whitespace', { host: 'db.example.com ' }],
    ['port', { port: '5433' }],
    ['port, when emptied', { port: '' }],
    ['port, as read by the form', { port: '54320e-1' }],
    ['database', { dbname: 'other' }],
    ['user', { user: 'postgres' }],
  ])('asks for the password when the %s changes', (_field, change) => {
    expect(passwordMustBeReentered(savedPostgres, { ...unchangedPostgres, ...change })).toBe(true);
    expect(passwordMustBeReentered(savedRedshift, { ...unchangedRedshift, ...change })).toBe(true);
  });

  it.each([
    ['verify-full', 'verify-ca', true],
    ['verify-full', 'require', true],
    ['verify-ca', 'require', true],
    ['require', 'disable', true],
    ['require', 'require', false],
    ['disable', 'require', false],
    ['require', 'verify-ca', false],
    ['verify-ca', 'verify-full', false],
    ['prefer', 'require', true],
    ['prefer', 'prefer', false],
  ])('when the SSL mode goes from %s to %s, asking for the password is %s', (saved, edited, expected) => {
    const dsn = { ...savedPostgres, sslmode: saved as PostgresDsn['sslmode'] };
    expect(passwordMustBeReentered(dsn, { ...unchangedPostgres, sslmode: edited })).toBe(expected);
  });
});
