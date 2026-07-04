import { JWT } from 'google-auth-library';
import { GoogleSpreadsheet, GoogleSpreadsheetWorksheet } from 'google-spreadsheet';

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function normalizePrivateKey(key: string): string {
  return key.replace(/\\n/g, '\n');
}

function normalizeSheetName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export async function getSpreadsheet(): Promise<GoogleSpreadsheet> {
  const auth = new JWT({
    email: requireEnv('GOOGLE_SERVICE_ACCOUNT_EMAIL'),
    key: normalizePrivateKey(requireEnv('GOOGLE_PRIVATE_KEY')),
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  const doc = new GoogleSpreadsheet(requireEnv('SHEET_ID'), auth);
  await doc.loadInfo();
  return doc;
}

export function resolveSheet(
  doc: GoogleSpreadsheet,
  expectedTitles: string[]
): GoogleSpreadsheetWorksheet {
  const normalizedExpectedTitles = expectedTitles.map((title) => normalizeSheetName(title));
  const sheet = doc.sheetsByIndex.find((candidate) => {
    const normalizedCandidate = normalizeSheetName(candidate.title);

    return normalizedExpectedTitles.includes(normalizedCandidate);
  });

  if (!sheet) {
    throw new Error(
      `Unable to find a sheet matching any of these titles: ${expectedTitles.join(', ')}`
    );
  }

  return sheet;
}