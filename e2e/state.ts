import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface State {
  api: string;
  owner: { email: string; password: string; token: string };
  owner2: { email: string; password: string; token: string };
  alpha: { id: string; slug: string; name: string; email: string; password: string };
  beta: { id: string; slug: string; name: string; email: string; password: string };
}
export const stateFile = join(process.cwd(), 'e2e', '.state.json');
export const state = (): State => JSON.parse(readFileSync(stateFile, 'utf8')) as State;
