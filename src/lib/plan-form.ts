import type { Plan } from './admin-types';
import { parseAmount, parseInteger } from './input';

export type TimeUnit = 'days' | 'hours' | 'minutes';
export type DataUnit = 'gb' | 'mb';
export type SpeedUnit = 'mbps' | 'kbps';

export interface PlanFormState {
  code: string;
  name: string;
  price: string;
  validity: string;
  validityUnit: TimeUnit;
  uptimeLimited: boolean;
  uptime: string;
  uptimeUnit: Exclude<TimeUnit, 'days'> | 'days';
  dataLimited: boolean;
  data: string;
  dataUnit: DataUnit;
  down: string;
  up: string;
  speedUnit: SpeedUnit;
  simultaneousUse: string;
  macBind: boolean;
  isActive: boolean;
}

const SECONDS: Record<TimeUnit, number> = { days: 86_400, hours: 3600, minutes: 60 };

export const emptyPlanForm = (): PlanFormState => ({
  code: '', name: '', price: '', validity: '1', validityUnit: 'days', uptimeLimited: false, uptime: '', uptimeUnit: 'hours',
  dataLimited: false, data: '', dataUnit: 'gb', down: '2', up: '1', speedUnit: 'mbps', simultaneousUse: '1', macBind: false, isActive: true,
});

function fit(seconds: number): { value: string; unit: TimeUnit } {
  if (seconds % 86_400 === 0) return { value: String(seconds / 86_400), unit: 'days' };
  if (seconds % 3600 === 0) return { value: String(seconds / 3600), unit: 'hours' };
  return { value: String(Math.round(seconds / 60)), unit: 'minutes' };
}

export function planToForm(p: Plan): PlanFormState {
  const v = fit(p.validitySeconds);
  const u = p.uptimeSeconds === null ? null : fit(p.uptimeSeconds);
  const data = p.dataMiB === null ? null : p.dataMiB % 1024 === 0 ? { value: String(p.dataMiB / 1024), unit: 'gb' as const } : { value: String(p.dataMiB), unit: 'mb' as const };
  const mbps = p.downKbps % 1000 === 0 && p.upKbps % 1000 === 0;
  return {
    code: p.code, name: p.name, price: p.price, validity: v.value, validityUnit: v.unit,
    uptimeLimited: u !== null, uptime: u?.value ?? '', uptimeUnit: u?.unit ?? 'hours',
    dataLimited: data !== null, data: data?.value ?? '', dataUnit: data?.unit ?? 'gb',
    down: String(mbps ? p.downKbps / 1000 : p.downKbps), up: String(mbps ? p.upKbps / 1000 : p.upKbps), speedUnit: mbps ? 'mbps' : 'kbps',
    simultaneousUse: String(p.simultaneousUse), macBind: p.macBind, isActive: p.isActive,
  };
}

export type PlanFields = 'code' | 'name' | 'price' | 'validity' | 'uptime' | 'data' | 'down' | 'up' | 'simultaneousUse';

export interface PlanPayload {
  code: string;
  name: string;
  price: string;
  validitySeconds: number;
  uptimeSeconds: number | null;
  dataMiB: number | null;
  downKbps: number;
  upKbps: number;
  simultaneousUse: number;
  macBind: boolean;
  isActive: boolean;
}

/** The request body for the form, or the fields that are wrong. Numbers typed in Arabic digits are understood. */
export function planFormToPayload(f: PlanFormState, editing: boolean): { ok: true; payload: PlanPayload } | { ok: false; errors: Partial<Record<PlanFields, true>> } {
  const errors: Partial<Record<PlanFields, true>> = {};
  const code = f.code.trim();
  if (!editing && !/^[A-Za-z0-9_-]{2,32}$/.test(code)) errors.code = true;
  if (!f.name.trim() || f.name.trim().length > 120) errors.name = true;
  const price = f.price === '0' ? '0' : parseAmount(f.price);
  if (price === null) errors.price = true;
  const validity = parseInteger(f.validity) * SECONDS[f.validityUnit];
  if (!(validity >= 60 && validity <= 5 * 365 * 86_400)) errors.validity = true;
  const uptime = f.uptimeLimited ? parseInteger(f.uptime) * SECONDS[f.uptimeUnit] : null;
  if (uptime !== null && !(uptime >= 60)) errors.uptime = true;
  const data = f.dataLimited ? parseInteger(f.data) * (f.dataUnit === 'gb' ? 1024 : 1) : null;
  if (data !== null && !(data >= 1)) errors.data = true;
  const k = f.speedUnit === 'mbps' ? 1000 : 1;
  const down = parseInteger(f.down) * k;
  const up = parseInteger(f.up) * k;
  if (!(down >= 8 && down <= 10_000_000)) errors.down = true;
  if (!(up >= 8 && up <= 10_000_000)) errors.up = true;
  const simultaneousUse = parseInteger(f.simultaneousUse);
  if (!(simultaneousUse >= 1 && simultaneousUse <= 10)) errors.simultaneousUse = true;
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, payload: { code, name: f.name.trim(), price: price!, validitySeconds: validity, uptimeSeconds: uptime, dataMiB: data, downKbps: down, upKbps: up, simultaneousUse, macBind: f.macBind, isActive: f.isActive } };
}
