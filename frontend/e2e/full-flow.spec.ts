import { test, expect } from "@playwright/test";

test.describe("Full Flow: Setup -> Login -> Create -> Import -> Annotate -> Review -> Vote -> Export", () => {
  test.describe("Setup", () => {
    test.skip("first user registration creates admin account", async ({ page }) => {
      // TODO: Navigate to /register, fill form, verify redirect to dashboard
    });
  });

  test.describe("Login", () => {
    test.skip("admin can log in with valid credentials", async ({ page }) => {
      // TODO: Navigate to /login, enter credentials, verify dashboard loads
    });

    test.skip("login fails with invalid credentials", async ({ page }) => {
      // TODO: Navigate to /login, enter wrong password, verify error message
    });
  });

  test.describe("Create Project", () => {
    test.skip("create a new NER project", async ({ page }) => {
      // TODO: Navigate to project creation, fill name/type, submit, verify project appears
    });

    test.skip("create a new TRANSLATION project", async ({ page }) => {
      // TODO: Same flow but with TRANSLATION type
    });
  });

  test.describe("Import", () => {
    test.skip("import VerseBridge JSON into NER project", async ({ page }) => {
      // TODO: Open project, go to import, upload ner_unannotated.json, verify tasks created
    });

    test.skip("import preview shows sample and counts before commit", async ({ page }) => {
      // TODO: Upload file, verify preview modal, confirm import
    });
  });

  test.describe("Annotate", () => {
    test.skip("annotate a task with NER entities", async ({ page }) => {
      // TODO: Open task, select text, assign label, save annotation
    });

    test.skip("undo/redo entity selection", async ({ page }) => {
      // TODO: Add entity, undo, verify removed, redo, verify restored
    });
  });

  test.describe("Review", () => {
    test.skip("reviewer can approve an annotation", async ({ page }) => {
      // TODO: Switch to reviewer, open review tab, approve annotation
    });

    test.skip("reviewer can reject with reason", async ({ page }) => {
      // TODO: Open review tab, reject annotation, provide reason
    });
  });

  test.describe("Vote", () => {
    test.skip("vote on competing annotations", async ({ page }) => {
      // TODO: Open voting panel, compare annotations, cast vote
    });
  });

  test.describe("Export", () => {
    test.skip("export reviewed annotations as VerseBridge JSON", async ({ page }) => {
      // TODO: Navigate to export, download, verify JSON format matches JSONDataNERType
    });

    test.skip("export translation as INI format", async ({ page }) => {
      // TODO: Export translation project in INI-game format
    });
  });
});
