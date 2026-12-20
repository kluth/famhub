export const OAUTH_COOKIE = 'fh_google_oauth';

/** Muss genau so in der Google Cloud Console als Weiterleitungs-URI eingetragen sein. */
export function callbackUrl(url: URL) {
	return `${url.origin}/app/calendar/google/callback`;
}
