import { vi } from 'vitest';

/** What next/navigation's useSearchParams returns in a test: change it before rendering. */
export const search = { current: new URLSearchParams() };
export const push = vi.fn();
