export function createLatestRequest() {
  let active: AbortController | undefined;
  const cancel = () => active?.abort();
  return {
    cancel,
    async run<T>(
      load: (signal: AbortSignal) => Promise<T>,
      apply: (value: T) => void,
      onError: (error: unknown) => void,
      settled: () => void,
    ) {
      cancel();
      const controller = new AbortController();
      active = controller;
      try {
        const value = await load(controller.signal);
        if (!controller.signal.aborted) apply(value);
      } catch (error) {
        if (!controller.signal.aborted) onError(error);
      } finally {
        if (!controller.signal.aborted) {
          active = undefined;
          settled();
        }
      }
    },
  };
}
