// Runs before a Next.js server instance is ready to serve traffic.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertAzureRuntimeMode } = await import("./lib/azure-runtime.mjs");
    assertAzureRuntimeMode();
  }
}
