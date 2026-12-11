/** Lowercase ASCII kebab-case, for file and folder names. */
export function slugify(name: string, fallback = 'wireframe', max = 50): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, max)
      .replace(/-$/, '') || fallback
  );
}
