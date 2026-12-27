import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '../contexts/AuthContext';
import { useLocale } from '../contexts/LocaleContext';
import { useToast } from '../contexts/ToastContext';
import { createApplication, fetchWorkerProfile } from '../services/db';
import { UserRole, type Job, type WorkerProfile } from '../types';
import { cn } from '../utils/cn';
import { localizeJob } from '../utils/jobText';
import QuickProfileForm from './profile/QuickProfileForm';

/** A worker who has no trade on record yet fills in the quick profile first. */
interface PendingProfile {
    userId: string;
    existing: WorkerProfile | null;
    resolve: (saved: boolean) => void;
}

interface Pending {
    job: Job;
    viaWhatsApp: boolean;
    resolve: (confirmed: boolean) => void;
}

const QuestionsDialog: React.FC<{ pending: Pending; onClose: (confirmed: boolean) => void }> = ({ pending, onClose }) => {
    const { t, locale } = useLocale();
    const { title, qualifying_questions: questions } = localizeJob(pending.job, locale);
    const [ticked, setTicked] = useState<Set<number>>(new Set());

    const toggle = (index: number) => setTicked(prev => {
        const next = new Set(prev);
        if (!next.delete(index)) next.add(index);
        return next;
    });

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose(false); }}>
            <DialogContent closeLabel={t('common.close')}>
                <DialogHeader>
                    <DialogTitle>{t('jobDetail.beforeYouApply')}</DialogTitle>
                    <DialogDescription>{title} · {pending.job.employer_name}</DialogDescription>
                </DialogHeader>
                <div className="space-y-2">
                    {questions.map((question, i) => (
                        <label key={i} className={cn('flex min-h-[3.5rem] cursor-pointer items-center gap-3 rounded-xl border p-3 text-base', ticked.has(i) && 'border-primary bg-accent')}>
                            <Checkbox checked={ticked.has(i)} onCheckedChange={() => toggle(i)} />
                            <span>{question}</span>
                        </label>
                    ))}
                </div>
                {!pending.viaWhatsApp && (
                    <p className="flex items-start gap-2 text-sm text-muted-foreground">
                        <ShieldCheck size={18} className="mt-0.5 shrink-0" aria-hidden="true" /> {t('apply.whatEmployerSees')}
                    </p>
                )}
                <DialogFooter>
                    <Button variant="outline" size="lg" onClick={() => onClose(false)}>{t('common.cancel')}</Button>
                    <Button size="lg" disabled={ticked.size < questions.length} onClick={() => onClose(true)}>
                        {pending.viaWhatsApp ? t('jobDetail.whatsappToApply') : t('apply.send')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

/** The one way to apply, used by the job page, the job list and swipe mode, so
 * the employer's screening questions are always asked. Render `applyDialog`
 * somewhere in the page, and tell the worker it was sent in `onApplied`. */
export const useApply = (onApplied: (job: Job) => void) => {
    const { user } = useAuth();
    const { t } = useLocale();
    const { showToast } = useToast();
    const navigate = useNavigate();
    const [pending, setPending] = useState<Pending | null>(null);
    const [pendingProfile, setPendingProfile] = useState<PendingProfile | null>(null);
    const [applyingId, setApplyingId] = useState<string | null>(null);

    const confirmQuestions = useCallback((job: Job, viaWhatsApp: boolean): Promise<boolean> => {
        if (!job.qualifying_questions?.length) return Promise.resolve(true);
        return new Promise(resolve => setPending({ job, viaWhatsApp, resolve }));
    }, []);

    /** Resolves to whether an application was sent. */
    const apply = async (job: Job): Promise<boolean> => {
        if (!user) {
            navigate('/login', { state: { from: { pathname: `/jobs/${job.id}` } } });
            return false;
        }
        if (user.role !== UserRole.WORKER) {
            showToast(t('jobSearch.notifyEmployerCannotApply'), 'error');
            return false;
        }
        setApplyingId(job.id);
        try {
            const profile = await fetchWorkerProfile(user.id);
            if (!profile?.trade_or_skill) {
                const saved = await new Promise<boolean>(resolve => setPendingProfile({ userId: user.id, existing: profile, resolve }));
                if (!saved) return false;
            }
            if (!(await confirmQuestions(job, false))) return false;
            await createApplication(job, user.id);
            onApplied(job);
            return true;
        } catch (error) {
            console.error('Error applying to job:', error);
            showToast(t('jobDetail.applyFailed'), 'error');
            return false;
        } finally {
            setApplyingId(null);
        }
    };

    const openWhatsApp = async (job: Job, href: string) => {
        if (await confirmQuestions(job, true)) window.open(href, '_blank', 'noopener');
    };

    const closeProfile = (saved: boolean) => {
        setPendingProfile(null);
        pendingProfile?.resolve(saved);
    };

    const applyDialog = pendingProfile ? (
        <Dialog open onOpenChange={open => { if (!open) closeProfile(false); }}>
            <DialogContent closeLabel={t('common.close')} onInteractOutside={e => e.preventDefault()}>
                <DialogHeader>
                    <DialogTitle>{t('quickProfile.title')}</DialogTitle>
                    <DialogDescription>{t('quickProfile.text')}</DialogDescription>
                </DialogHeader>
                <QuickProfileForm userId={pendingProfile.userId} existing={pendingProfile.existing} onSaved={() => closeProfile(true)} />
            </DialogContent>
        </Dialog>
    ) : pending && (
        <QuestionsDialog
            pending={pending}
            onClose={confirmed => {
                setPending(null);
                pending.resolve(confirmed);
            }}
        />
    );

    return { apply, openWhatsApp, applyingId, applyDialog };
};
