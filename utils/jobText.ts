import type { Job } from '../types';

/** The job's text in `locale`, falling back field by field to the English
 * original where a translation is missing. */
export const localizeJob = (job: Job, locale: string) => {
    const tr = job.translations?.[locale];
    return {
        isTranslated: !!tr,
        title: tr?.title || job.title,
        description: tr?.description || job.description,
        required_skills: (tr?.required_skills?.length ? tr.required_skills : job.required_skills) ?? [],
        shift_schedule: tr?.shift_schedule || job.shift_schedule,
        perks: tr?.perks || job.perks,
        qualifying_questions: (tr?.qualifying_questions?.length ? tr.qualifying_questions : job.qualifying_questions) ?? [],
    };
};
