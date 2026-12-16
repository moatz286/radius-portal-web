import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CardDesign } from '@/lib/admin-types';
import { renderScreen } from '@/test/admin';
import { on, stubApi } from '@/test/render';
import { CardDesignsScreen } from './card-designs';

const config = { columns: 3, cardWidthMm: 62, cardHeightMm: 38, gapMm: 3, backgroundColor: '#ffffff', textColor: '#111111', accentColor: '#0b5ed7', title: '', footer: '', fields: ['planName', 'price', 'validity'] as CardDesign['config']['fields'], codeLabel: 'Code', currency: '', codeFontPt: 16, border: true, radiusMm: 2, showQr: false, positions: {}, forPlanId: null };
const plain: CardDesign = { id: 'd1', name: 'Plain sheet', layout: 'A4', config, isDefault: true, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' };

describe('card designs', () => {
  it('lists designs, marks the default and shows a preview in a sandboxed frame', async () => {
    stubApi(on('GET', /card-designs$/, { body: [plain] }), on('GET', /card-designs\/d1\/preview$/, { body: '<p>sample cards</p>', headers: { 'content-type': 'text/html' } }));
    renderScreen(<CardDesignsScreen />);
    expect(await screen.findByText('Plain sheet')).toBeTruthy();
    expect(screen.getByText('Default')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    const frame = (await screen.findByTitle('Preview: Plain sheet')) as HTMLIFrameElement;
    expect(frame.getAttribute('sandbox')).toBe('');
  });

  it('creates a design with the chosen fields, and refuses a bad colour', async () => {
    const { calls } = stubApi(on('GET', /card-designs$/, { body: [] }), on('POST', /card-designs$/, { body: plain }));
    renderScreen(<CardDesignsScreen />);
    await screen.findByText('No designs yet');
    fireEvent.click(screen.getAllByRole('button', { name: 'New design' })[0]!);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Blue roll' } });
    fireEvent.change(screen.getByLabelText('Paper'), { target: { value: 'T58' } });
    fireEvent.change(screen.getByLabelText('Accent'), { target: { value: 'blue' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Accent'), { target: { value: '#112233' } });
    fireEvent.click(screen.getByLabelText('Data'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    const body = JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string);
    expect(body).toMatchObject({ name: 'Blue roll', layout: 'T58', isDefault: false });
    expect(body.config.accentColor).toBe('#112233');
    expect(body.config.fields).toEqual(['planName', 'price', 'validity', 'data']);
  });

  it('shows each design as a picture of its card, and saves the QR code and plan choices', async () => {
    const withPic = { ...plain, config: { ...config, title: 'My Net', showQr: true } };
    const { calls } = stubApi(on('GET', /card-designs$/, { body: [withPic] }), on('GET', /plans/, { body: [{ id: 'p1', name: 'Weekly' }] }), on('PATCH', /card-designs\/d1$/, { body: withPic }));
    renderScreen(<CardDesignsScreen />);
    expect(await screen.findByRole('img', { name: 'Plain sheet' })).toBeTruthy();
    expect(screen.getByText('My Net')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect((screen.getByLabelText('Print a QR code of the card number') as HTMLInputElement).checked).toBe(true);
    fireEvent.change(await screen.findByLabelText('Use this design for plan'), { target: { value: 'p1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PATCH')!.init!.body as string).config).toMatchObject({ showQr: true, forPlanId: 'p1' });
  });

  it('places parts by arrow keys and saves their positions, and can put them back', async () => {
    const { calls } = stubApi(on('GET', /card-designs$/, { body: [plain] }), on('GET', /plans/, { body: [] }), on('PATCH', /card-designs\/d1$/, { body: plain }));
    renderScreen(<CardDesignsScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const code = await screen.findByRole('button', { name: 'Move the Card number' });
    fireEvent.keyDown(code, { key: 'ArrowLeft' });
    fireEvent.click(await screen.findByRole('button', { name: 'Put everything back in the centred stack' }));
    expect(screen.queryByRole('button', { name: 'Put everything back in the centred stack' })).toBeNull();
    fireEvent.keyDown(code, { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(code, { key: 'ArrowDown' });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PATCH')!.init!.body as string).config.positions).toEqual({ code: { x: 60, y: 52 } });
  });

  it('fills the size settings from the small, medium and large buttons', async () => {
    const { calls } = stubApi(on('GET', /card-designs$/, { body: [] }), on('POST', /card-designs$/, { body: plain }));
    renderScreen(<CardDesignsScreen />);
    await screen.findByText('No designs yet');
    fireEvent.click(screen.getAllByRole('button', { name: 'New design' })[0]!);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Mini' } });
    fireEvent.click(screen.getByRole('button', { name: 'Small card' }));
    expect((screen.getByLabelText('Card width (mm)') as HTMLInputElement).value).toBe('40');
    fireEvent.click(screen.getByRole('button', { name: 'Medium card' }));
    expect((screen.getByLabelText('Card width (mm)') as HTMLInputElement).value).toBe('55');
    fireEvent.click(screen.getByRole('button', { name: 'Large card' }));
    expect((screen.getByLabelText('Card width (mm)') as HTMLInputElement).value).toBe('62');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'POST')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'POST')!.init!.body as string).config).toMatchObject({ columns: 3, cardWidthMm: 62, cardHeightMm: 38, codeFontPt: 14, showQr: true });
  });

  it('makes another design the default', async () => {
    const other = { ...plain, id: 'd2', name: 'Roll', isDefault: false };
    const { calls } = stubApi(on('GET', /card-designs$/, { body: [plain, other] }), on('PATCH', /card-designs\/d2$/, { body: other }));
    renderScreen(<CardDesignsScreen />);
    await screen.findByText('Roll');
    fireEvent.click(screen.getByRole('button', { name: 'Use as the default' }));
    await waitFor(() => expect(calls.some((c) => c.init?.method === 'PATCH')).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init?.method === 'PATCH')!.init!.body as string)).toEqual({ isDefault: true });
  });
});
