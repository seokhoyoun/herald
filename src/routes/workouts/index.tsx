import { $, component$, useSignal, useVisibleTask$ } from "@builder.io/qwik";
import type { DocumentHead } from "@builder.io/qwik-city";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import {
  getFirebaseAuth,
  getFirestoreDb,
  toIsoDateString,
} from "../../lib/firebase";

type WorkoutLog = {
  id: string;
  author_id: string;
  title: string;
  content: string;
  workout_date: string;
  created_at: string;
};

const toInputDate = (value: Date) => {
  const offset = value.getTimezoneOffset() * 60000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 10);
};

export default component$(() => {
  const logs = useSignal<WorkoutLog[]>([]);
  const isLoading = useSignal(true);
  const isSaving = useSignal(false);
  const error = useSignal<string | null>(null);
  const userId = useSignal<string | null>(null);

  const title = useSignal("");
  const content = useSignal("");
  const workoutDate = useSignal(toInputDate(new Date()));

  const refreshLogs = $(async () => {
    isLoading.value = true;
    error.value = null;
    try {
      const db = getFirestoreDb();
      const logsQuery = query(
        collection(db, "workout_logs"),
        orderBy("workout_date", "desc"),
      );
      const snapshot = await getDocs(logsQuery);
      logs.value = snapshot.docs
        .map((item) => {
          const data = item.data();
          return {
            id: item.id,
            author_id: typeof data.author_id === "string" ? data.author_id : "",
            title: typeof data.title === "string" ? data.title : "",
            content: typeof data.content === "string" ? data.content : "",
            workout_date:
              typeof data.workout_date === "string" ? data.workout_date : "",
            created_at: toIsoDateString(data.created_at),
          };
        })
        .sort((a, b) => {
          const dateOrder = b.workout_date.localeCompare(a.workout_date);
          if (dateOrder !== 0) {
            return dateOrder;
          }
          return (
            (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)
          );
        });
    } catch (fetchError) {
      error.value = `불러오기 실패: ${fetchError instanceof Error ? fetchError.message : String(fetchError)}`;
      logs.value = [];
    }
    isLoading.value = false;
  });

  const handleSubmit = $(async (event: SubmitEvent) => {
    event.preventDefault();
    if (!userId.value) {
      error.value = "로그인이 필요합니다.";
      return;
    }
    const trimmedTitle = title.value.trim();
    const trimmedContent = content.value.trim();
    if (!trimmedTitle || !trimmedContent) {
      error.value = "제목과 내용을 입력해 주세요.";
      return;
    }

    isSaving.value = true;
    error.value = null;
    try {
      const db = getFirestoreDb();
      await addDoc(collection(db, "workout_logs"), {
        author_id: userId.value,
        title: trimmedTitle,
        content: trimmedContent,
        workout_date: workoutDate.value,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
      title.value = "";
      content.value = "";
      await refreshLogs();
    } catch (insertError) {
      error.value = `저장 실패: ${insertError instanceof Error ? insertError.message : String(insertError)}`;
    }
    isSaving.value = false;
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ cleanup }) => {
    void refreshLogs();
    try {
      const auth = getFirebaseAuth();
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        userId.value = user?.uid ?? null;
      });
      cleanup(() => {
        unsubscribe();
      });
    } catch (authError) {
      console.warn("[auth] Firebase initialization skipped", authError);
    }
  });

  return (
    <section class="section">
      <div class="container">
        <div class="border-base-content/20 bg-base-100 rounded-lg border p-8 md:p-10">
          <h1>운동일지</h1>
          <p class="text-base-content/70 mt-3">
            운동 기록을 저장하고, 최근 활동을 한눈에 모아봅니다.
          </p>
        </div>

        <div class="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div class="border-base-content/20 bg-base-100 rounded-lg border p-6 md:p-8">
            <div class="flex items-center justify-between">
              <h2 class="text-xl">최근 기록</h2>
              <span class="font-secondary text-base-content/40 text-xs tracking-[0.3em] uppercase">
                {logs.value.length} 기록
              </span>
            </div>
            {error.value ? (
              <p class="text-error mt-4 text-sm">{error.value}</p>
            ) : null}
            {isLoading.value ? (
              <p class="text-base-content/60 mt-6 text-sm">
                데이터를 불러오는 중입니다.
              </p>
            ) : logs.value.length === 0 ? (
              <p class="text-base-content/60 mt-6 text-sm">
                아직 기록이 없습니다. 오른쪽에서 첫 기록을 남겨보세요.
              </p>
            ) : (
              <div class="mt-6 grid gap-6">
                {logs.value.map((log) => (
                  <article
                    key={log.id}
                    class="border-base-content/10 border-t pt-4 first:border-t-0 first:pt-0"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <h3 class="text-lg">{log.title}</h3>
                      <span class="font-secondary text-base-content/50 text-xs tracking-[0.2em] uppercase">
                        {log.workout_date}
                      </span>
                    </div>
                    <p class="text-base-content/70 mt-2 text-sm whitespace-pre-line">
                      {log.content}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>

          {userId.value ? (
            <form
              class="border-base-content/20 bg-base-100 rounded-lg border p-6 md:p-8"
              preventdefault:submit
              onSubmit$={handleSubmit}
            >
              <h2 class="text-xl">새 기록</h2>
              <p class="text-base-content/60 mt-2 text-sm">
                로그인한 계정으로 저장됩니다.
              </p>

              <div class="mt-6 grid gap-4">
                <label class="text-base-content text-sm font-semibold">
                  날짜
                  <input
                    class="border-base-content/20 bg-base-100 text-base-content mt-2 w-full rounded-md border px-3 py-2 text-sm"
                    type="date"
                    value={workoutDate.value}
                    onInput$={$((event) => {
                      workoutDate.value = (
                        event.target as HTMLInputElement
                      ).value;
                    })}
                    required
                  />
                </label>
                <label class="text-base-content text-sm font-semibold">
                  제목
                  <input
                    class="border-base-content/20 bg-base-100 text-base-content mt-2 w-full rounded-md border px-3 py-2 text-sm"
                    type="text"
                    value={title.value}
                    onInput$={$((event) => {
                      title.value = (event.target as HTMLInputElement).value;
                    })}
                    placeholder="오늘 한 운동"
                    required
                  />
                </label>
                <label class="text-base-content text-sm font-semibold">
                  내용
                  <textarea
                    class="border-base-content/20 bg-base-100 text-base-content mt-2 min-h-[160px] w-full rounded-md border px-3 py-2 text-sm"
                    value={content.value}
                    onInput$={$((event) => {
                      content.value = (
                        event.target as HTMLTextAreaElement
                      ).value;
                    })}
                    placeholder="운동 종류, 세트, 느낌 등을 적어주세요."
                    required
                  />
                </label>
              </div>

              <button
                type="submit"
                class="btn-primary mt-6 w-full disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isSaving.value}
              >
                {isSaving.value ? "저장 중..." : "운동일지 저장"}
              </button>
            </form>
          ) : (
            <div class="border-base-content/20 bg-base-100 rounded-lg border p-6 md:p-8">
              <h2 class="text-xl">로그인이 필요합니다</h2>
              <p class="text-base-content/60 mt-2 text-sm">
                운동일지 작성은 로그인한 사용자에게만 보여집니다.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
});

export const head: DocumentHead = {
  title: "운동일지 - 윤석호의 블로그",
  meta: [
    {
      name: "description",
      content: "윤석호의 블로그 운동일지 모음",
    },
  ],
};
