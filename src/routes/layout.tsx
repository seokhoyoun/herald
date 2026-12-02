import { $, component$, useSignal, useVisibleTask$ } from "@builder.io/qwik";
import { Slot } from "@builder.io/qwik";
import { Link } from "@builder.io/qwik-city";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from "firebase/auth";
import {
  collection,
  doc,
  getAggregateFromServer,
  getDoc,
  runTransaction,
  serverTimestamp,
  sum,
} from "firebase/firestore";
import { getFirebaseAuth, getFirestoreDb } from "../lib/firebase";
import { EyeIcon, PaletteIcon, UsersIcon } from "lucide-qwik";

const themes = ["light", "night"];
const darkThemes = ["night"];
const dailyViewStorageKey = "blog_daily_view_counted_kst_date";

const toKstDate = () => {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
};

export default component$(() => {
  const theme = useSignal<string>("night");
  const userEmail = useSignal<string | null>(null);
  const authError = useSignal<string | null>(null);
  const dailyViewCount = useSignal<number | null>(null);
  const totalViewCount = useSignal<number | null>(null);
  const baseUrl = import.meta.env.BASE_URL;

  const applyTheme = $((value: string) => {
    if (typeof document === "undefined") {
      return;
    }
    try {
      localStorage.setItem("theme", value);
    } catch {
      // ignore
    }
    document.documentElement.dataset.theme = value;
    document.documentElement.classList.toggle(
      "dark",
      darkThemes.includes(value),
    );
  });

  const setTheme = $((value: string) => {
    theme.value = value;
    applyTheme(value);
  });
  const toggleTheme = $(() => {
    setTheme(theme.value === "night" ? "light" : "night");
  });
  const signIn = $(async () => {
    authError.value = null;
    try {
      const auth = getFirebaseAuth();
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String(error.code)
          : "";
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request"
      ) {
        return;
      }
      console.warn("[auth] Google sign-in error", error);
      authError.value =
        error instanceof Error ? error.message : "OAuth sign-in failed.";
    }
  });
  const signOut = $(async () => {
    authError.value = null;
    try {
      const auth = getFirebaseAuth();
      await firebaseSignOut(auth);
    } catch (error) {
      console.warn("[auth] sign-out error", error);
      authError.value =
        error instanceof Error ? error.message : "Sign-out failed.";
    }
  });
  const syncTotalViewCount = $(async () => {
    try {
      const db = getFirestoreDb();
      const snapshot = await getAggregateFromServer(
        collection(db, "blog_daily_views"),
        { total: sum("view_count") },
      );
      const total = snapshot.data().total;
      totalViewCount.value = Number.isFinite(total) ? total : 0;
    } catch (error) {
      console.warn("[analytics] blog_daily_views aggregate error", error);
    }
  });

  const syncDailyViewCount = $(async (viewDate: string) => {
    try {
      const db = getFirestoreDb();
      const snapshot = await getDoc(doc(db, "blog_daily_views", viewDate));
      if (!snapshot.exists()) {
        dailyViewCount.value = 0;
        return;
      }
      const raw = snapshot.data().view_count;
      const count = typeof raw === "number" ? raw : Number(raw);
      dailyViewCount.value = Number.isFinite(count) ? count : null;
    } catch (error) {
      console.warn("[analytics] blog_daily_views daily select error", error);
    }
  });

  const trackDailyView = $(async () => {
    const viewDate = toKstDate();
    let countedDate: string | null = null;
    try {
      countedDate = localStorage.getItem(dailyViewStorageKey);
    } catch {
      // ignore
    }
    if (countedDate === viewDate) {
      await syncDailyViewCount(viewDate);
      await syncTotalViewCount();
      return;
    }
    try {
      const db = getFirestoreDb();
      const viewRef = doc(db, "blog_daily_views", viewDate);
      const nextCount = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(viewRef);
        if (snapshot.exists()) {
          const current = Number(snapshot.data().view_count ?? 0);
          const updated = Number.isFinite(current) ? current + 1 : 1;
          transaction.update(viewRef, {
            view_date: viewDate,
            view_count: updated,
            updated_at: serverTimestamp(),
          });
          return updated;
        }
        transaction.set(viewRef, {
          view_date: viewDate,
          view_count: 1,
          updated_at: serverTimestamp(),
        });
        return 1;
      });
      dailyViewCount.value = nextCount;
      try {
        localStorage.setItem(dailyViewStorageKey, viewDate);
      } catch {
        // ignore
      }
      await syncTotalViewCount();
    } catch (error) {
      console.warn("[analytics] increment_blog_daily_view error", error);
    }
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(() => {
    const current = document.documentElement.dataset.theme;
    if (current && themes.includes(current)) {
      theme.value = current;
    }
    applyTheme(theme.value);
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ cleanup }) => {
    try {
      const auth = getFirebaseAuth();
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        userEmail.value = user?.email ?? null;
        if (user) {
          authError.value = null;
        }
      });
      cleanup(() => {
        unsubscribe();
      });
    } catch (error) {
      console.warn("[auth] Firebase initialization skipped", error);
    }
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(() => {
    void trackDailyView();
  });

  return (
    <div class="min-h-screen">
      <header class="header">
        <nav class="navbar container">
          <div class="flex items-center gap-4">
            <Link class="navbar-brand" href={baseUrl}>
              stone2on
            </Link>
            <span class="eyebrow">IT Developer / Automation / AI </span>
          </div>
          <div class="flex flex-wrap items-center gap-4">
            <ul class="navbar-nav">
              <li>
                <Link class="nav-link" href={baseUrl}>
                  Home
                </Link>
              </li>
              <li>
                <Link class="nav-link" href={`${baseUrl}essays`}>
                  Essays
                </Link>
              </li>
              <li>
                <Link class="nav-link" href={`${baseUrl}notes`}>
                  Notes
                </Link>
              </li>
              <li>
                <Link class="nav-link" href={`${baseUrl}workouts`}>
                  Workouts
                </Link>
              </li>
              <li>
                <Link class="nav-link" href={`${baseUrl}about`}>
                  About
                </Link>
              </li>
            </ul>
            <div class="border-base-content/20 text-base-content/70 order-last flex w-full items-center justify-center gap-2 rounded-full border px-3 py-1 text-xs sm:order-none sm:w-auto">
              <span class="inline-flex items-center gap-1 whitespace-nowrap">
                <EyeIcon class="h-3.5 w-3.5" />
                <span class="hidden md:inline">오늘 방문자 수</span>
                <span class="md:hidden">오늘</span>
                <span class="tabular-nums">
                  {dailyViewCount.value === null
                    ? "-"
                    : `${dailyViewCount.value.toLocaleString("ko-KR")}명`}
                </span>
              </span>
              <span class="text-base-content/40">/</span>
              <span class="inline-flex items-center gap-1 whitespace-nowrap">
                <UsersIcon class="h-3.5 w-3.5" />
                <span class="hidden md:inline">전체 방문자 수</span>
                <span class="md:hidden">전체</span>
                <span class="tabular-nums">
                  {totalViewCount.value === null
                    ? "-"
                    : `${totalViewCount.value.toLocaleString("ko-KR")}명`}
                </span>
              </span>
            </div>
            <div class="auth">
              {userEmail.value ? (
                <button type="button" class="auth-button" onClick$={signOut}>
                  <span class="auth-label">
                    {(userEmail.value ?? "").split("@")[0]}
                  </span>
                  Logout
                </button>
              ) : (
                <>
                  <button type="button" class="auth-button" onClick$={signIn}>
                    Sign In
                  </button>
                  {authError.value ? (
                    <span class="text-xs text-red-500">{authError.value}</span>
                  ) : null}
                </>
              )}
            </div>
            <button
              type="button"
              class="theme-select"
              aria-pressed={theme.value === "night"}
              onClick$={toggleTheme}
            >
              <PaletteIcon class="h-4 w-4" />
              <span class="font-secondary text-base-content/50 text-xs">
                Theme
              </span>
              <span class="text-xs font-semibold tracking-[0.2em] uppercase">
                {themes.find((item) => item === theme.value) ?? "night"}
              </span>
            </button>
          </div>
        </nav>
      </header>

      <main>
        <Slot />
      </main>

      <footer class="section">
        <div class="border-base-content/20 container flex flex-wrap items-center justify-between gap-6 border-t pt-10">
          <div>
            <p class="text-base-content text-lg font-semibold">stone2on</p>
            <p class="text-base-content/50 text-sm">
              윤석호의 개발 블로그입니다.
            </p>
          </div>
          <div class="font-secondary flex gap-4 text-sm">
            <a class="hover:text-primary" href="#">
              문의
            </a>
            <a class="hover:text-primary" href="#">
              뉴스레터
            </a>
            <a class="hover:text-primary" href="https://github.com/seokhoyoun">
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
});
