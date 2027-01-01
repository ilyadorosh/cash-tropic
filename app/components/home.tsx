"use client";

require("../polyfill");

import { useState, useEffect } from "react";

import styles from "./home.module.scss";
import "../looks/looks.scss";
import "./chat-wear.scss";

import BotIcon from "../icons/bot.svg";
import LoadingIcon from "../icons/three-dots.svg";

import { getCSSVar, useMobileScreen } from "../utils";

import dynamic from "next/dynamic";
import { Path, SlotID } from "../constant";
import { ErrorBoundary } from "./error";

import { getISOLang, getLang } from "../locales";

import {
  HashRouter as Router,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useNight } from "./use-night";
import { SideBar } from "./sidebar";
// app/layout.tsx (or your main layout component)
import { useAppConfig } from "../store/config";
import { AuthPage } from "./auth";
import { getClientConfig } from "../config/client";
import { type ClientApi, getClientApi } from "../client/api";
import { useAccessStore } from "../store";
import About from "./about";
import Love from "./love";

export function Loading(props: { noLogo?: boolean }) {
  return (
    <div className={styles["loading-content"] + " no-dark"}>
      {!props.noLogo && <BotIcon />}
      <LoadingIcon />
      <About />
    </div>
  );
}

const Artifacts = dynamic(async () => (await import("./artifacts")).Artifacts, {
  loading: () => <Loading noLogo />,
});

const Settings = dynamic(async () => (await import("./settings")).Settings, {
  loading: () => <Loading noLogo />,
});

const Chat = dynamic(async () => (await import("./chat")).Chat, {
  loading: () => <Loading noLogo />,
});

const NewChat = dynamic(async () => (await import("./new-chat")).NewChat, {
  loading: () => <Loading noLogo />,
});

const MaskPage = dynamic(async () => (await import("./mask")).MaskPage, {
  loading: () => <Loading noLogo />,
});

const Sd = dynamic(async () => (await import("./sd")).Sd, {
  loading: () => <Loading noLogo />,
});

// Dynamically import with SSR disabled (optional – the component itself is safe)
const CryoMooreChart = dynamic(() => import("../components/CryoMooreChart"), {
  ssr: false,
});

const NCAPage = dynamic(async () => await import("@/app/nca/NcaGallery"), {
  loading: () => <Loading noLogo />,
});

/** Looks with light words on dark ground. */
const NIGHT = ["sys", "vapor", "matrix", "agent"];

export function useSwitchTheme() {
  const config = useAppConfig();
  useNight();
  // Only the chat gets dark, not where you go from here.
  useEffect(
    () => () => document.documentElement.removeAttribute("data-night"),
    [],
  );

  useEffect(() => {
    document.body.classList.remove("light");
    document.body.classList.remove("dark");
    document.body.classList.remove("mania");
    document.body.classList.remove("nvidia");
    document.body.classList.remove("wear");

    if (config.theme === "dark") {
      document.body.classList.add("dark");
    } else if (config.theme === "light") {
      document.body.classList.add("light");
    } else if (config.theme === "mania") {
      document.body.classList.add("mania");
    } else if (config.theme === "nvidia") {
      document.body.classList.add("nvidia");
    }

    // Without a theme of its own, the chat wears the look of the whole site.
    const look = document.documentElement;
    if (!look.dataset.look) {
      try {
        look.dataset.look = localStorage.getItem("look") ?? "aqua";
      } catch {
        look.dataset.look = "aqua";
      }
    }
    const wear = () => {
      const late = look.hasAttribute("data-night");
      const night = late || NIGHT.includes(look.dataset.look ?? "");
      document.body.classList.toggle("dark", night);
      document.body.classList.toggle("light", !night);
      // The bars of the browser around it, too.
      document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((m) =>
          m.setAttribute("content", night ? "#141519" : "#fafafa"),
        );
    };
    const watch = new MutationObserver(wear);
    if (config.theme === "auto") {
      document.body.classList.add("wear");
      wear();
      watch.observe(look, { attributeFilter: ["data-look", "data-night"] });
    }

    const metaDescriptionDark = document.querySelector(
      'meta[name="theme-color"][media*="dark"]',
    );
    const metaDescriptionLight = document.querySelector(
      'meta[name="theme-color"][media*="light"]',
    );
    const metaDescriptionMania = document.querySelector(
      'meta[name="theme.color"][media*="mania"]',
    );
    const metaDescriptionNvidia = document.querySelector(
      'meta[name="theme.color"][media*="nvidia"]',
    );

    if (config.theme !== "auto") {
      const themeColor = getCSSVar("--theme-color");
      metaDescriptionDark?.setAttribute("content", themeColor);
      metaDescriptionLight?.setAttribute("content", themeColor);
      metaDescriptionNvidia?.setAttribute("content", themeColor);
    }
    return () => {
      watch.disconnect();
      document.body.classList.remove("wear");
    };
  }, [config.theme]);
}

function useHtmlLang() {
  useEffect(() => {
    const lang = getISOLang();
    const htmlLang = document.documentElement.lang;

    if (lang !== htmlLang) {
      document.documentElement.lang = lang;
    }
  }, []);
}

const useHasHydrated = () => {
  const [hasHydrated, setHasHydrated] = useState<boolean>(false);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  return hasHydrated;
};

const loadAsyncGoogleFont = () => {
  const linkEl = document.createElement("link");
  const proxyFontUrl = "/google-fonts";
  const remoteFontUrl = "https://fonts.googleapis.com";
  const googleFontUrl =
    getClientConfig()?.buildMode === "export" ? remoteFontUrl : proxyFontUrl;
  linkEl.rel = "stylesheet";
  linkEl.href =
    googleFontUrl +
    "/css2?family=" +
    encodeURIComponent("Noto Sans:wght@300;400;700;900") +
    "&display=swap";
  document.head.appendChild(linkEl);
};

export function WindowContent(props: { children: React.ReactNode }) {
  return (
    <div className={styles["window-content"]} id={SlotID.AppBody}>
      {props?.children}
    </div>
  );
}

function Screen() {
  const config = useAppConfig();
  const location = useLocation();
  const isArtifact = location.pathname.includes(Path.Artifacts);
  const isHome = location.pathname === Path.Home;
  const isAuth = location.pathname === Path.Auth;
  const isSd = location.pathname === Path.Sd;
  const isNCA = location.pathname === Path.NCA;
  const isSdNew = location.pathname === Path.SdNew;

  const isMobileScreen = useMobileScreen();
  const shouldTightBorder =
    getClientConfig()?.isApp || (config.tightBorder && !isMobileScreen);

  useEffect(() => {
    loadAsyncGoogleFont();
  }, []);

  // A phone shows one thing at a time. You came to talk, so that is what you
  // see first, and your other chats are one step back.
  const navigate = useNavigate();
  useEffect(() => {
    if (isHome && isMobileScreen) navigate(Path.Chat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isArtifact) {
    return (
      <Routes>
        <Route path="/artifacts/:id" element={<Artifacts />} />
      </Routes>
    );
  }
  const renderContent = () => {
    if (isAuth) return <AuthPage />;
    if (isSd) return <Sd />;
    if (isNCA) return <NCAPage />;
    if (isSdNew) return <Sd />;
    return (
      <>
        <SideBar className={isHome ? styles["sidebar-show"] : ""} />
        <WindowContent>
          <Routes>
            <Route path={Path.Home} element={<Chat />} />
            <Route path={Path.NewChat} element={<NewChat />} />
            <Route path={Path.Masks} element={<MaskPage />} />
            <Route path={Path.Chat} element={<Chat />} />
            <Route path={Path.Settings} element={<Settings />} />
            <Route path={Path.Experimental} element={<CryoMooreChart />} />
            <Route path={Path.Love} element={<Love />} />
          </Routes>
        </WindowContent>
      </>
    );
  };

  return (
    <div
      className={`${styles.container} ${
        shouldTightBorder ? styles["tight-container"] : styles.container
      } ${getLang() === "ar" ? styles["rtl-screen"] : ""}`}
    >
      {renderContent()}
    </div>
  );
}

export function useLoadData() {
  const config = useAppConfig();

  const api: ClientApi = getClientApi(config.modelConfig.providerName);

  useEffect(() => {
    (async () => {
      const models = await api.llm.models();
      config.mergeModels(models);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function Home() {
  useSwitchTheme();
  useLoadData();
  useHtmlLang();

  useEffect(() => {
    console.log("[Config] got config from build time", getClientConfig());
    useAccessStore.getState().fetch();

    // When drag starts in the iframe
    const handleDragStart = () => {
      window.parent.postMessage({ type: "dragstart" }, "*");
    };

    // When drag ends in the iframe
    const handleDragEnd = () => {
      window.parent.postMessage({ type: "dragend" }, "*");
    };

    document.addEventListener("dragstart", handleDragStart);
    document.addEventListener("dragend", handleDragEnd);

    // Cleanup event listeners on component unmount
    return () => {
      document.removeEventListener("dragstart", handleDragStart);
      document.removeEventListener("dragend", handleDragEnd);
    };
  }, []);

  if (!useHasHydrated()) {
    return <Loading />;
  }

  return (
    <ErrorBoundary>
      <Router>
        <Screen />
      </Router>
    </ErrorBoundary>
  );
}
