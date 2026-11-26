import { AsyncLocalStorage } from 'node:async_hooks';
type BackgroundContext = { waitUntil: (work: Promise<unknown>) => void };
const scope = new AsyncLocalStorage<BackgroundContext | null>();
export function withBackgroundContext<T>(context: unknown, work: () => T): T {
  const candidate = context && typeof context === 'object' && 'waitUntil' in context && typeof context.waitUntil === 'function' ? context as BackgroundContext : null;
  return scope.run(candidate, work);
}
export function deferToRequest(work: Promise<unknown>): boolean {
  const context = scope.getStore();
  if (!context) return false;
  context.waitUntil(work);
  return true;
}
