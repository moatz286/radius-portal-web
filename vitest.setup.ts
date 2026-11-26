import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.test';

// React Testing Library only cleans up on its own when the test runner exposes `afterEach` globally.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
