import type { Plugin } from "vite";

/**
 * With accounts on, the page needs the Firebase chunk right away, but the browser only learns
 * about it after the main script ran. A preload link in index.html downloads both together.
 */
export function preloadCloud(enabled: boolean): Plugin {
  return {
    name: "preload-cloud",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_html, { bundle }) {
        if (!enabled) return [];
        const chunk = Object.values(bundle ?? {}).find((c) => c.type === "chunk" && c.facadeModuleId?.endsWith("/storage/cloud/cloudSession.ts"));
        return chunk ? [{ tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: `./${chunk.fileName}` }, injectTo: "head" }] : [];
      },
    },
  };
}
