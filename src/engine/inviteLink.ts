/** @file Verkkopelin kutsulinkki: ?huone=DART-XXXXXX avaa liittymisen suoraan. */

export const INVITE_PARAM = 'huone';
const PENDING_KEY = 'darts_pending_invite';

// Huonekoodi on muotoa DART- + kuusi merkkiä. Muuta syötettä ei käytetä, jottei linkillä voi syöttää mitä tahansa.
const ROOM_CODE_PATTERN = /^DART-[A-Z0-9]{6}$/;

/** Lukee huonekoodin osoitteen hakuosasta (esim. "?huone=dart-ab12cd"). Palauttaa null, jos koodia ei ole tai se on virheellinen. */
export function parseInviteCode(search: string): string | null {
  const raw = new URLSearchParams(search).get(INVITE_PARAM);
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  return ROOM_CODE_PATTERN.test(code) ? code : null;
}

/** Kutsulinkki sovelluksen osoitteesta (origin + polku); mahdolliset muut parametrit jätetään pois. */
export function buildInviteLink(origin: string, pathname: string, roomCode: string): string {
  return `${origin}${pathname}?${INVITE_PARAM}=${encodeURIComponent(roomCode)}`;
}

/** Hakuosa ilman kutsuparametria (muut parametrit säilyvät), jotta sivun uudelleenlataus ei liity huoneeseen uudestaan. */
export function searchWithoutInvite(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(INVITE_PARAM);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

/**
 * Ottaa kutsun talteen sivun avautuessa ja siivoaa sen osoiteriviltä. Kutsu säilyy sessionStoragessa kirjautumisen
 * yli (esim. Google-kirjautumisen uudelleenohjaus lataa sivun uudelleen).
 */
export function takeInviteFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const code = parseInviteCode(window.location.search);
  if (code) {
    try {
      sessionStorage.setItem(PENDING_KEY, code);
    } catch {
      // Yksityinen selaustila voi estää tallennuksen; kutsu toimii silti tällä latauskerralla.
    }
    const { pathname, hash } = window.location;
    window.history.replaceState(null, '', `${pathname}${searchWithoutInvite(window.location.search)}${hash}`);
    return code;
  }
  try {
    return sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

/** Kutsu on käsitelty (liitytty tai liittyminen epäonnistui): sitä ei yritetä uudelleen. */
export function clearPendingInvite(): void {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // ks. takeInviteFromLocation
  }
}
