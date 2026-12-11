export function pageCacheKey(path: string, origin: string) {
  const url = new URL(path, origin);
  url.searchParams.set('build', __YOGE_PAGE_CACHE_BUILD__);
  return new Request(url);
}
