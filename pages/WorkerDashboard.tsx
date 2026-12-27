import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { AuthCard } from '../components/FormField';
import PassportEditor, { type PassportStore } from '../components/profile/PassportEditor';
import PassportLayout, { tagNames, type EditTarget } from '../components/profile/PassportLayout';
import PassportPrivacyPanel, { usePassportPrivacy } from '../components/profile/PassportPrivacyPanel';
import QuickProfileForm from '../components/profile/QuickProfileForm';
import { ShareDialog } from '../components/profile/SharePassport';
import Spinner from '../components/Spinner';
import { useAuth } from '../contexts/AuthContext';
import { useLocale } from '../contexts/LocaleContext';
import { useToast } from '../contexts/ToastContext';
import {
    addWorkerCertification, addWorkerProject, deleteWorkerCertification, deleteWorkerFile, deleteWorkerProject,
    fetchWorkerProfile, getWorkerCertifications, getWorkerProjects,
    updateWorkerCertification, updateWorkerProfile, updateWorkerProject, uploadFile,
} from '../services/db';
import type { Certification, Project, WorkerProfile } from '../types';
import { migrateLegacySkills } from '../utils/workerSkills';

/** What's left to add, most useful to employers first. */
const nextSteps = (profile: WorkerProfile, certs: Certification[], projects: Project[]) => {
    const mainIndex = Math.max(0, profile.skills?.findIndex(s => s.isPrimary) ?? 0);
    const steps: { label: string; done: boolean; target: EditTarget }[] = [
        { label: 'Choose the skills you have', done: !!profile.skills?.some(s => tagNames(s).length > 0), target: { kind: 'trade', index: mainIndex } },
        { label: 'Add a certificate', done: certs.length > 0, target: { kind: 'cert' } },
        { label: 'Add a photo of yourself', done: !!profile.photo_url, target: { kind: 'photo' } },
        { label: 'Add your work history', done: projects.length > 0, target: { kind: 'work' } },
        { label: 'Add a video of your work', done: !!(profile.media_links?.skill_video_url || profile.media_links?.intro_video_url), target: { kind: 'videos' } },
        { label: 'Upload your CV', done: !!profile.cv_url, target: { kind: 'cv' } },
        { label: 'Write a few lines about yourself', done: !!profile.bio, target: { kind: 'about' } },
    ];
    // The quick profile is always done by now, so nobody starts at zero.
    const percent = Math.round(((steps.filter(s => s.done).length + 1) / (steps.length + 1)) * 100);
    return { percent, left: steps.filter(s => !s.done) };
};

const newestFirst = (projects: Project[]) => [...projects].sort((a, b) => (b.year_start ?? 0) - (a.year_start ?? 0));

const MyPassport: React.FC<{
    userId: string;
    initial: { profile: WorkerProfile; certs: Certification[]; projects: Project[] };
}> = ({ userId, initial }) => {
    const { showToast } = useToast();
    const [profile, setProfile] = useState(initial.profile);
    const [certs, setCerts] = useState(initial.certs);
    const [projects, setProjects] = useState(initial.projects);
    const [editing, setEditing] = useState<EditTarget | null>(null);
    const [sharing, setSharing] = useState(false);
    const privacy = usePassportPrivacy(userId);

    const shareUrl = privacy.shareToken ? `${window.location.origin}/passport/${privacy.shareToken}` : null;
    const { percent, left } = nextSteps(profile, certs, projects);
    const saved = () => showToast('Saved.', 'success');

    const store: PassportStore = {
        profile,
        saveProfile: async fields => {
            await updateWorkerProfile(userId, fields);
            setProfile(prev => ({ ...prev, ...fields }));
            saved();
        },
        saveCert: async ({ id, ...fields }) => {
            if (id) {
                await updateWorkerCertification(id, fields);
                setCerts(prev => prev.map(c => c.id === id ? { id, ...fields } : c));
            } else {
                const newId = await addWorkerCertification(profile.id, fields);
                setCerts(prev => [...prev, { id: newId, ...fields }]);
            }
            saved();
        },
        removeCert: async cert => {
            await deleteWorkerCertification(cert.id!);
            setCerts(prev => prev.filter(c => c.id !== cert.id));
            await deleteWorkerFile(cert.document_url);
        },
        saveWork: async ({ id, ...fields }) => {
            if (id) {
                await updateWorkerProject(id, fields);
                setProjects(prev => newestFirst(prev.map(p => p.id === id ? { id, ...fields } : p)));
            } else {
                const newId = await addWorkerProject(profile.id, fields);
                setProjects(prev => newestFirst([...prev, { id: newId, ...fields }]));
            }
            saved();
        },
        removeWork: async project => {
            await deleteWorkerProject(project.id!);
            setProjects(prev => prev.filter(p => p.id !== project.id));
        },
        upload: (bucket, file) => uploadFile(bucket, userId, file),
        removeFile: deleteWorkerFile,
    };

    return (
        <>
            <PassportLayout
                profile={profile}
                certs={certs}
                projects={projects}
                shareUrl={shareUrl}
                onEdit={setEditing}
                actions={<Button className="flex-1 sm:flex-none" onClick={() => setSharing(true)}><Share2 aria-hidden="true" /> Share</Button>}
                notice={left.length > 0 && (
                    <Card data-print-hide>
                        <CardContent className="p-5 sm:p-6">
                            <div className="flex items-baseline justify-between gap-3">
                                <h2 className="text-lg font-bold leading-tight">Next, stand out to employers</h2>
                                <span className="text-sm font-semibold text-muted-foreground">{percent}%</span>
                            </div>
                            <Progress value={percent} aria-label="How complete your Skill Passport is" className="mt-3" />
                            <ul className="mt-4 grid gap-2 sm:grid-cols-3">
                                {left.slice(0, 3).map(step => (
                                    <li key={step.label}>
                                        <Button variant="secondary" className="h-auto min-h-[3rem] w-full justify-between whitespace-normal px-4 text-left" onClick={() => setEditing(step.target)}>
                                            {step.label} <ChevronRight aria-hidden="true" />
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>
                )}
                sidePanel={<PassportPrivacyPanel privacy={privacy} />}
            />
            {editing && <PassportEditor target={editing} store={store} onClose={() => setEditing(null)} />}
            {sharing && <ShareDialog privacy={privacy} url={shareUrl} name={profile.full_name} onClose={() => setSharing(false)} />}
        </>
    );
};

type Loaded =
    | { state: 'loading' | 'failed' }
    | { state: 'ready'; profile: WorkerProfile | null; certs: Certification[]; projects: Project[] };

/** The worker's own Skill Passport, or the quick form if they have none yet. */
export default function WorkerDashboard() {
    const { user } = useAuth();
    const { t } = useLocale();
    const userId = user?.id;
    const [data, setData] = useState<Loaded>({ state: 'loading' });

    const load = useCallback(async () => {
        if (!userId) return;
        setData({ state: 'loading' });
        try {
            const profile = await fetchWorkerProfile(userId);
            const [certs, projects] = profile
                ? await Promise.all([getWorkerCertifications(profile.id), getWorkerProjects(profile.id)])
                : [[], []];
            setData({ state: 'ready', profile: profile && { ...profile, skills: migrateLegacySkills(profile) }, certs, projects });
        } catch (error) {
            console.error('Could not load the Skill Passport:', error);
            setData({ state: 'failed' });
        }
    }, [userId]);

    useEffect(() => { load(); }, [load]);

    if (!userId || data.state === 'loading') {
        return <div className="flex min-h-[70vh] items-center justify-center"><Spinner size="lg" /></div>;
    }
    if (data.state === 'failed') {
        return (
            <AuthCard title="We couldn't load your Skill Passport" text="Nothing is lost. Check your connection and try again.">
                <Button size="lg" className="mt-6 w-full" onClick={load}>Try again</Button>
            </AuthCard>
        );
    }
    if (data.state !== 'ready') return null;
    if (!data.profile?.trade_or_skill) {
        return (
            <AuthCard title={t('quickProfile.title')} text={t('quickProfile.text')}>
                <div className="mt-6">
                    <QuickProfileForm userId={userId} existing={data.profile} onSaved={profile => setData({ ...data, profile })} />
                </div>
            </AuthCard>
        );
    }
    return <MyPassport userId={userId} initial={{ profile: data.profile, certs: data.certs, projects: data.projects }} />;
}
