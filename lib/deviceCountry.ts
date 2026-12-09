import { getLocales } from 'expo-localization';

/**
 * The country set in the phone's region settings, as a two-letter code such as "AE" or "IN".
 * It is the device setting, not the phone's location, so it needs no permission.
 * Returns null when the phone doesn't report one.
 */
export function deviceCountry(): string | null {
  try {
    const region = getLocales()?.[0]?.regionCode;
    return region ? region.toUpperCase() : null;
  } catch {
    return null;
  }
}
