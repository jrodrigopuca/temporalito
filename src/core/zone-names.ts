/** Letter case of time zone names, for the aliases that Intl replaces instead of returning. */

const SPECIAL: Readonly<Record<string, string>> = {
  'gb-eire': 'GB-Eire', 'nz-chat': 'NZ-CHAT', 'w-su': 'W-SU',
  bajanorte: 'BajaNorte', bajasur: 'BajaSur', comodrivadavia: 'ComodRivadavia', denoronha: 'DeNoronha',
  dumontdurville: 'DumontDUrville', easterisland: 'EasterIsland', mcmurdo: 'McMurdo',
  // Whole parts that are initials
  act: 'ACT', lhi: 'LHI', nsw: 'NSW', us: 'US',
};
const LOWERCASE_WORDS = /^(?:au|es|of)$/;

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
