import {
  $,
  component$,
  Slot,
  useSignal,
  useVisibleTask$,
} from "@builder.io/qwik";
import { useLocation } from "@builder.io/qwik-city";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  getDocs,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import {
  getFirebaseAuth,
  getFirestoreDb,
  toIsoDateString,
} from "../../lib/firebase";

type PostComment = {
  id: string;
  author_name: string | null;
  body: string;
  created_at: string;
};

const resolvePostSlug = (pathname: string, baseUrl: string) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  const trimmedPath =
    normalizedBase && pathname.startsWith(normalizedBase)
      ? pathname.slice(normalizedBase.length)
      : pathname;
  const segments = trimmedPath.split("/").filter(Boolean);
  const postIndex = segments.indexOf("posts");
  if (postIndex < 0) {
    return null;
  }
  return segments[postIndex + 1] ?? null;
};

const toDisplayDate = (value: string) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default component$(() => {
  const location = useLocation();
  const baseUrl = import.meta.env.BASE_URL;
  const comments = useSignal<PostComment[]>([]);
  const isLoading = useSignal(true);
  const isSaving = useSignal(false);
  const error = useSignal<string | null>(null);
  const notice = useSignal<string | null>(null);
  const userId = useSignal<string | null>(null);
  const authorName = useSignal<string | null>(null);
  const body = useSignal("");

  const loadComments = $(async () => {
    const postSlug = resolvePostSlug(location.url.pathname, baseUrl);
    if (!postSlug) {
      comments.value = [];
      isLoading.value = false;
      return;
    }
    isLoading.value = true;
    error.value = null;
    try {
      const db = getFirestoreDb();
      const commentsQuery = query(
        collection(db, "post_comments"),
        where("post_slug", "==", postSlug),
      );
      const snapshot = await getDocs(commentsQuery);
      comments.value = snapshot.docs
        .map((item) => {
          const data = item.data();
          return {
            id: item.id,
            author_name:
              typeof data.author_name === "string" ? data.author_name : null,
            body: typeof data.body === "string" ? data.body : "",
            created_at: toIsoDateString(data.created_at),
          };
        })
        .sort(
          (a, b) =>
            (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0),
        );
    } catch (fetchError) {
      comments.value = [];
      error.value = `댓글을 불러오지 못했습니다: ${fetchError instanceof Error ? fetchError.message : String(fetchError)}`;
    }
    isLoading.value = false;
  });

  const submitComment = $(async (event: SubmitEvent) => {
    event.preventDefault();
    notice.value = null;
    error.value = null;

    if (!userId.value) {
      error.value = "댓글 작성은 로그인 후 이용할 수 있습니다.";
      return;
    }
    const postSlug = resolvePostSlug(location.url.pathname, baseUrl);
    if (!postSlug) {
      error.value = "포스트 정보를 확인할 수 없습니다.";
      return;
    }
    const trimmedBody = body.value.trim();
    if (!trimmedBody) {
      error.value = "댓글 내용을 입력해 주세요.";
      return;
    }

    isSaving.value = true;
    try {
      const db = getFirestoreDb();
      await addDoc(collection(db, "post_comments"), {
        post_slug: postSlug,
        author_id: userId.value,
        author_name: authorName.value,
        body: trimmedBody,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      body.value = "";
      notice.value = "댓글이 등록되었습니다.";
      await loadComments();
    } catch (insertError) {
      error.value = `댓글 등록 실패: ${insertError instanceof Error ? insertError.message : String(insertError)}`;
    }
    isSaving.value = false;
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ cleanup, track }) => {
    track(() => location.url.pathname);

    void loadComments();

    try {
      const auth = getFirebaseAuth();
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        userId.value = user?.uid ?? null;
        authorName.value =
          user?.displayName ?? user?.email?.split("@")[0] ?? null;
      });
      cleanup(() => {
        unsubscribe();
      });
    } catch (authError) {
      console.warn("[auth] Firebase initialization skipped", authError);
    }
  });

  return (
    <article class="post-shell section">
      <div class="container">
        <div class="content">
          <Slot />
        </div>

        <section class="border-base-content/20 bg-base-100 mt-12 rounded-lg border p-6 md:p-8">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="m-0 text-2xl">댓글</h2>
            <span class="font-secondary text-base-content/50 text-xs tracking-[0.25em] uppercase">
              {comments.value.length} comments
            </span>
          </div>

          {error.value ? (
            <p class="text-error mt-4 text-sm">{error.value}</p>
          ) : null}
          {notice.value ? (
            <p class="text-success mt-4 text-sm">{notice.value}</p>
          ) : null}

          {isLoading.value ? (
            <p class="text-base-content/60 mt-6 text-sm">
              댓글을 불러오는 중입니다.
            </p>
          ) : comments.value.length === 0 ? (
            <p class="text-base-content/60 mt-6 text-sm">
              아직 댓글이 없습니다. 첫 댓글을 남겨보세요.
            </p>
          ) : (
            <div class="mt-6 grid gap-4">
              {comments.value.map((comment) => (
                <article
                  key={comment.id}
                  class="border-base-content/10 bg-base-100 rounded-md border p-4"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-base-content text-sm font-semibold">
                      {comment.author_name ?? "익명"}
                    </span>
                    <span class="font-secondary text-base-content/50 text-xs tracking-[0.12em] uppercase">
                      {toDisplayDate(comment.created_at)}
                    </span>
                  </div>
                  <p class="text-base-content/80 mt-2 text-sm whitespace-pre-line">
                    {comment.body}
                  </p>
                </article>
              ))}
            </div>
          )}

          <form
            class="border-base-content/10 mt-8 border-t pt-6"
            preventdefault:submit
            onSubmit$={submitComment}
          >
            {userId.value ? (
              <p class="text-base-content/60 text-sm">
                로그인 사용자로 댓글을 남깁니다.
              </p>
            ) : (
              <p class="text-base-content/60 text-sm">
                댓글 작성은 상단의 Sign In 후 이용할 수 있습니다.
              </p>
            )}
            <label class="text-base-content mt-4 block text-sm font-semibold">
              댓글 작성
              <textarea
                class="border-base-content/20 bg-base-100 text-base-content mt-2 min-h-[140px] w-full rounded-md border px-3 py-2 text-sm"
                value={body.value}
                onInput$={$((event) => {
                  body.value = (event.target as HTMLTextAreaElement).value;
                })}
                placeholder="포스트에 대한 의견을 남겨주세요."
                disabled={!userId.value || isSaving.value}
              />
            </label>
            <button
              type="submit"
              class="btn-primary mt-4 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={!userId.value || isSaving.value}
            >
              {isSaving.value ? "등록 중..." : "댓글 등록"}
            </button>
          </form>
        </section>
      </div>
    </article>
  );
});
