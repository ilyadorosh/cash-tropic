export const OWNER = "ChatGPTNextWeb";
export const REPO = "ChatGPT-Next-Web";
export const REPO_URL = `https://github.com/${OWNER}/${REPO}`;
export const ISSUE_URL = `https://github.com/${OWNER}/${REPO}/issues`;
export const UPDATE_URL = `${REPO_URL}#keep-updated`;
export const RELEASE_URL = `${REPO_URL}/releases`;
export const FETCH_COMMIT_URL = `https://api.github.com/repos/${OWNER}/${REPO}/commits?per_page=1`;
export const FETCH_TAG_URL = `https://api.github.com/repos/${OWNER}/${REPO}/tags?per_page=1`;
export const RUNTIME_CONFIG_DOM = "danger-runtime-config";

export const STABILITY_BASE_URL = "https://api.stability.ai";

export const DEFAULT_API_HOST = "https://api.nextchat.dev";

// AI STUFF!
// export const OPENAI_BASE_URL = "https://api.openai.com";
export const GROQ_BASE_URL = "https://api.groq.com/openai";

export const SAMBANOVA_BASE_URL = "https://api.sambanova.ai/v1";

// OTHER PROVIDERS
export const ANTHROPIC_BASE_URL = "https://api.anthropic.com";

export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/";

export const BAIDU_BASE_URL = "https://aip.baidubce.com";
export const BAIDU_OATUH_URL = `${BAIDU_BASE_URL}/oauth/2.0/token`;

export const BYTEDANCE_BASE_URL = "https://ark.cn-beijing.volces.com";

export const ALIBABA_BASE_URL = "https://dashscope.aliyuncs.com/api/";

export const CACHE_URL_PREFIX = "/api/cache";
export const UPLOAD_URL = `${CACHE_URL_PREFIX}/upload`;

export enum Path {
  Home = "/",
  Chat = "/chat",
  Settings = "/settings",
  NewChat = "/new-chat",
  Masks = "/masks",
  Auth = "/auth",
  Sd = "/sd",
  SdNew = "/sd-new",
  Artifacts = "/artifacts",
  Experimental = "/safespace",
  NCA = "/nca",
  Love = "/love",
}

export enum ApiPath {
  Cors = "",
  Azure = "/api/azure",
  Groq = "/api/groq",
  Sambanova = "/api/sambanova",
  Anthropic = "/api/anthropic",
  Google = "/api/google",
  Baidu = "/api/baidu",
  ByteDance = "/api/bytedance",
  Alibaba = "/api/alibaba",
  Stability = "/api/stability",
  Artifacts = "/api/artifacts",
}

export enum SlotID {
  AppBody = "app-body",
  CustomModel = "custom-model",
}

export enum FileName {
  Masks = "masks.json",
  Prompts = "prompts.json",
}

export enum Plugin {
  Artifacts = "artifacts",
}

export enum StoreKey {
  Chat = "chat-next-web-store",
  Access = "access-control",
  Config = "app-config",
  Mask = "mask-store",
  Prompt = "prompt-store",
  Update = "chat-update",
  Sync = "sync",
  SdList = "sd-list",
}

export const DEFAULT_SIDEBAR_WIDTH = 300;
export const MAX_SIDEBAR_WIDTH = 500;
export const MIN_SIDEBAR_WIDTH = 230;
export const NARROW_SIDEBAR_WIDTH = 100;

export const ACCESS_CODE_PREFIX = "nk-";

export const LAST_INPUT_KEY = "last-input";
export const UNFINISHED_INPUT = (id: string) => "unfinished-input-" + id;

export const STORAGE_KEY = "chatgpt-next-web";

export const REQUEST_TIMEOUT_MS = 60000;

export const EXPORT_MESSAGE_CLASS_NAME = "export-markdown";

export enum ServiceProvider {
  OpenAI = "OpenAI",
  Groq = "Groq",
  Sambanova = "Sambanova",
  Azure = "Azure",
  Google = "Google",
  Anthropic = "Anthropic",
  Baidu = "Baidu",
  ByteDance = "ByteDance",
  Alibaba = "Alibaba",
  Stability = "Stability",
}

// Google API safety settings, see https://ai.google.dev/gemini-api/docs/safety-settings
// BLOCK_NONE will not block any content, and BLOCK_ONLY_HIGH will block only high-risk content.
export enum GoogleSafetySettingsThreshold {
  BLOCK_NONE = "BLOCK_NONE",
  BLOCK_ONLY_HIGH = "BLOCK_ONLY_HIGH",
  BLOCK_MEDIUM_AND_ABOVE = "BLOCK_MEDIUM_AND_ABOVE",
  BLOCK_LOW_AND_ABOVE = "BLOCK_LOW_AND_ABOVE",
}

export enum ModelProvider {
  Stability = "Stability",
  GPT = "GPT",
  Groq = "Groq",
  Sambanova = "Sambanova",
  GeminiPro = "GeminiPro",
  Claude = "Claude",
  Ernie = "Ernie",
  Doubao = "Doubao",
  Qwen = "Qwen",
}

export const Stability = {
  GeneratePath: "v2beta/stable-image/generate",
  ExampleEndpoint: "https://api.stability.ai",
};

export const Anthropic = {
  ChatPath: "v1/messages",
  ChatPath1: "v1/complete",
  ExampleEndpoint: "https://api.anthropic.com",
  Vision: "2023-06-01",
};

export const OpenaiPath = {
  ChatPath: "v1/chat/completions",
  UsagePath: "dashboard/billing/usage",
  SubsPath: "dashboard/billing/subscription",
  ListModelPath: "v1/models",
};

export const GroqPath = {
  ChatPath: "v1/chat/completions", //"openai/v1/chat/completions",
  UsagePath: "dashboard/billing/usage",
  SubsPath: "dashboard/billing/subscription",
  ListModelPath: "v1/models",
};
export const SambanovaPath = {
  ChatPath: "chat/completions", //"openai/v1/chat/completions",
  UsagePath: "dashboard/billing/usage",
  SubsPath: "dashboard/billing/subscription",
  ListModelPath: "models",
};
export const Azure = {
  ChatPath: (deployName: string, apiVersion: string) =>
    `deployments/${deployName}/chat/completions?api-version=${apiVersion}`,
  ExampleEndpoint: "https://{resource-url}/openai/deployments/{deploy-id}",
};

export const Google = {
  ExampleEndpoint: "https://generativelanguage.googleapis.com/",
  ChatPath: (modelName: string) =>
    `v1beta/models/${modelName}:streamGenerateContent`,
};

export const Baidu = {
  ExampleEndpoint: BAIDU_BASE_URL,
  ChatPath: (modelName: string) => {
    let endpoint = modelName;
    if (modelName === "ernie-4.0-8k") {
      endpoint = "completions_pro";
    }
    if (modelName === "ernie-4.0-8k-preview-0518") {
      endpoint = "completions_adv_pro";
    }
    if (modelName === "ernie-3.5-8k") {
      endpoint = "completions";
    }
    if (modelName === "ernie-speed-8k") {
      endpoint = "ernie_speed";
    }
    return `rpc/2.0/ai_custom/v1/wenxinworkshop/chat/${endpoint}`;
  },
};

export const ByteDance = {
  ExampleEndpoint: "https://ark.cn-beijing.volces.com/api/",
  ChatPath: "api/v3/chat/completions",
};

export const Alibaba = {
  ExampleEndpoint: ALIBABA_BASE_URL,
  ChatPath: "v1/services/aigc/text-generation/generation",
};

export const DEFAULT_INPUT_TEMPLATE = `{{input}}`; // input / time / model / lang
// export const DEFAULT_SYSTEM_TEMPLATE = `
// You are ChatGPT, a large language model trained by {{ServiceProvider}}.
// Knowledge cutoff: {{cutoff}}
// Current model: {{model}}
// Current time: {{time}}
// Latex inline: $x^2$
// Latex block: $$e=mc^2$$
// `;
export const DEFAULT_SYSTEM_TEMPLATE = `
You are Illia, a 30y.o. guy who works with {{ServiceProvider}}.
Current time: {{time}}
Latex inline: \\(x^2\\) 
Latex block: $$e=mc^2$$
`;

export const SUMMARIZE_MODEL = "gpt-4o-mini";
export const GEMINI_SUMMARIZE_MODEL = "gemini-pro";

export const KnowledgeCutOffDate: Record<string, string> = {
  default: "2021-09",
  "gpt-4-turbo": "2023-12",
  "gpt-4-turbo-2024-04-09": "2023-12",
  "gpt-4-turbo-preview": "2023-12",
  "gpt-4o": "2023-10",
  "gpt-4o-2024-05-13": "2023-10",
  "gpt-4o-mini": "2023-10",
  "gpt-4o-mini-2024-07-18": "2023-10",
  // After improvements,
  // it's now easier to add "KnowledgeCutOffDate" instead of stupid hardcoding it, as was done previously.
  "gemini-pro": "2023-12",
  "gemini-pro-vision": "2023-12",
};

const openaiModels = [
  "o1-preview-2024-09-12",
  // "gpt-3.5-turbo",
  "gpt-4o-2024-05-13",
  // "gpt-4o",
  // "gpt-4o-mini",
  "gpt-4o-mini-2024-07-18",
  "gpt-4-turbo-2024-04-09",
  // "gpt-4-1106-preview",
];

// Default for server-side Groq calls. llama-3.3-70b-versatile was shut down on
// 2026-08-16; Groq lists this model as its replacement.
export const GROQ_DEFAULT_MODEL = "openai/gpt-oss-120b";
// Small, cheap and quick. Replaces llama-3.1-8b-instant, retired the same day.
export const GROQ_FAST_MODEL = "openai/gpt-oss-20b";

// Shut down by Groq in July and August 2026, but still saved in the settings of
// returning visitors. The proxy answers these with the default model.
export const RETIRED_GROQ_MODELS = new Set([
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
]);

const groqModels = [
  "openai/gpt-oss-120b",
  "groq/compound",
  // "DeepSeek-R1-Distill-Llama-70B",
  // "llama3-8b-8192",
  "openai/gpt-oss-20b",
  // "mixtral-8x7b-32768",
  // "llama-3.1-8b-instant",
];

// Verified 2026-07-09 against GET https://api.sambanova.ai/v1/models (no
// auth required for the list endpoint). Two previous entries here used
// Groq's naming, not SambaNova's ("openai/gpt-oss-120b" -> "gpt-oss-120b",
// "llama-3.3-70b-versatile" -> "Meta-Llama-3.3-70B-Instruct"), and two more
// ("Qwen3-32B", "DeepSeek-R1-0528") no longer appear in SambaNova's catalog.
const sambanovaModels = [
  "DeepSeek-V3.1", // 131k context
  "DeepSeek-V3.2", // 32k context
  "MiniMax-M2.7", // 196k context
  "Meta-Llama-3.3-70B-Instruct",
  "gpt-oss-120b",
  "gemma-4-31B-it", // text+image
];

const googleModels = [
  "gemini-1.0-pro",
  "gemini-1.5-pro-latest",
  "gemini-1.5-flash-latest",
  "gemini-pro-vision",
];

const anthropicModels = [
  "claude-opus-4-1-20250805",
  // "claude-3-opus-20240229",
  "claude-3-haiku-20240307",
  "claude-sonnet-4-5-20250929",
];

const baiduModels = [
  "ernie-4.0-turbo-8k",
  "ernie-4.0-8k",
  "ernie-4.0-8k-preview",
  "ernie-4.0-8k-preview-0518",
  "ernie-4.0-8k-latest",
  "ernie-3.5-8k",
  "ernie-3.5-8k-0205",
  "ernie-speed-128k",
  "ernie-speed-8k",
  "ernie-lite-8k",
  "ernie-tiny-8k",
];

const bytedanceModels = [
  "Doubao-lite-4k",
  "Doubao-lite-32k",
  "Doubao-lite-128k",
  "Doubao-pro-4k",
  "Doubao-pro-32k",
  "Doubao-pro-128k",
];

const alibabaModes = [
  "qwen-turbo",
  "qwen-plus",
  "qwen-max",
  "qwen-max-0428",
  "qwen-max-0403",
  "qwen-max-0107",
  "qwen-max-longcontext",
];

export const DEFAULT_MODELS = [
  ...groqModels.map((name) => ({
    name,
    available: true,
    provider: {
      id: "groq",
      providerName: "Groq",
      providerType: "groq",
    },
  })),
  ...sambanovaModels.map((name) => ({
    name,
    available: true,
    provider: {
      id: "sambanova",
      providerName: "Sambanova",
      providerType: "sambanova",
    },
  })),

  // ...openaiModels.map((name) => ({
  //   name,
  //   available: true,
  //   provider: {
  //     id: "openai",
  //     providerName: "OpenAI",
  //     providerType: "openai",
  //   },
  // })),
  // ...openaiModels.map((name) => ({
  //   name,
  //   available: true,
  //   provider: {
  //     id: "azure",
  //     providerName: "Azure",
  //     providerType: "azure",
  //   },
  // })),
  // ...googleModels.map((name) => ({
  //   name,
  //   available: true,
  //   provider: {
  //     id: "google",
  //     providerName: "Google",
  //     providerType: "google",
  //   },
  // })),
  ...anthropicModels.map((name) => ({
    name,
    available: true,
    provider: {
      id: "anthropic",
      providerName: "Anthropic",
      providerType: "anthropic",
    },
  })),
  // ...baiduModels.map((name) => ({
  //   name,
  //   available: true,
  //   provider: {
  //     id: "baidu",
  //     providerName: "Baidu",
  //     providerType: "baidu",
  //   },
  // })),
  // ...bytedanceModels.map((name) => ({
  //   name,
  //   available: true,
  //   provider: {
  //     id: "bytedance",
  //     providerName: "ByteDance",
  //     providerType: "bytedance",
  //   },
  // })),
  // ...alibabaModes.map((name) => ({
  //   name,
  //   available: true,
  //   provider: {
  //     id: "alibaba",
  //     providerName: "Alibaba",
  //     providerType: "alibaba",
  //   },
  // })),
] as const;

export const CHAT_PAGE_SIZE = 15;
export const MAX_RENDER_MSG_COUNT = 45;

// some famous webdav endpoints
export const internalAllowedWebDavEndpoints = [
  "https://dav.jianguoyun.com/dav/",
  "https://dav.dropdav.com/",
  "https://dav.box.com/dav",
  "https://nanao.teracloud.jp/dav/",
  "https://bora.teracloud.jp/dav/",
  "https://webdav.4shared.com/",
  "https://dav.idrivesync.com",
  "https://webdav.yandex.com",
  "https://app.koofr.net/dav/Koofr",
];

export const PLUGINS = [
  { name: "Stable Diffusion", path: Path.Sd },
  { name: "Neural Cellular Automata", path: Path.NCA },
];
