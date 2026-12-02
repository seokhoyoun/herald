import assert from "node:assert/strict";
import test from "node:test";
import {
  transformCommentRow,
  transformDailyViewRow,
  transformWorkoutRow,
} from "../scripts/migrate-supabase-to-firestore.mjs";

const FakeTimestamp = {
  fromDate: (date) => ({ kind: "timestamp", iso: date.toISOString() }),
  now: () => ({ kind: "timestamp", iso: "NOW" }),
};

test("transformDailyViewRow maps date id and numeric count", () => {
  const result = transformDailyViewRow(
    {
      view_date: "2026-02-26",
      view_count: "42",
      updated_at: "2026-02-26T12:00:00.000Z",
    },
    FakeTimestamp,
  );

  assert.deepEqual(result, {
    id: "2026-02-26",
    data: {
      view_date: "2026-02-26",
      view_count: 42,
      updated_at: { kind: "timestamp", iso: "2026-02-26T12:00:00.000Z" },
    },
  });
});

test("transformCommentRow skips spam/deleted and preserves approved comments", () => {
  assert.equal(
    transformCommentRow(
      {
        id: "c1",
        post_slug: "hello",
        author_id: "u1",
        body: "spam",
        status: "spam",
      },
      FakeTimestamp,
    ),
    null,
  );

  const result = transformCommentRow(
    {
      id: "c2",
      post_slug: "tmux-intro",
      author_id: "u1",
      author_name: "stone2on",
      body: "좋은 글입니다",
      status: "approved",
      created_at: "2026-02-27T01:02:03.000Z",
      updated_at: "2026-02-27T01:02:03.000Z",
    },
    FakeTimestamp,
  );

  assert.deepEqual(result, {
    id: "c2",
    data: {
      post_slug: "tmux-intro",
      author_id: "u1",
      author_name: "stone2on",
      body: "좋은 글입니다",
      created_at: { kind: "timestamp", iso: "2026-02-27T01:02:03.000Z" },
      updated_at: { kind: "timestamp", iso: "2026-02-27T01:02:03.000Z" },
    },
  });
});

test("transformWorkoutRow preserves workout fields and timestamps", () => {
  const result = transformWorkoutRow(
    {
      id: "w1",
      author_id: "u1",
      title: "하체 운동",
      content: "스쿼트 5x5",
      workout_date: "2026-02-26",
      created_at: "2026-02-26T10:00:00.000Z",
    },
    FakeTimestamp,
  );

  assert.deepEqual(result, {
    id: "w1",
    data: {
      author_id: "u1",
      title: "하체 운동",
      content: "스쿼트 5x5",
      workout_date: "2026-02-26",
      created_at: { kind: "timestamp", iso: "2026-02-26T10:00:00.000Z" },
      updated_at: { kind: "timestamp", iso: "2026-02-26T10:00:00.000Z" },
    },
  });
});
