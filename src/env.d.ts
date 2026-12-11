declare namespace App {
  interface Locals {
    requestId: string;
    admin?: import('./lib/admin/auth').AdminIdentity;
  }
}

declare const __YOGE_ENV__: 'local' | 'preview' | 'production';
declare const __YOGE_UPDATED__: string;
declare const __YOGE_PAGE_CACHE_BUILD__: string;
declare const __YOGE_CARDS__: Readonly<Record<string, string>>;
