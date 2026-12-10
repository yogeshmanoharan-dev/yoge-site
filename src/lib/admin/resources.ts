// Replaced by Vite when starting the dev server or building the deployment.
declare const __YOGE_RESOURCE_FILES__: Record<string, number>;
export const resourceFiles: Readonly<Record<string, number>> =
  typeof __YOGE_RESOURCE_FILES__ === 'undefined' ? {} : __YOGE_RESOURCE_FILES__;
