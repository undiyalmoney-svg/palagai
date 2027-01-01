/** Public shelf, home (redirects to shelf), and admin books — not the trade desk. */
export function isBooksSitePath(url: string): boolean {
  const [pathPart, query = ''] = String(url || '').split('?');
  const path = pathPart.split('#')[0].replace(/\/+$/, '') || '/';
  if (query.includes('request_token=')) return false;
  return path === '/' || path === '/stories' || path.startsWith('/stories/') || path === '/admin/books' || path.startsWith('/admin/books/');
}
