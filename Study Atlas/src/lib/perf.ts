import "server-only";

const defaultThresholdMs = 100;

export async function timed<T>(
  label: string,
  operation: () => Promise<T>,
  thresholdMs = defaultThresholdMs,
): Promise<T> {
  const start = performance.now();

  try {
    return await operation();
  } finally {
    const elapsed = Math.round(performance.now() - start);

    if (process.env.STUDY_ATLAS_PERF_LOGS !== "false" && elapsed >= thresholdMs) {
      console.info(`[Study Atlas perf] ${label}: ${elapsed}ms`);
    }
  }
}
