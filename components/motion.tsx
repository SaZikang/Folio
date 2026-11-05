"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type ComponentPropsWithoutRef,
} from "react";
import { ChartNoAxesCombined } from "lucide-react";

type StartupPhase = "intro" | "docking" | "shell" | "content" | "done";
const StartupContext = createContext({
  entered: true,
  setReady: (_ready: boolean) => {},
});
export const useStartup = () => useContext(StartupContext);

/** One shared-element entrance, separate from routine page navigation. */
export function Startup({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false),
    [phase, setPhase] = useState<StartupPhase>("intro");
  const root = useRef<HTMLDivElement>(null),
    flight = useRef<HTMLDivElement>(null),
    started = useRef<number | null>(null),
    completed = useRef(false);
  const entered = phase === "content" || phase === "done";
  const value = useMemo(() => ({ entered, setReady }), [entered]);

  useEffect(() => {
    started.current = performance.now();
    const logo = flight.current,
      mark = logo?.querySelector<HTMLElement>(".brand-mark");
    if (logo && mark)
      logo.style.setProperty(
        "--mark-travel",
        `${(logo.offsetWidth - mark.offsetWidth) / 2}px`,
      );
  }, []);
  useEffect(() => {
    if (!ready || completed.current) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const controller = new AbortController();
    const animations: Animation[] = [];
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      completed.current = true;
      controller.abort();
      animations.forEach((animation) => animation.cancel());
      setPhase("done");
    };
    const pause = (duration: number) =>
      new Promise<void>((resolve, reject) => {
        const abort = () => {
          clearTimeout(timer);
          reject(new DOMException("Entrance interrupted", "AbortError"));
        };
        const timer = setTimeout(() => {
          controller.signal.removeEventListener("abort", abort);
          resolve();
        }, duration);
        controller.signal.addEventListener("abort", abort, { once: true });
        if (controller.signal.aborted) abort();
      });
    const visibility = () => {
      if (document.hidden) finish();
    };
    // Resize or a new motion preference ends the flourish at the real layout.
    window.addEventListener("resize", finish);
    document.addEventListener("visibilitychange", visibility);
    reduced.addEventListener("change", finish);
    async function play() {
      if (reduced.matches || document.hidden) {
        finish();
        return;
      }
      try {
        await pause(
          Math.max(
            0,
            1200 - (performance.now() - (started.current ?? performance.now())),
          ),
        );
        const logo = flight.current;
        const target = Array.from(
          root.current?.querySelectorAll<HTMLElement>(
            ".sidebar .brand-mark, .topbar .mobile-brand .brand-mark",
          ) ?? [],
        ).find((element) => element.getBoundingClientRect().width > 0);
        // Signed-out/mobile-auth screens have no navigation destination.
        if (!logo || !target || typeof logo.animate !== "function") {
          setPhase("content");
          await pause(600);
          finish();
          return;
        }
        const mark = logo.querySelector<HTMLElement>(".brand-mark")!;
        const word = logo.querySelector<HTMLElement>(".brand-flight-word")!;
        const from = mark.getBoundingClientRect(),
          to = target.getBoundingClientRect();
        const startScale = from.width / mark.offsetWidth,
          endScale = to.width / mark.offsetWidth;
        const centerX = window.innerWidth / 2,
          centerY = window.innerHeight / 2;
        const dx =
          to.left +
          to.width / 2 -
          centerX -
          ((from.left + from.width / 2 - centerX) / startScale) * endScale;
        const dy =
          to.top +
          to.height / 2 -
          centerY -
          ((from.top + from.height / 2 - centerY) / startScale) * endScale;
        const transform = (x: number, y: number, scale: number) =>
          `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${scale})`;
        const sidebar = target.closest<HTMLElement>(".sidebar");
        if (sidebar) {
          const rail = sidebar.getBoundingClientRect();
          root.current?.style.setProperty(
            "--rail-seed",
            `${to.top - rail.top - 8}px ${rail.right - to.right - 8}px ${rail.bottom - to.bottom - 8}px ${to.left - rail.left - 8}px`,
          );
        }
        const targetWord = target.nextElementSibling;
        if (targetWord && getComputedStyle(targetWord).display === "none")
          word.style.opacity = "0";
        setPhase("docking");
        const animation = logo.animate(
          [
            { transform: transform(0, 0, startScale), offset: 0 },
            {
              transform: transform(
                dx * 0.58,
                dy * 0.74,
                startScale + (endScale - startScale) * 0.6,
              ),
              offset: 0.55,
            },
            { transform: transform(dx, dy, endScale), offset: 1 },
          ],
          {
            duration: 760,
            easing: "cubic-bezier(0.65, 0, 0.25, 1)",
            fill: "forwards",
          },
        );
        animations.push(animation);
        await animation.finished;
        if (controller.signal.aborted) return;
        setPhase("shell");
        await pause(540);
        setPhase("content");
        await pause(1480);
        finish();
      } catch {
        if (!controller.signal.aborted) finish();
      }
    }
    void play();
    return () => {
      finished = true;
      controller.abort();
      animations.forEach((animation) => animation.cancel());
      window.removeEventListener("resize", finish);
      document.removeEventListener("visibilitychange", visibility);
      reduced.removeEventListener("change", finish);
    };
  }, [ready]);
  return (
    <StartupContext.Provider value={value}>
      <div
        ref={root}
        className="startup-content"
        data-startup={phase}
        inert={!entered}
      >
        {children}
      </div>
      {phase !== "done" && <BrandIntro phase={phase} flightRef={flight} />}
    </StartupContext.Provider>
  );
}

function BrandIntro({
  phase,
  flightRef,
}: {
  phase: StartupPhase;
  flightRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      className="brand-intro"
      data-phase={phase}
      role="status"
      aria-label="Loading your Folio workspace"
      aria-hidden={phase === "content"}
    >
      <div className="brand-intro-backdrop" />
      <div ref={flightRef} className="brand brand-flight" aria-hidden="true">
        <span className="brand-intro-capsule" />
        <span className="brand-mark">
          <ChartNoAxesCombined size={24} />
        </span>
        <span className="brand-flight-word">
          folio<span className="brand-dot">.</span>
        </span>
      </div>
    </div>
  );
}

const CARD_SELECTOR = ".panel, .metrics, .onboarding, .report-preview";
const CARD_REVEAL_EVENT = "folio-card-reveal";

/** Observe cards once per page; no scroll listeners or changes to layout. */
export function MotionMain({
  children,
  ...props
}: ComponentPropsWithoutRef<"main">) {
  const { entered } = useStartup();
  const rootRef = useRef<HTMLElement>(null),
    enteredRef = useRef(entered),
    manager = useRef<{ scan: () => void } | null>(null);
  enteredRef.current = entered;
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const cards = new Set<HTMLElement>();
    const reveal = (card: HTMLElement, delay = 0, animate = true) => {
      observer?.unobserve(card);
      card.style.setProperty("--card-delay", `${delay}ms`);
      card.dataset.revealAt = String(performance.now() + delay);
      card.dataset.cardReveal = animate ? "visible" : "settled";
      card.dispatchEvent(new Event(CARD_REVEAL_EVENT));
    };
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              const visible = entries.filter(
                (entry) =>
                  entry.isIntersecting &&
                  (entry.target as HTMLElement).dataset.cardReveal ===
                    "pending",
              );
              visible.sort((a, b) =>
                a.target.compareDocumentPosition(b.target) &
                Node.DOCUMENT_POSITION_FOLLOWING
                  ? -1
                  : 1,
              );
              const opening = root.closest('[data-startup="content"]') !== null;
              visible.forEach((entry, index) =>
                reveal(
                  entry.target as HTMLElement,
                  (opening ? 500 : 0) + Math.min(index, 3) * 65,
                  !media.matches,
                ),
              );
            },
            { threshold: 0, rootMargin: "0px 0px -18px 0px" },
          );
    const scan = () => {
      for (const card of cards) {
        if (!root.contains(card)) {
          observer?.unobserve(card);
          cards.delete(card);
        }
      }
      root.querySelectorAll<HTMLElement>(CARD_SELECTOR).forEach((card) => {
        // A nested panel moves with its containing card, rather than twice.
        if (card.parentElement?.closest(CARD_SELECTOR)) return;
        if (!cards.has(card)) {
          cards.add(card);
          card.dataset.cardReveal =
            observer && !media.matches ? "pending" : "settled";
        }
        if (enteredRef.current && card.dataset.cardReveal === "pending")
          observer?.observe(card);
      });
    };
    const settle = (event: AnimationEvent) => {
      if (
        event.animationName === "folio-card-arrive" &&
        event.target instanceof HTMLElement
      )
        event.target.dataset.cardReveal = "settled";
    };
    const focus = (event: FocusEvent) => {
      const card =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("[data-card-reveal]")
          : null;
      if (card && card.dataset.cardReveal !== "settled") reveal(card, 0, false);
    };
    const preference = () => {
      if (media.matches) cards.forEach((card) => reveal(card, 0, false));
      else scan();
    };
    root.addEventListener("animationend", settle);
    root.addEventListener("focusin", focus);
    media.addEventListener("change", preference);
    manager.current = { scan };
    scan();
    return () => {
      observer?.disconnect();
      root.removeEventListener("animationend", settle);
      root.removeEventListener("focusin", focus);
      media.removeEventListener("change", preference);
      cards.forEach((card) => {
        delete card.dataset.cardReveal;
        delete card.dataset.revealAt;
        card.style.removeProperty("--card-delay");
      });
      manager.current = null;
    };
  }, []);
  // React data updates can add cards. Already revealed cards are left alone.
  useLayoutEffect(() => {
    manager.current?.scan();
  });
  return (
    <main ref={rootRef} {...props}>
      {children}
    </main>
  );
}

/** Mount chart drawing when its card is revealed, never behind the logo intro. */
export function useChartEntrance() {
  const { entered } = useStartup();
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false),
    [motion, setMotion] = useState(false);
  useEffect(() => {
    if (!entered || !ref.current) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const host = ref.current,
      card = host.closest<HTMLElement>("[data-card-reveal]");
    let timer: ReturnType<typeof setTimeout> | undefined;
    let started = false,
      observer: IntersectionObserver | undefined;
    const start = () => {
      if (started) return;
      if (card && card.dataset.cardReveal === "pending") return;
      started = true;
      observer?.disconnect();
      const delay = media.matches
        ? 0
        : Math.max(
            0,
            Number(card?.dataset.revealAt || performance.now()) +
              160 -
              performance.now(),
          );
      timer = setTimeout(() => setVisible(true), delay);
    };
    const preference = () => {
      setMotion(!media.matches);
      if (media.matches) {
        clearTimeout(timer);
        started = true;
        setVisible(true);
        observer?.disconnect();
      }
    };
    preference();
    if (!media.matches) {
      if (card) {
        card.addEventListener(CARD_REVEAL_EVENT, start);
        start();
      } else if (typeof IntersectionObserver !== "undefined") {
        observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) start();
          },
          { threshold: 0, rootMargin: "0px 0px -18px 0px" },
        );
        observer.observe(host);
      } else start();
    }
    media.addEventListener("change", preference);
    return () => {
      clearTimeout(timer);
      observer?.disconnect();
      card?.removeEventListener(CARD_REVEAL_EVENT, start);
      media.removeEventListener("change", preference);
    };
  }, [entered]);
  return { ref, visible, motion };
}

export type SubmissionPhase = "idle" | "loading" | "success";
const wait = (duration: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, duration));
/** Only call succeed after the real persistence promise resolves successfully. */
export function useSubmissionMotion() {
  const [phase, setPhase] = useState<SubmissionPhase>("idle");
  const alive = useRef(true),
    started = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return {
    phase,
    begin() {
      started.current = performance.now();
      setPhase("loading");
    },
    reset() {
      if (alive.current) setPhase("idle");
    },
    async succeed() {
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      await wait(
        Math.max(
          0,
          (reduced ? 0 : 220) - (performance.now() - started.current),
        ),
      );
      if (!alive.current) return false;
      setPhase("success");
      await wait(600);
      return alive.current;
    },
  };
}

/** Reusable, inline submission state: a moving ring resolves into a drawn check. */
export function TaskFeedback({
  phase,
  loading = "Saving your entry",
  success = "Entry saved",
}: {
  phase: SubmissionPhase;
  loading?: string;
  success?: string;
}) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const update = () => setPaused(document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase !== "idle")
      ref.current?.closest("dialog")?.scrollTo({ top: 0, behavior: "auto" });
  }, [phase]);
  if (phase === "idle") return null;
  const done = phase === "success";
  return (
    <div
      ref={ref}
      className="task-feedback"
      data-state={phase}
      data-paused={paused}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-busy={!done}
    >
      <div className="task-visual" aria-hidden="true">
        <svg viewBox="0 0 120 120" fill="none">
          <circle
            className="task-track"
            cx="60"
            cy="60"
            r="42"
            strokeWidth="3"
          />
          <g className="task-loading-rings">
            <circle
              className="task-spinner"
              cx="60"
              cy="60"
              r="42"
              pathLength="1"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle
              className="task-spinner-inner"
              cx="60"
              cy="60"
              r="32"
              pathLength="1"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
          <g className="task-index">
            <circle cx="60" cy="10" r="3" fill="#356ae6" />
            <circle cx="110" cy="60" r="3" fill="#8754be" />
            <circle cx="60" cy="110" r="3" fill="#a46b0a" />
            <circle cx="10" cy="60" r="3" fill="#167d57" />
          </g>
          <circle className="task-center" cx="60" cy="60" r="23" />
          <circle
            className="task-complete-ring"
            cx="60"
            cy="60"
            r="42"
            pathLength="1"
            strokeWidth="3"
          />
          <path
            className="task-check"
            d="m44 60 11 11 23-24"
            pathLength="1"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g className="task-pending-mark">
            <path
              d="M51 67V57m9 10V48m9 19v-8"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        </svg>
      </div>
      <h3>{done ? success : loading}</h3>
      <p>
        {done
          ? "Saved to your account."
          : "A moment to bring everything together."}
      </p>
      <div className="task-state-line" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
