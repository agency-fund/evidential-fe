import { PostgresDsn, RedshiftDsn } from '@/api/methods.schemas';

const SSLMODE_STRENGTH: Record<string, number> = {
  disable: 0,
  require: 1,
  'verify-ca': 2,
  'verify-full': 3,
};

export const parsePort = (port: string) => parseInt(port, 10);

export interface PasswordDestinationFields {
  host: string;
  port: string;
  dbname: string;
  user: string;
  sslmode: string;
}

/** Mirrors the server's rule for when an update that omits the password is refused. */
export const passwordMustBeReentered = (saved: PostgresDsn | RedshiftDsn, edited: PasswordDestinationFields) => {
  if (
    edited.host !== saved.host ||
    parsePort(edited.port) !== saved.port ||
    edited.dbname !== saved.dbname ||
    edited.user !== saved.user
  ) {
    return true;
  }
  if (saved.type === 'redshift') {
    return false;
  }
  const savedStrength = SSLMODE_STRENGTH[saved.sslmode];
  const editedStrength = SSLMODE_STRENGTH[edited.sslmode];
  if (savedStrength === undefined || editedStrength === undefined) {
    return edited.sslmode !== saved.sslmode;
  }
  return editedStrength < savedStrength;
};
