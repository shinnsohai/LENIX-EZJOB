import type { UIStrings } from '../locales';

/** Stored in English. Official pass names stay in English in every language;
 * the others have a translated label. */
export const WORK_PASSES: { value: string; label?: keyof UIStrings }[] = [
    { value: 'Work Permit' },
    { value: 'S Pass' },
    { value: 'Employment Pass' },
    { value: 'Singapore Citizen / PR', label: 'quickProfile.passCitizen' },
    { value: 'Other pass', label: 'quickProfile.passOther' },
    { value: 'No pass yet', label: 'quickProfile.passNone' },
];
