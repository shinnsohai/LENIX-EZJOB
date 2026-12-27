import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { FormError, FormField, parseYears } from '../FormField';
import TradePicker from './TradePicker';
import WorkPassChoice from './WorkPassChoice';
import { useLocale } from '../../contexts/LocaleContext';
import { createWorkerProfile, updateWorkerProfile } from '../../services/db';
import type { WorkerProfile } from '../../types';

/** The one screen a new worker fills in before applying. Everything else in
 * the Skill Passport can be added later. */
const QuickProfileForm: React.FC<{
    userId: string;
    /** Set when a profile exists but has no trade yet. */
    existing: WorkerProfile | null;
    onSaved: (profile: WorkerProfile) => void;
}> = ({ userId, existing, onSaved }) => {
    const { t } = useLocale();
    const [name, setName] = useState(existing?.full_name ?? '');
    const [trade, setTrade] = useState('');
    const [years, setYears] = useState(existing?.experience_years ? String(existing.experience_years) : '');
    const [pass, setPass] = useState(existing?.history?.work_pass ?? '');
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const save = async (event: React.FormEvent) => {
        event.preventDefault();
        // Shown inside the apply dialog, whose own events shouldn't see this submit.
        event.stopPropagation();
        const wholeYears = parseYears(years);
        if (!name.trim()) return setError(t('quickProfile.nameMissing'));
        if (!trade) return setError(t('quickProfile.tradeMissing'));
        if (wholeYears === null) return setError(t('quickProfile.yearsMissing'));

        setError(null);
        setSaving(true);
        const fields = {
            full_name: name.trim(),
            trade_or_skill: trade,
            trade_specifics: {},
            skills: [{ trade, tags: {}, isPrimary: true }],
            experience_years: wholeYears,
            history: { ...existing?.history, work_pass: pass || undefined },
        };
        try {
            if (existing) {
                await updateWorkerProfile(userId, fields);
                onSaved({ ...existing, ...fields });
            } else {
                onSaved(await createWorkerProfile(userId, fields));
            }
        } catch (e) {
            console.error('Could not save the profile:', e);
            setError(t('quickProfile.saveFailed'));
            setSaving(false);
        }
    };

    return (
        <form onSubmit={save} noValidate className="space-y-5">
            <FormField id="quick-name" label={t('quickProfile.name')} autoComplete="name" maxLength={100} value={name} onChange={e => setName(e.target.value)} />
            <div>
                <Label htmlFor="quick-trade" className="text-sm font-semibold">{t('quickProfile.trade')}</Label>
                <div className="mt-2"><TradePicker id="quick-trade" value={trade} onChange={setTrade} /></div>
            </div>
            <FormField id="quick-years" label={t('quickProfile.years')} inputMode="numeric" maxLength={2} placeholder="0" value={years} onChange={e => setYears(e.target.value)} />
            <WorkPassChoice value={pass} onChange={setPass} />
            {error && <FormError>{error}</FormError>}
            <Button type="submit" size="lg" className="w-full" disabled={saving}>
                {saving && <Loader2 className="animate-spin" aria-hidden="true" />} {t('quickProfile.save')}
            </Button>
        </form>
    );
};

export default QuickProfileForm;
