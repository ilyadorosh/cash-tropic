import React, { useEffect, useState } from "react";
import styles from "./tts-controls.module.scss";

const TTS_LANG_KEY = "tts_lang";
const TTS_READ_KEY = "tts_read_selection";

export const TtsControls: React.FC = () => {
  const [lang, setLang] = useState<string>("de-DE");
  const [readSelectionOnly, setReadSelectionOnly] = useState<boolean>(true);

  useEffect(() => {
    try {
      const storedLang = localStorage.getItem(TTS_LANG_KEY);
      const storedRead = localStorage.getItem(TTS_READ_KEY);
      if (storedLang) setLang(storedLang);
      if (storedRead !== null) setReadSelectionOnly(storedRead === "true");
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(TTS_LANG_KEY, lang);
      localStorage.setItem(TTS_READ_KEY, String(readSelectionOnly));
    } catch {}
  }, [lang, readSelectionOnly]);

  return (
    <div className={styles.voice}>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        aria-label="Voice language"
      >
        <option value="de-DE">🔈 Deutsch</option>
        <option value="en-US">🔈 English</option>
      </select>
      <label>
        <input
          type="checkbox"
          checked={readSelectionOnly}
          onChange={(e) => setReadSelectionOnly(e.target.checked)}
        />
        Read only what I select
      </label>
    </div>
  );
};
