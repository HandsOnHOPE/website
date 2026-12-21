import assert from "node:assert/strict";
import test from "node:test";
import { assertAzureRuntimeMode } from "../lib/azure-runtime.mjs";

test("Azure startup refuses every present CMS mode, including empty", () => {
  for (const marker of ["WEBSITE_SITE_NAME", "WEBSITE_INSTANCE_ID"]) {
    for (const mode of ["synthetic", "release", "", "unknown"]) {
      assert.throws(
        () => assertAzureRuntimeMode({ [marker]: "test", HOPE_CMS_MODE: mode }),
        /HOPE_CMS_MODE must be unset on Azure App Service runtime/,
      );
    }
    assert.doesNotThrow(() => assertAzureRuntimeMode({ [marker]: "test" }));
  }
});

test("non-Azure CI builds are not blocked by the Azure startup guard", () => {
  for (const mode of ["synthetic", "release"]) {
    assert.doesNotThrow(() => assertAzureRuntimeMode({ HOPE_CMS_MODE: mode }));
  }
  assert.doesNotThrow(() => assertAzureRuntimeMode({}));
});
