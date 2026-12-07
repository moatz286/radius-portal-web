import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ImportReport } from '@/lib/admin-types';
import { plan } from '@/test/fixtures';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { ImportScreen } from './subscriber-import';

const report = (over: Partial<ImportReport> = {}): ImportReport => ({
  dryRun: true, fileError: null, ignoredColumns: ['colour'],
  summary: { rows: 3, ok: 2, failed: 1, newGroups: 1, withBalance: 1, generatedPasswords: 2 },
  rows: [{ row: 2, username: 'a', ok: true }, { row: 3, username: 'b', ok: true }, { row: 4, username: 'Bad Name', ok: false, error: { code: 'INVALID_USERNAME', message: 'x' } }],
  ...over,
});
const plans = on('GET', /\/api\/v1\/plans$/, { body: [plan()] });
const CSV = 'username,name\na,A\nb,B\nBad Name,C\n';
const choose = (text = CSV, label = 'CSV file') => {
  const input = screen.getByLabelText(label) as HTMLInputElement;
  const file = new File([text], 'customers.csv', { type: 'text/csv' });
  Object.defineProperty(file, 'text', { value: async () => text });
  fireEvent.change(input, { target: { files: [file] } });
};

describe('subscriber import', () => {
  it('checks first, shows the problems, and imports only after a check', async () => {
    const { calls } = stubApi(
      on('POST', /subscribers\/import$/, (_url, init) => {
        const body = JSON.parse(init!.body as string);
        return { status: 201, body: body.dryRun ? report() : report({ dryRun: false, rows: [{ row: 2, username: 'a', ok: true, password: 'pw-a' }, { row: 3, username: 'b', ok: true, password: 'pw-b' }, { row: 4, username: 'Bad Name', ok: false, error: { code: 'INVALID_USERNAME', message: 'x' } }] }) };
      }),
      plans,
    );
    renderScreen(<ImportScreen />);
    expect((screen.getByRole('button', { name: 'Import' }) as HTMLButtonElement).disabled).toBe(true);
    choose();
    await screen.findByText('customers.csv');
    fireEvent.click(screen.getByRole('button', { name: 'Check the file' }));
    expect(await screen.findByText('Checked, nothing was saved yet')).toBeTruthy();
    expect(screen.getByText('1 row has a problem and will be skipped')).toBeTruthy();
    expect(screen.getByText('The username is not valid (3-40 lowercase letters, digits, . _ -)')).toBeTruthy();
    expect(screen.getByText('Ignored columns: colour')).toBeTruthy();
    expect(JSON.parse(calls.at(-1)!.init!.body as string)).toMatchObject({ csv: CSV, dryRun: true });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByText('Imported')).toBeTruthy();
    expect(JSON.parse(calls.at(-1)!.init!.body as string).dryRun).toBe(false);
    expect(screen.getByText('2 passwords were made')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download the passwords' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Import' }) as HTMLButtonElement).disabled).toBe(true); // once, not twice
  });

  it('says what is wrong with a file that cannot be used', async () => {
    stubApi(on('POST', /import$/, { status: 201, body: report({ fileError: 'CSV_MISSING_COLUMNS', rows: [], summary: { rows: 0, ok: 0, failed: 0, newGroups: 0, withBalance: 0, generatedPasswords: 0 } }) }), plans);
    renderScreen(<ImportScreen />);
    choose('foo\n1\n');
    await screen.findByText('customers.csv');
    fireEvent.click(screen.getByRole('button', { name: 'Check the file' }));
    expect(await screen.findByText('The first line must name at least the columns username and name.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Import' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('forgets the check when an option changes, and works in Arabic', async () => {
    stubApi(on('POST', /import$/, { status: 201, body: report() }), plans);
    renderScreen(<ImportScreen />, { locale: 'ar' });
    choose(CSV, 'ملف CSV');
    await waitFor(() => expect(screen.getByText('customers.csv')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'فحص الملف' }));
    expect(await screen.findByText('تم الفحص ولم يُحفظ شيء بعد')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect((screen.getByRole('button', { name: 'استيراد' }) as HTMLButtonElement).disabled).toBe(true));
  });
});
