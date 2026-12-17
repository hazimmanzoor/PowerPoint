import { downloadBlob } from './utils';

export type CsvCell = string | number | null | undefined;

function csvCell(value: CsvCell) {
  const text = String(value ?? '');
  // A name such as "=SUM(A1)" would otherwise run as a formula when the file is opened.
  const formula = /^[=+@\t\r-]/.test(text) && Number.isNaN(Number(text));
  return `"${(formula ? `'${text}` : text).replace(/"/g, '""')}"`;
}

/** Saves rows as a CSV file. The mark at the start makes Excel read it as UTF-8. */
export function downloadCsv(name: string, rows: CsvCell[][]) {
  const text = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  downloadBlob(new Blob([`\uFEFF${text}`], { type: 'text/csv;charset=utf-8' }), `${name.replace(/[\\/:*?"<>|]+/g, '-')}.csv`);
}
