/**
 * Determina se um pathname deve ser tratado como rota pública da landing page
 * quando acessado em ambiente local (localhost / 127.0.0.1).
 */
export function isPublicPathname(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/home' ||
    pathname.startsWith('/catalogo') ||
    pathname.startsWith('/familias') ||
    pathname.startsWith('/familias-catalogo') ||
    pathname.startsWith('/locais-publico') ||
    pathname.startsWith('/morfologia') ||
    pathname === '/vizinhanca-verde' ||
    (pathname.startsWith('/vizinhanca-verde/') &&
      !pathname.startsWith('/vizinhanca-verde/painel') &&
      !pathname.startsWith('/vizinhanca-verde/solicitacoes')) ||
    pathname === '/sobre' ||
    pathname === '/criador' ||
    pathname === '/privacidade' ||
    pathname === '/politica' ||
    pathname === '/termos' ||
    pathname === '/isencao' ||
    pathname === '/disclaimer' ||
    pathname === '/email-confirmed'
  );
}
