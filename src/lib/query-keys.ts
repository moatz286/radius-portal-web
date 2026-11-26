/** One place for the cache keys, so a query and what invalidates it cannot drift apart. */
export const queryKeys = {
  portal: (tenant: string) => ['portal', tenant] as const,
  payment: (id: string) => ['payment', id] as const,
};
