import assert from "node:assert/strict";
import test from "node:test";
import { deleteApp, initializeApp } from "firebase/app";
import { getFirestore, terminate } from "firebase/firestore";

test("firebase client resolves single @firebase/app instance for firestore", async () => {
  const app = initializeApp(
    {
      apiKey: "AIzaSyTestKeyForSmokeCheck000000000000",
      authDomain: "test.firebaseapp.com",
      projectId: "test-project",
      appId: "1:1234567890:web:abcdef123456",
    },
    "smoke-check",
  );
  try {
    const db = getFirestore(app);
    assert.ok(db);
    await terminate(db);
  } finally {
    await deleteApp(app);
  }
});
