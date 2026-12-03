"use client";

import { useEffect, useRef, useState } from "react";
import { ACCESS_CODE_PREFIX } from "@/app/constant";
import { useAccessStore } from "@/app/store";
import { SearchService, usePromptStore } from "@/app/store/prompt";
import styles from "./style-prompt.module.scss";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

async function prepareImage(file: File): Promise<Blob> {
  if (file.size <= MAX_IMAGE_BYTES) return file;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Could not read this image."));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not resize this image.");
    let scale = Math.min(
      1,
      2048 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    for (let attempt = 0; attempt < 6; attempt++) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      if (blob && blob.size <= MAX_IMAGE_BYTES) return blob;
      scale *= 0.75;
    }
    throw new Error("Could not make this image small enough to analyze.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function StylePrompt({ onClose }: { onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [title, setTitle] = useState("Image style");
  const [prompt, setPrompt] = useState("");
  const [hasResult, setHasResult] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const addPrompt = usePromptStore((store) => store.add);

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => controller.current?.abort(), []);

  function chooseFile(next: File | undefined) {
    setError("");
    setSaved(false);
    setPrompt("");
    setHasResult(false);
    if (!next) {
      setFile(null);
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(next.type)) {
      setFile(null);
      setError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (next.size === 0 || next.size > MAX_SOURCE_BYTES) {
      setFile(null);
      setError("Choose a non-empty image no larger than 20 MB.");
      return;
    }
    setFile(next);
  }

  async function analyze() {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    setHasResult(false);
    const request = new AbortController();
    controller.current = request;
    const code = useAccessStore.getState().accessCode;
    try {
      const image = await prepareImage(file);
      if (request.signal.aborted) return;
      const form = new FormData();
      form.append("image", image, image === file ? file.name : "image.jpg");
      const response = await fetch("/api/style-prompt", {
        method: "POST",
        headers: code
          ? { Authorization: `Bearer ${ACCESS_CODE_PREFIX}${code}` }
          : {},
        body: form,
        signal: request.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Style analysis failed.");
      if (typeof data.prompt !== "string" || !data.prompt.trim()) {
        throw new Error("Style analysis returned an empty prompt.");
      }
      setPrompt(data.prompt);
      setHasResult(true);
    } catch (err) {
      if (!request.signal.aborted) {
        setError(err instanceof Error ? err.message : "Style analysis failed.");
      }
    } finally {
      if (!request.signal.aborted) setBusy(false);
      if (controller.current === request) controller.current = null;
    }
  }

  function save() {
    if (!title.trim() || !prompt.trim()) {
      setError("Add a title and prompt before saving.");
      return;
    }
    const id = addPrompt({
      id: "",
      title: title.trim(),
      content: prompt.trim(),
      createdAt: Date.now(),
    });
    const savedPrompt = usePromptStore.getState().get(id);
    if (savedPrompt && SearchService.ready) SearchService.add(savedPrompt);
    setError("");
    setSaved(true);
  }

  return (
    <div className={styles.studio}>
      <div className={styles.intro}>
        <div>
          <strong>Image → style prompt</strong>
          <p>Find the visual ingredients, then make the prompt your own.</p>
        </div>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <label className={styles.upload}>
        <span>{file ? "Choose another image" : "Choose an image"}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(event) => {
            chooseFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
      {preview && (
        // The preview is a local object URL, not a network image.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={styles.preview}
          src={preview}
          alt="Selected image preview"
        />
      )}
      <p className={styles.note}>
        JPEG, PNG or WebP, up to 20 MB. Large images are resized on your device.
        Analysis sends the image to Cerebras; only the prompt is saved in this
        browser.
      </p>
      <button
        className={styles.primary}
        type="button"
        onClick={analyze}
        disabled={!file || busy}
      >
        {busy ? "Analyzing…" : "Analyze style"}
      </button>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {hasResult && (
        <div className={styles.result}>
          <label>
            Prompt title
            <input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setSaved(false);
              }}
            />
          </label>
          <label>
            Style prompt
            <textarea
              rows={7}
              value={prompt}
              onChange={(event) => {
                setPrompt(event.target.value);
                setSaved(false);
              }}
            />
          </label>
          <button
            className={styles.primary}
            type="button"
            onClick={save}
            disabled={saved}
          >
            {saved ? "Saved to prompts ✓" : "Save prompt"}
          </button>
        </div>
      )}
    </div>
  );
}
