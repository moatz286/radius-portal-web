import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { emptyPlanForm, planFormToPayload, planToForm } from '@/lib/plan-form';
import { plan } from '@/test/fixtures';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { PlansScreen } from './plans';

const base = { ...emptyPlanForm(), code: 'HOME', name: 'Home', price: '1000', down: '8', up: '2', dataLimited: true, data: '100' };

describe('fair use and speed windows in the plan form values', () => {
  it('turns them into the API fields, in kbps', () => {
    const r = planFormToPayload({ ...base, fairUse: true, fairAfter: '50', fairDown: '2', fairUp: '1', windows: [{ from: '00:00', to: '06:00', down: '16', up: '4' }] }, false);
    expect(r.ok && r.payload.fairUse).toEqual({ afterMiB: 51_200, downKbps: 2000, upKbps: 1000 });
    expect(r.ok && r.payload.speedWindows).toEqual([{ from: '00:00', to: '06:00', downKbps: 16_000, upKbps: 4000 }]);
  });
  it('sends no rule when it is off, so an edit clears it', () => {
    const r = planFormToPayload(base, true);
    expect(r.ok && r.payload.fairUse).toBeNull();
    expect(r.ok && r.payload.speedWindows).toEqual([]);
  });
  it('refuses a slower line that is faster than the plan, or that starts after the data limit', () => {
    const fast = planFormToPayload({ ...base, fairUse: true, fairAfter: '50', fairDown: '20', fairUp: '1' }, false);
    expect(!fast.ok && fast.errors.fairDown).toBe(true);
    const late = planFormToPayload({ ...base, fairUse: true, fairAfter: '200', fairDown: '2', fairUp: '1' }, false);
    expect(!late.ok && late.errors.fairAfter).toBe(true);
  });
  it('refuses a window that starts and ends together or has a bad time', () => {
    expect(planFormToPayload({ ...base, windows: [{ from: '01:00', to: '01:00', down: '8', up: '2' }] }, false).ok).toBe(false);
    expect(planFormToPayload({ ...base, windows: [{ from: '25:00', to: '01:00', down: '8', up: '2' }] }, false).ok).toBe(false);
  });
  it('reads a plan back into the form in the same unit', () => {
    const f = planToForm(plan({ downKbps: 8000, upKbps: 2000, dataMiB: 102_400, fairUse: { afterMiB: 51_200, downKbps: 2000, upKbps: 1000 }, speedWindows: [{ from: '22:00', to: '02:00', downKbps: 16_000, upKbps: 4000 }] }));
    expect(f).toMatchObject({ fairUse: true, fairAfter: '50', fairAfterUnit: 'gb', fairDown: '2', fairUp: '1', windows: [{ from: '22:00', to: '02:00', down: '16', up: '4' }] });
  });
});

describe('plan screen', () => {
  it('saves a fair-use rule and a night window on a plan', async () => {
    const p = plan({ downKbps: 8000, upKbps: 2000, dataMiB: 102_400 });
    const { calls } = stubApi(on('PATCH', /plans\/p1$/, { body: p }), on('GET', /\/api\/v1\/plans$/, { body: [p] }));
    renderScreen(<PlansScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText('Slow down after a data amount'));
    fireEvent.change(within(dialog).getByLabelText('Slow down after'), { target: { value: '50' } });
    fireEvent.change(within(dialog).getByLabelText('Slowed download'), { target: { value: '2' } });
    fireEvent.change(within(dialog).getByLabelText('Slowed upload'), { target: { value: '1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add a window' }));
    const win = within(dialog).getByRole('group', { name: 'Window 1' });
    fireEvent.change(within(win).getByLabelText('Download speed'), { target: { value: '16' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    const body = JSON.parse(calls.find((c) => c.init?.method === 'PATCH')!.init!.body as string);
    expect(body.fairUse).toEqual({ afterMiB: 51_200, downKbps: 2000, upKbps: 1000 });
    expect(body.speedWindows).toEqual([{ from: '00:00', to: '06:00', downKbps: 16_000, upKbps: 2000 }]);
  });

  it('marks a plan that has the rules', async () => {
    stubApi(on('GET', /\/api\/v1\/plans$/, { body: [plan({ fairUse: { afterMiB: 1024, downKbps: 1000, upKbps: 256 }, speedWindows: [{ from: '00:00', to: '06:00', downKbps: 8000, upKbps: 2000 }] })] }));
    renderScreen(<PlansScreen />);
    expect(await screen.findByText(/fair use/)).toBeTruthy();
    expect(screen.getByText(/1 speed window/)).toBeTruthy();
  });
});
