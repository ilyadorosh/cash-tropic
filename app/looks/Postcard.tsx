"use client";

import { useEffect, useRef, useState } from "react";
import { drawPostcard } from "./card";
import styles from "./postcard.module.scss";

export interface Shot {
  picture: HTMLCanvasElement;
  top: string;
  bottom: string;
}

/** Change the words, then send the picture to somebody. */
export default function Postcard({
  shot,
  onClose,
}: {
  shot: Shot;
  onClose(): void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLCanvasElement>(null);
  const [top, setTop] = useState(shot.top);
  const [bottom, setBottom] = useState(shot.bottom);
  const [note, setNote] = useState("");
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    const dialog = box.current!;
    if (!dialog.open) dialog.showModal();
    const probe = new File([], "card.png", { type: "image/png" });
    setCanShare(Boolean(navigator.canShare?.({ files: [probe] })));
  }, []);
  useEffect(() => {
    drawPostcard(card.current!, shot.picture, top, bottom);
  }, [shot, top, bottom]);

  const file = () =>
    new Promise<File>((done, fail) =>
      card.current!.toBlob(
        (b) =>
          b
            ? done(new File([b], "postcard.png", { type: "image/png" }))
            : fail(new Error("empty")),
        "image/png",
      ),
    );
  const save = async () => {
    try {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await file());
      link.download = "postcard.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      setNote("Saved to your downloads.");
    } catch {
      setNote("Couldn't save the picture. Try again.");
    }
  };
  const share = async () => {
    try {
      await navigator.share({ files: [await file()] });
    } catch (e) {
      // Closing the share sheet is not a failure.
      if ((e as Error).name !== "AbortError") await save();
    }
  };

  return (
    <dialog
      ref={box}
      className={`ui ${styles.box}`}
      aria-label="Postcard"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <div className={`ui-win ${styles.sheet}`}>
        <canvas ref={card} role="img" aria-label={`${top} ${bottom}`} />
        <div className={styles.side}>
          <label>
            On top
            <textarea
              rows={2}
              maxLength={140}
              value={top}
              onChange={(e) => setTop(e.target.value)}
            />
          </label>
          <label>
            Below
            <textarea
              rows={3}
              maxLength={220}
              value={bottom}
              onChange={(e) => setBottom(e.target.value)}
            />
          </label>
          <div className={styles.go}>
            {canShare && (
              <button type="button" className="ui-btn ui-go" onClick={share}>
                Share
              </button>
            )}
            <button
              type="button"
              className={`ui-btn ${canShare ? "" : "ui-go"}`}
              onClick={save}
            >
              Save
            </button>
            <button type="button" className="ui-btn" onClick={onClose}>
              Close
            </button>
          </div>
          <p role="status">{note}</p>
        </div>
      </div>
    </dialog>
  );
}
