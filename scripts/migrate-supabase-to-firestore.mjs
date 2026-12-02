import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const PAGE_SIZE = 1000;
const BATCH_LIMIT = 400;

export const parseTimestamp = (value, TimestampClass) => {
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return TimestampClass.fromDate(parsed);
    }
  }
  return TimestampClass.now();
};

export const transformDailyViewRow = (row, TimestampClass) => {
  const viewDate =
    typeof row.view_date === "string" ? row.view_date.trim() : "";
  if (!viewDate) {
    return null;
  }
  const count = Number(row.view_count ?? 0);
  return {
    id: viewDate,
    data: {
      view_date: viewDate,
      view_count: Number.isFinite(count) ? count : 0,
      updated_at: parseTimestamp(row.updated_at, TimestampClass),
    },
  };
};

export const transformCommentRow = (row, TimestampClass) => {
  if (row.status === "spam" || row.status === "deleted") {
    return null;
  }
  const id = typeof row.id === "string" ? row.id.trim() : "";
  const postSlug =
    typeof row.post_slug === "string" ? row.post_slug.trim() : "";
  const body = typeof row.body === "string" ? row.body : "";
  if (!id || !postSlug || !body.trim()) {
    return null;
  }
  return {
    id,
    data: {
      post_slug: postSlug,
      author_id: typeof row.author_id === "string" ? row.author_id : "",
      author_name: typeof row.author_name === "string" ? row.author_name : null,
      body,
      created_at: parseTimestamp(row.created_at, TimestampClass),
      updated_at: parseTimestamp(
        row.updated_at ?? row.created_at,
        TimestampClass,
      ),
    },
  };
};

export const transformWorkoutRow = (row, TimestampClass) => {
  const id = typeof row.id === "string" ? row.id.trim() : "";
  const title = typeof row.title === "string" ? row.title : "";
  const content = typeof row.content === "string" ? row.content : "";
  const workoutDate =
    typeof row.workout_date === "string" ? row.workout_date.trim() : "";
  if (!id || !title.trim() || !content.trim() || !workoutDate) {
    return null;
  }
  return {
    id,
    data: {
      author_id: typeof row.author_id === "string" ? row.author_id : "",
      title,
      content,
      workout_date: workoutDate,
      created_at: parseTimestamp(row.created_at, TimestampClass),
      updated_at: parseTimestamp(
        row.updated_at ?? row.created_at,
        TimestampClass,
      ),
    },
  };
};

const fetchSupabaseTable = async (baseUrl, apiKey, table) => {
  const rows = [];
  let offset = 0;

  while (true) {
    const endpoint = `${baseUrl.replace(/\/$/, "")}/rest/v1/${table}?select=*`;
    let response;
    try {
      response = await fetch(endpoint, {
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          Range: `${offset}-${offset + PAGE_SIZE - 1}`,
          Prefer: "count=exact",
        },
      });
    } catch (fetchError) {
      const causeCode =
        fetchError &&
        typeof fetchError === "object" &&
        "cause" in fetchError &&
        fetchError.cause &&
        typeof fetchError.cause === "object" &&
        "code" in fetchError.cause
          ? String(fetchError.cause.code)
          : "";
      if (causeCode === "ENOTFOUND") {
        throw new Error(
          `Cannot resolve Supabase host (${baseUrl}). Your Supabase project is likely paused — click "Restore project" in the Supabase Dashboard and wait ~2 minutes before retrying.`,
          { cause: fetchError },
        );
      }
      throw fetchError;
    }

    if (!response.ok) {
      const text = await response.text();
      throw new Error(
        `Failed to fetch ${table} (${response.status}): ${text || response.statusText}`,
      );
    }

    const page = await response.json();
    if (!Array.isArray(page) || page.length === 0) {
      break;
    }
    rows.push(...page);
    if (page.length < PAGE_SIZE) {
      break;
    }
    offset += PAGE_SIZE;
  }

  return rows;
};

const writeCollectionBatches = async (db, collectionName, records) => {
  for (let i = 0; i < records.length; i += BATCH_LIMIT) {
    const batch = db.batch();
    const slice = records.slice(i, i + BATCH_LIMIT);
    for (const record of slice) {
      const ref = db.collection(collectionName).doc(record.id);
      batch.set(ref, record.data, { merge: true });
    }
    await batch.commit();
  }
};

const main = async () => {
  const dryRun = process.argv.includes("--dry-run");
  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Missing SUPABASE_URL and SUPABASE_KEY (or SUPABASE_SERVICE_ROLE_KEY / VITE_SUPABASE_ANON_KEY).",
    );
  }

  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getFirestore, Timestamp } = await import("firebase-admin/firestore");

  let db = null;
  if (!dryRun) {
    const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (!credentialsPath) {
      throw new Error(
        "Missing GOOGLE_APPLICATION_CREDENTIALS pointing to your Firebase service account JSON.",
      );
    }
    const serviceAccount = JSON.parse(readFileSync(credentialsPath, "utf8"));
    initializeApp({ credential: cert(serviceAccount) });
    db = getFirestore();
  }

  const jobs = [
    { table: "blog_daily_views", transform: transformDailyViewRow },
    { table: "post_comments", transform: transformCommentRow },
    { table: "workout_logs", transform: transformWorkoutRow },
  ];

  for (const job of jobs) {
    const rawRows = await fetchSupabaseTable(
      supabaseUrl,
      supabaseKey,
      job.table,
    );
    const records = rawRows
      .map((row) => job.transform(row, Timestamp))
      .filter(Boolean);

    if (dryRun) {
      console.info(
        `[dry-run] ${job.table}: fetched ${rawRows.length} rows -> ${records.length} documents`,
      );
      if (records.length > 0) {
        console.info(`  sample doc id: ${records[0].id}`);
      }
    } else {
      await writeCollectionBatches(db, job.table, records);
      console.info(
        `[migrated] ${job.table}: ${records.length} documents written (from ${rawRows.length} rows)`,
      );
    }
  }
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    console.error("[migrate] failed:", error);
    process.exitCode = 1;
  });
}
