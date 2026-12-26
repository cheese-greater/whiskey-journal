// Filled in by vite.config.ts when the site is built.
declare const __BUILD__: { commit: string; date: string; hasUncommittedChanges: boolean };

export const BUILD = __BUILD__;
export const COMMIT_ADDRESS = `https://github.com/cheese-greater/whiskey-journal/commit/${BUILD.commit}`;
