// Azure App Service sets these runtime markers. Build/test jobs stay off Azure.
export function assertAzureRuntimeMode(env = process.env) {
  const onAzure = Boolean(env.WEBSITE_SITE_NAME || env.WEBSITE_INSTANCE_ID);
  // Presence, including an explicitly empty value, is disallowed on the host.
  if (onAzure && env.HOPE_CMS_MODE !== undefined) {
    throw new Error("HOPE_CMS_MODE must be unset on Azure App Service runtime");
  }
}
