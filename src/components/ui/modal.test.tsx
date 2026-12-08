import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from './modal';

const open = (onClose = vi.fn()) => render(<Modal title="T" onClose={onClose} closeLabel="Close">body</Modal>);

describe('Modal', () => {
  it('freezes the page behind it and releases it on close', () => {
    const a = open();
    expect(document.body.style.overflow).toBe('hidden');
    a.unmount();
    expect(document.body.style.overflow).toBe('');
  });
  it('keeps the page frozen until the last of two stacked dialogs closes', () => {
    const a = open();
    const b = open();
    a.unmount();
    expect(document.body.style.overflow).toBe('hidden');
    b.unmount();
    expect(document.body.style.overflow).toBe('');
  });
});
