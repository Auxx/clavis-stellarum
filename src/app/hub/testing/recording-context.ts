/** One thing that was done to a context: a call, or a property that was set. */
export interface Step {
  name: string;
  values: unknown[];
}

/** A 2D context that writes down everything done to it. jsdom has no real one. */
export function recordingContext() {
  const steps: Step[] = [];
  const set: Record<string, unknown> = {};
  const call =
    (name: string) =>
    (...values: unknown[]) => {
      steps.push({ name, values });
      if (!name.startsWith('create')) return undefined;
      // Hidden, so that two recordings of the same drawing are equal.
      return Object.defineProperty({}, 'addColorStop', { value: call('addColorStop') });
    };
  const context = new Proxy(set, {
    get: (_, name: string) => set[name] ?? call(name),
    set: (_, name: string, value: unknown) => {
      set[name] = value;
      steps.push({ name, values: [value] });
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const texts = () =>
    steps.filter(({ name }) => name === 'fillText').map(({ values }) => String(values[0]));
  return { context, steps, texts };
}
