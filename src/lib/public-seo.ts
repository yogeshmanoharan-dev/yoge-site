export function recordCard(section: 'lab' | 'resources', slug: string, title: string) {
  const id = section + '/' + slug;
  return __YOGE_CARDS__[id] === title ? '/og/' + id + '.png' : '/og/default.png';
}
