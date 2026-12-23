/** What Intl does not tell about time zone names. */
import { ZONE_ALIASES } from './zone-aliases.js';

/** Names that ICU accepts and IANA does not have. Most are ambiguous: IST is India, Israel and Ireland. */
const NOT_IANA =
  /^(?:act|aet|agt|art|ast|bet|bst|cat|cnt|cst|ctt|eat|ect|iet|ist|jst|mit|net|nst|plt|pnt|prt|pst|sst|vst|systemv\/.*)$/i;

export const isIanaName = (name: string): boolean => !NOT_IANA.test(name);


const SPECIAL: Readonly<Record<string, string>> = {
  'gb-eire': 'GB-Eire', 'nz-chat': 'NZ-CHAT', 'w-su': 'W-SU',
  bajanorte: 'BajaNorte', bajasur: 'BajaSur', comodrivadavia: 'ComodRivadavia', denoronha: 'DeNoronha',
  dumontdurville: 'DumontDUrville', easterisland: 'EasterIsland', mcmurdo: 'McMurdo',
  // Whole parts that are initials
  act: 'ACT', lhi: 'LHI', nsw: 'NSW', us: 'US',
};
const LOWERCASE_WORDS = /^(?:au|es|of)$/;

/** Proper letter case, for the aliases that Intl replaces instead of returning */
export function fixZoneCase(name: string): string {
  const parts = name.toLowerCase().split('/');
  return parts.map((part) => {
    const special = SPECIAL[part];
    if (special) return special;
    // UTC, GMT, GMT+5, EST5EDT, PRC, GB...
    if (/^(?:utc|uct|gmt.*)$/.test(part) || (parts.length === 1 && /^(?:[a-z]{2,3}|[a-z]{3}\d[a-z]{3})$/.test(part))) {
      return part.toUpperCase();
    }
    return part.split(/([_-])/).map((word) => {
      if (word === 'in') return 'IN'; // America/Indiana's old Knox_IN
      return LOWERCASE_WORDS.test(word) ? word : word.charAt(0).toUpperCase() + word.slice(1);
    }).join('');
  }).join('/');
}

let primaryNames: Map<string, string> | undefined;

/** The name that a zone shares with all its aliases. Expects proper case. */
export function primaryName(name: string): string {
  if (!primaryNames) {
    primaryNames = new Map();
    for (const line of ZONE_ALIASES.trim().split('\n')) {
      const names = line.trim().split(' ');
      for (let i = 1; i < names.length; i++) primaryNames.set(names[i]!, names[0]!);
    }
  }
  return primaryNames.get(name) ?? name;
}
