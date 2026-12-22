import { batch, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { createStore, reconcile } from "solid-js/store";
import type { Position } from "../types.js";
import { areArraysShallowEqual } from "../utils/are-arrays-shallow-equal.js";
import { isElementConnected } from "../utils/is-element-connected.js";
import {
  AUTHOR_STORAGE_KEY,
  PAGE_CHECK_INTERVAL_MS,
  PENDING_THREAD_STORAGE_KEY,
  PENDING_THREAD_TIMEOUT_MS,
  POLL_INTERVAL_MS,
  RELATIVE_TIME_REFRESH_MS,
} from "./constants.js";
import {
  TAG_TEAM_GUEST_NAME,
  type TagTeamAnchor,
  type TagTeamComment,
  type TagTeamCommentAction,
  type TagTeamElement,
  type TagTeamSnapshot,
} from "./protocol.js";
import { fetchComments, postAction, postComment } from "./request-comments.js";
import { readStoredText, writeStoredText } from "./utils/browser-storage.js";
import { describeElement } from "./utils/describe-element.js";
import { findElementBySelector } from "./utils/find-element-by-selector.js";
import { getAnchorInElement } from "./utils/get-anchor-in-element.js";
import { getPageKey } from "./utils/get-page-key.js";
import { readStoredDrafts, writeStoredDrafts } from "./utils/stored-drafts.js";

export interface ComposerTarget {
  elements: Element[];
  anchor: TagTeamAnchor;
  descriptions: Promise<TagTeamElement[]>;
}

export interface LocatedComment {
  comment: TagTeamComment;
  element: Element;
}

const getCurrentPage = (): string =>
  `${window.location.pathname}${window.location.search}${window.location.hash}`;

export const createTagTeamState = () => {
  const [snapshot, setSnapshot] = createStore<TagTeamSnapshot>({ revision: 0, comments: [] });
  const [pageKey, setPageKey] = createSignal(getPageKey(getCurrentPage()));
  const [composerTarget, setComposerTarget] = createSignal<ComposerTarget | null>(null);
  const [openThreadNumber, setOpenThreadNumber] = createSignal<number | null>(null);
  const [isListOpen, setIsListOpen] = createSignal(false);
  const [isSelecting, setIsSelecting] = createSignal(false);
  const [author, setAuthor] = createSignal(readStoredText(() => localStorage, AUTHOR_STORAGE_KEY));
  const [drafts, setDrafts] = createStore(readStoredDrafts());
  const [now, setNow] = createSignal(Date.now());
  const [announcement, setAnnouncement] = createSignal("");
  const [locatedComments, setLocatedComments] = createSignal<LocatedComment[]>([], {
    equals: (previousComments, nextComments) =>
      areArraysShallowEqual(
        previousComments.flatMap(({ comment, element }) => [comment, element]),
        nextComments.flatMap(({ comment, element }) => [comment, element]),
      ),
  });

  // A comment opened from the list of another page, waiting for that page to
  // finish rendering.
  let pendingThreadNumber = Number(
    readStoredText(() => sessionStorage, PENDING_THREAD_STORAGE_KEY),
  );
  let pendingThreadDeadline = Date.now() + PENDING_THREAD_TIMEOUT_MS;

  const openComments = createMemo(() => snapshot.comments.filter((comment) => !comment.isResolved));
  const openThread = createMemo(() =>
    snapshot.comments.find((comment) => comment.number === openThreadNumber()),
  );
  const isOnThisPage = (comment: TagTeamComment): boolean => getPageKey(comment.page) === pageKey();

  const locateComments = (): void => {
    const previousElements = new Map(
      locatedComments().map(({ comment, element }) => [comment.number, element]),
    );
    const nextLocatedComments: LocatedComment[] = [];
    for (const comment of snapshot.comments) {
      const isShown =
        !comment.isResolved ||
        comment.number === openThreadNumber() ||
        comment.number === pendingThreadNumber;
      if (!isShown || !isOnThisPage(comment)) continue;
      const previousElement = previousElements.get(comment.number);
      const element = isElementConnected(previousElement)
        ? previousElement
        : findElementBySelector(comment.elements[0]?.selector ?? "");
      if (element) nextLocatedComments.push({ comment, element });
    }
    setLocatedComments(nextLocatedComments);
  };

  const closeCard = (): void => {
    batch(() => {
      setComposerTarget(null);
      setOpenThreadNumber(null);
      locateComments();
    });
  };

  const showThread = (number: number): void => {
    batch(() => {
      setComposerTarget(null);
      setIsListOpen(false);
      setOpenThreadNumber(number);
      locateComments();
    });
  };

  const revealThread = (number: number): void => {
    showThread(number);
    const element = locatedComments().find(({ comment }) => comment.number === number)?.element;
    element?.scrollIntoView({ behavior: "instant", block: "center", inline: "nearest" });
  };

  const openPendingThread = (): void => {
    if (!pendingThreadNumber) return;
    const comment = snapshot.comments.find(({ number }) => number === pendingThreadNumber);
    if (!comment || !isOnThisPage(comment)) return;
    const isLocated = locatedComments().some(
      ({ comment: { number } }) => number === comment.number,
    );
    if (!isLocated && Date.now() < pendingThreadDeadline) return;
    pendingThreadNumber = 0;
    writeStoredText(() => sessionStorage, PENDING_THREAD_STORAGE_KEY, "");
    revealThread(comment.number);
  };

  const checkPage = (): void => {
    setPageKey(getPageKey(getCurrentPage()));
    locateComments();
    openPendingThread();
  };

  const applyResponse = async (response: Promise<TagTeamSnapshot | null>): Promise<void> => {
    const nextSnapshot = await response;
    // A slow poll can land after a comment was posted. Applying it would make
    // the new comment vanish until the next one.
    if (!nextSnapshot || nextSnapshot.revision < snapshot.revision) return;
    batch(() => {
      setSnapshot("revision", nextSnapshot.revision);
      setSnapshot("comments", reconcile(nextSnapshot.comments, { key: "number" }));
    });
    checkPage();
  };

  const refresh = async (): Promise<void> => {
    try {
      await applyResponse(fetchComments(snapshot.revision));
    } catch {
      // Offline or the preview stopped; the next poll tries again.
    }
  };

  onMount(() => {
    let pollTimeoutId = 0;
    const poll = async (): Promise<void> => {
      if (!document.hidden) await refresh();
      pollTimeoutId = window.setTimeout(poll, POLL_INTERVAL_MS);
    };
    void poll();
    const handleVisibilityChange = (): void => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    const pageIntervalId = window.setInterval(checkPage, PAGE_CHECK_INTERVAL_MS);
    const clockIntervalId = window.setInterval(() => setNow(Date.now()), RELATIVE_TIME_REFRESH_MS);
    onCleanup(() => {
      window.clearTimeout(pollTimeoutId);
      window.clearInterval(pageIntervalId);
      window.clearInterval(clockIntervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    });
  });

  return {
    comments: () => snapshot.comments,
    openComments,
    locatedComments,
    composerTarget,
    openThread,
    isListOpen,
    isSelecting,
    author,
    now,
    announcement,
    isOnThisPage,
    closeCard,
    showThread,
    revealThread,
    setAuthor: (name: string): void => {
      setAuthor(name);
      writeStoredText(() => localStorage, AUTHOR_STORAGE_KEY, name);
    },
    setIsSelecting: (nextIsSelecting: boolean): void => {
      if (nextIsSelecting === isSelecting()) return;
      if (nextIsSelecting) {
        closeCard();
        setIsListOpen(false);
      }
      setIsSelecting(nextIsSelecting);
    },
    setIsListOpen: (isOpen: boolean): void => {
      if (isOpen) closeCard();
      setIsListOpen(isOpen);
    },
    getDraft: (key: string): string => drafts[key] ?? "",
    setDraft: (key: string, text: string): void => {
      setDrafts(key, text);
      writeStoredDrafts(drafts);
    },
    startComment: (elements: Element[], position: Position): void => {
      batch(() => {
        setIsListOpen(false);
        setOpenThreadNumber(null);
        setComposerTarget({
          elements,
          anchor: getAnchorInElement(elements[0], position),
          // Resolved while the person types: source maps can take a moment, and
          // the page may re-render before they finish.
          descriptions: Promise.all(elements.map(describeElement)),
        });
      });
    },
    submitComment: async (target: ComposerTarget, text: string): Promise<void> => {
      const elements = await target.descriptions;
      await applyResponse(
        postComment({
          author: author() || TAG_TEAM_GUEST_NAME,
          text,
          page: getCurrentPage(),
          elements,
          anchor: target.anchor,
          viewport: {
            width: window.innerWidth,
            height: window.innerHeight,
            isTouch: window.matchMedia("(pointer: coarse)").matches,
          },
        }),
      );
      setComposerTarget(null);
      setAnnouncement("Comment posted");
    },
    submitAction: async (
      number: number,
      action: TagTeamCommentAction,
      text = "",
    ): Promise<void> => {
      await applyResponse(
        postAction(number, action, { author: author() || TAG_TEAM_GUEST_NAME, text }),
      );
    },
    openOnNextPage: (number: number): void => {
      pendingThreadNumber = number;
      pendingThreadDeadline = Date.now() + PENDING_THREAD_TIMEOUT_MS;
      writeStoredText(() => sessionStorage, PENDING_THREAD_STORAGE_KEY, String(number));
    },
  };
};

export type TagTeamState = ReturnType<typeof createTagTeamState>;
