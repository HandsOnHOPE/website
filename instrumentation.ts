// Next invokes this Node hook while preparing the server. Next may catch a
// thrown hook error and keep listening, so a forbidden host mode must exit.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertAzureRuntimeMode } = await import("./lib/azure-runtime.mjs");
    try {
      assertAzureRuntimeMode();
    } catch (error) {
      console.error(error);
      process.exit(1);
    }
  }
}
