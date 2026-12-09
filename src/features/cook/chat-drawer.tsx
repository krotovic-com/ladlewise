"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { MaskIcon } from "@/components/ui/mask-icon";
import { uploadPhoto } from "@/features/inventory/camera";
import { prepareFile } from "@/features/inventory/photo-image";
import { askCookAction } from "./actions";
import type { Where } from "./server/chat";
import type { ChatEntry } from "./server/cook";
import type { CookStrings } from "./strings";

type Strings = CookStrings["chat"];

/** The AI chat drawer in cook mode (Figma 16). */
/**
 * The cook-mode AI chat: a bottom sheet on phones, or (with `panel`) a
 * side panel next to the step on tablets and desktops.
 */
export function ChatDrawer({
  open,
  panel = false,
  onClose,
  sessionId,
  initial,
  where,
  whereLabel,
  recipeTitle,
  strings,
}: {
  open: boolean;
  panel?: boolean;
  onClose: () => void;
  sessionId: string;
  initial: ChatEntry[];
  where: Where;
  whereLabel: string;
  recipeTitle: string;
  strings: Strings;
}) {
  const [messages, setMessages] = useState(initial);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState<{ text: string; photo: boolean } | null>(
    null,
  );
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null);
  const [error, setError] = useState<keyof Strings | null>(null);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, asked, open]);

  function send() {
    const text = question.trim();
    if ((!text && !photo) || pending) return;
    setError(null);
    setAsked({ text, photo: photo != null });
    setQuestion("");
    const uploadId = photo?.id ?? null;
    setPhoto(null);
    startTransition(async () => {
      try {
        const result = await askCookAction(sessionId, text, uploadId, where);
        if (result.ok) setMessages(result.messages);
        else setError(result.reason);
      } catch {
        setError("failed");
      }
      setAsked(null);
    });
  }

  async function attach(file: File) {
    setError(null);
    try {
      const blob = await prepareFile(file);
      const id = await uploadPhoto(blob, "cook_chat");
      setPhoto({ id, url: URL.createObjectURL(blob) });
    } catch {
      setError("failed");
    }
  }

  const content = (
    <div
      className={
        panel
          ? "flex min-h-0 w-full flex-1 flex-col"
          : "-mt-2 flex h-[min(640px,80dvh)] w-full flex-col"
      }
    >
      <div className="border-line -mx-5 flex items-center gap-2.5 border-b px-5 pb-3">
        <span className="bg-turmeric flex size-9 items-center justify-center rounded-xl">
          <MaskIcon name="sparkle" size={18} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="font-display text-[15px] leading-5 font-semibold">
            {strings.title}
          </h2>
          <p className="text-caption text-ink-muted font-medium">
            {whereLabel.replace("{recipe}", recipeTitle)}
          </p>
        </div>
        <button
          type="button"
          aria-label={strings.close}
          onClick={onClose}
          className="bg-cream flex rounded-full p-2"
        >
          <MaskIcon name={panel ? "x" : "down"} size={18} />
        </button>
      </div>

      <div
        role="log"
        aria-live="polite"
        className="-mx-1 flex flex-1 flex-col gap-2.5 overflow-y-auto px-1 py-3.5"
      >
        {messages.length === 0 && !asked && (
          <p className="text-small text-ink-muted">{strings.empty}</p>
        )}
        {messages.map((m) => (
          <Bubble key={m.id} role={m.role} photo={m.hasPhoto} strings={strings}>
            {m.content}
          </Bubble>
        ))}
        {asked && (
          <>
            <Bubble role="user" photo={asked.photo} strings={strings}>
              {asked.text}
            </Bubble>
            <Bubble role="assistant" photo={false} strings={strings}>
              {strings.thinking}
            </Bubble>
          </>
        )}
        {error && (
          <p role="alert" className="text-small text-tomato">
            {strings[error]}
          </p>
        )}
        <div ref={endRef} />
      </div>

      {photo && (
        <div className="flex items-center gap-2 pb-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local blob preview */}
          <img
            src={photo.url}
            alt={strings.photoAttached}
            className="size-12 rounded-lg object-cover"
          />
          <button
            type="button"
            onClick={() => setPhoto(null)}
            aria-label={strings.removePhoto}
            className="bg-cream flex rounded-full p-1.5"
          >
            <MaskIcon name="x" size={14} />
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="border-line -mx-5 flex items-center gap-2.5 border-t px-4 pt-2.5"
      >
        <button
          type="button"
          aria-label={strings.photo}
          onClick={() => fileRef.current?.click()}
          disabled={pending}
          className="bg-cream flex rounded-full p-2.5"
        >
          <MaskIcon name="camera" size={20} />
        </button>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          aria-label={strings.placeholder}
          placeholder={strings.placeholder}
          maxLength={500}
          enterKeyHint="send"
          className="text-small border-line placeholder:text-ink-muted min-w-0 flex-1 rounded-full border px-3.5 py-[11px] outline-none"
        />
        <button
          type="submit"
          aria-label={strings.send}
          disabled={pending || (!question.trim() && !photo)}
          className="bg-basil flex rounded-full p-2.5 text-white disabled:opacity-50"
        >
          <MaskIcon name="send" size={18} />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          data-testid="chat-photo-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void attach(file);
          }}
        />
      </form>
    </div>
  );

  if (panel) {
    return open ? (
      <aside
        aria-label={strings.title}
        className="border-line sticky top-0 flex h-dvh w-[360px] shrink-0 flex-col border-l bg-white px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-[max(20px,env(safe-area-inset-bottom))] xl:w-[420px]"
      >
        {content}
      </aside>
    ) : null;
  }
  return (
    <BottomSheet open={open} onClose={onClose} label={strings.title}>
      {content}
    </BottomSheet>
  );
}

function Bubble({
  role,
  photo,
  strings,
  children,
}: {
  role: "user" | "assistant";
  photo: boolean;
  strings: Strings;
  children: React.ReactNode;
}) {
  const user = role === "user";
  return (
    <div className={`flex ${user ? "justify-end" : ""}`}>
      <div
        className={`text-small flex max-w-[270px] flex-col gap-2 px-3.5 py-2.5 ${
          user
            ? "bg-basil rounded-[18px_18px_6px_18px] text-white"
            : "bg-cream rounded-[18px_18px_18px_6px]"
        }`}
      >
        {photo && (
          <span className="flex h-[110px] items-center justify-center rounded-xl bg-gradient-to-r from-[#e9c98f] to-[#b7793a]">
            <MaskIcon name="image" size={28} />
            <span className="sr-only">{strings.photoLabel}</span>
          </span>
        )}
        {children && <span className="whitespace-pre-wrap">{children}</span>}
      </div>
    </div>
  );
}
