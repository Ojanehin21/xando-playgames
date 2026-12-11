export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  sheets: SheetTabInfo[];
}

export interface MatchRecord {
  id: string;
  timestamp: string;
  playerX: string;
  playerO: string;
  winnerName: string;
  outcome: string;
  movesCount: number;
  boardSnapshot: string;
  savedToSheet: boolean;
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }
  return trimmed;
}

async function parseGoogleError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data?.error?.message) {
      return data.error.message;
    }
  } catch {
    // ignore json parse failure
  }
  return `Google Sheets API error (${res.status})`;
}

export async function createMatchSpreadsheet(
  accessToken: string,
  title = 'X & O Match Results'
): Promise<SpreadsheetMetadata> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            title: 'Matches',
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    throw new Error(await parseGoogleError(createRes));
  }

  const created = await createRes.json();
  const spreadsheetId: string = created.spreadsheetId;
  const firstSheetTitle: string = created.sheets?.[0]?.properties?.title ?? 'Matches';

  // Populate header row in the newly created sheet
  const headers = [
    ['Timestamp', 'Player X', 'Player O', 'Winner', 'Outcome', 'Moves', 'Board Snapshot'],
  ];

  const headerRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      `${firstSheetTitle}!A1:G1`
    )}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: headers }),
    }
  );

  if (!headerRes.ok) {
    throw new Error(await parseGoogleError(headerRes));
  }

  return {
    spreadsheetId,
    title: created.properties?.title ?? title,
    sheets: (created.sheets ?? []).map((s: { properties: { sheetId: number; title: string } }) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
    })),
  };
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,properties.title,sheets.properties`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    throw new Error(await parseGoogleError(res));
  }

  const data = await res.json();
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title ?? 'Untitled Spreadsheet',
    sheets: (data.sheets ?? []).map((s: { properties: { sheetId: number; title: string } }) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
    })),
  };
}

export async function readSheetRows(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<string[][]> {
  const range = `${sheetTitle}!A1:G50`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    throw new Error(await parseGoogleError(res));
  }

  const data = await res.json();
  return Array.isArray(data.values) ? data.values : [];
}

export async function appendMatchRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  record: MatchRecord
): Promise<void> {
  const range = `${sheetTitle}!A:G`;
  const values = [
    [
      record.timestamp,
      record.playerX,
      record.playerO,
      record.winnerName,
      record.outcome,
      String(record.movesCount),
      record.boardSnapshot,
    ],
  ];

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
    }
  );

  if (!res.ok) {
    throw new Error(await parseGoogleError(res));
  }
}
