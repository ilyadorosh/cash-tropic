import { type ClipboardEvent, useState } from "react";
import { uploadImage } from "@/app/utils/chat";
import { useChatStore } from "../../store";
import { isVisionModel } from "../../utils";

const MAX_PICTURES = 3;
const PICTURE_TYPES =
  "image/png, image/jpeg, image/webp, image/heic, image/heif";

export type Pictures = ReturnType<typeof usePictures>;

/** The pictures waiting to go out with your next message. */
export function usePictures() {
  const chatStore = useChatStore();
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  async function attach(files: File[]) {
    setUploading(true);
    try {
      const urls = await Promise.all(
        files.slice(0, MAX_PICTURES).map((file) => uploadImage(file)),
      );
      setImages([...images, ...urls].slice(0, MAX_PICTURES));
    } finally {
      setUploading(false);
    }
  }

  function pick() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = PICTURE_TYPES;
    input.multiple = true;
    input.onchange = () => attach(Array.from(input.files ?? []));
    input.click();
  }

  async function paste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const { model } = chatStore.currentSession().mask.modelConfig;
    if (!isVisionModel(model)) return;

    const files = Array.from(event.clipboardData.items)
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
    if (files.length === 0) return;

    event.preventDefault();
    await attach(files);
  }

  return {
    images,
    uploading,
    pick,
    paste,
    remove: (index: number) => setImages(images.filter((_, i) => i !== index)),
    clear: () => setImages([]),
  };
}
