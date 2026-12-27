import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Building2, Bus, Check, CheckCircle2, Clock, Gift, Home, Languages, MapPin, MessageCircle, Plus, Users, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useApply } from '../components/useApply';
import { getJobById, getEmployerProfile, getWorkerApplications, getWorkerProfile, saveWorkerProfile } from '../services/db';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useLocale } from '../contexts/LocaleContext';
import Spinner from '../components/Spinner';
import { UserRole } from '../types';
import type { Job, WorkerProfile, EmployerProfile } from '../types';
import { formatSalaryRange, isSalaryDisclosed } from '../data/currencies';
import { flattenWorkerSkills, computeSkillMatch } from '../utils/jobMatch';
import { localizeJob } from '../utils/jobText';

const Fact: React.FC<{ icon: React.ElementType; children: React.ReactNode }> = ({ icon: Icon, children }) => (
    <li className="flex items-start gap-3">
        <Icon size={20} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0">{children}</span>
    </li>
);

export default function JobDetailPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { showToast } = useToast();
    const { t, locale } = useLocale();
    const [job, setJob] = useState<Job | null>(null);
    // The job's own employer_name/logo are a snapshot taken at posting time
    // (see EmployerDashboard's handleCreateJob) — this is the live company
    // profile, fetched by the same employer_id the company link navigates to,
    // so the name shown here never drifts from that page.
    const [employerProfile, setEmployerProfile] = useState<EmployerProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [hasApplied, setHasApplied] = useState(false);
    const [justApplied, setJustApplied] = useState(false);
    // Worker-only: powers the skill match (see utils/jobMatch.ts).
    const [workerProfile, setWorkerProfile] = useState<WorkerProfile | null>(null);
    const [addingSkill, setAddingSkill] = useState<string | null>(null);
    const [showEnglish, setShowEnglish] = useState(false);
    const { apply, openWhatsApp, applyingId, applyDialog } = useApply(() => {
        setHasApplied(true);
        setJustApplied(true);
    });

    const fetchJob = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        try {
            const isWorker = user && user.role === UserRole.WORKER;
            const [jobData, applications, profile] = await Promise.all([
                getJobById(id),
                isWorker ? getWorkerApplications(user!.id) : Promise.resolve([]),
                isWorker ? getWorkerProfile(user!.id) : Promise.resolve(null),
            ]);

            if (jobData) {
                setJob(jobData);
                getEmployerProfile(jobData.employer_id).then(setEmployerProfile);
            } else {
                console.error("Job not found");
            }

            setHasApplied(applications.some(app => app.job_id === id && app.status !== 'Withdrawn'));
            setWorkerProfile(profile);
        } catch (error) {
            console.error("Error fetching job:", error);
        } finally {
            setLoading(false);
        }
    }, [id, user]);

    useEffect(() => {
        fetchJob();
    }, [fetchJob]);

    // Adds a missing-but-required skill as a tag under the worker's primary
    // skill (or their first skill if none is flagged primary). Only offered
    // once a Skill Passport already exists — a fresh upsert from this panel
    // with just a skill tag would be missing required profile fields
    // (full_name, trade_or_skill, etc.) and fail the DB's NOT NULL checks.
    const handleAddSkill = async (skillName: string) => {
        if (!user || !workerProfile || !workerProfile.skills || workerProfile.skills.length === 0) return;
        setAddingSkill(skillName);
        try {
            const skills = [...workerProfile.skills];
            const targetIndex = Math.max(0, skills.findIndex(s => s.isPrimary));
            skills[targetIndex] = { ...skills[targetIndex], tags: { ...skills[targetIndex].tags, [skillName]: true } };
            const updatedProfile = { ...workerProfile, skills };
            await saveWorkerProfile(updatedProfile);
            setWorkerProfile(updatedProfile);
            showToast(t('jobDetail.skillAdded', { skill: skillName }), 'success');
        } catch (error) {
            console.error('Error adding skill:', error);
            showToast(t('jobDetail.skillAddFailed'), 'error');
        } finally {
            setAddingSkill(null);
        }
    };

    if (loading) {
        return (
            <div className="flex min-h-[60vh] items-center justify-center">
                <Spinner size="lg" />
            </div>
        );
    }

    if (!job) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
                <h1 className="text-2xl font-bold">{t('jobDetail.jobNotFound')}</h1>
                <Button onClick={() => navigate('/jobs')}>{t('jobDetail.backToJobs')}</Button>
            </div>
        );
    }

    const text = localizeJob(job, showEnglish ? 'en' : locale);
    const hasTranslation = localizeJob(job, locale).isTranslated;
    const isWorkerViewer = user?.role === UserRole.WORKER;
    const hasSkills = !!workerProfile?.skills?.length;
    const skillMatch = isWorkerViewer ? computeSkillMatch(text.required_skills, flattenWorkerSkills(workerProfile)) : null;
    const companyName = employerProfile?.company_name || job.employer_name;
    const openPositions = job.available_positions;

    const whatsappHref = job.whatsapp_number
        ? `https://wa.me/${job.whatsapp_number.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
              `Hi, I'd like to apply for the ${job.title} position${job.employer_name ? ` at ${job.employer_name}` : ''}.`
          )}`
        : null;

    const actions = (
        <div className="flex gap-2 lg:flex-col">
            {hasApplied ? (
                <p className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-success/10 px-4 font-semibold text-success lg:flex-none">
                    <CheckCircle2 size={20} aria-hidden="true" /> {t('jobDetail.alreadyApplied')}
                </p>
            ) : (
                <Button size="lg" className="flex-1 whitespace-normal leading-tight lg:flex-none" disabled={applyingId === job.id} onClick={() => apply(job)}>
                    {applyingId === job.id ? t('jobSearch.submitting') : (
                        <>
                            <span className="sm:hidden">{t('jobSearch.applyNow')}</span>
                            <span className="hidden sm:inline">{t('jobDetail.applyForPosition')}</span>
                        </>
                    )}
                </Button>
            )}
            {whatsappHref && (
                <Button
                    variant="outline"
                    size="lg"
                    className="px-4"
                    aria-label={t('jobDetail.whatsappToApply')}
                    onClick={() => openWhatsApp(job, whatsappHref)}
                >
                    <MessageCircle aria-hidden="true" />
                    <span className="sm:hidden">WhatsApp</span>
                    <span className="hidden sm:inline">{t('jobDetail.whatsappToApply')}</span>
                </Button>
            )}
        </div>
    );

    return (
        <div className="bg-muted">
            {applyDialog}
            <div className="mx-auto max-w-5xl px-4 pt-4 sm:px-6 sm:pt-6 lg:pb-12">
                <Button variant="ghost" className="-ml-3 mb-2 px-3 text-muted-foreground" onClick={() => navigate(-1)}>
                    <ArrowLeft aria-hidden="true" /> {t('jobDetail.back')}
                </Button>

                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
                    <div className="space-y-4">
                        {justApplied && (
                            <Card className="border-success/40" role="status">
                                <CardContent className="!p-5">
                                    <h2 className="flex items-center gap-2 text-lg font-bold text-success">
                                        <CheckCircle2 size={22} aria-hidden="true" /> {t('jobSearch.notifySuccess')}
                                    </h2>
                                    <p className="mt-1">{t('apply.nextStep')}</p>
                                    <Button asChild variant="outline" className="mt-4 h-auto min-h-[2.75rem] whitespace-normal">
                                        <Link to="/worker/dashboard">{t('apply.nextStepCta')}</Link>
                                    </Button>
                                </CardContent>
                            </Card>
                        )}

                        <Card>
                            <CardContent className="!p-5 sm:!p-6">
                                <Link
                                    to={`/employer/profile/${job.employer_id}`}
                                    className="inline-flex min-h-[2.75rem] items-center gap-3 rounded-lg font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                    {employerProfile?.company_logo_url ? (
                                        <img src={employerProfile.company_logo_url} alt="" className="h-11 w-11 shrink-0 rounded-lg border bg-white object-contain p-0.5" />
                                    ) : (
                                        <span className="grid h-11 w-11 shrink-0 place-content-center rounded-lg bg-accent text-accent-foreground">
                                            <Building2 size={22} aria-hidden="true" />
                                        </span>
                                    )}
                                    {companyName}
                                </Link>
                                <h1 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{text.title}</h1>

                                {hasTranslation && (
                                    <div className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                                        <Languages size={16} aria-hidden="true" />
                                        <span>{t('jobDetail.autoTranslated')}</span>
                                        <Button variant="link" className="px-1" onClick={() => setShowEnglish(prev => !prev)}>
                                            {showEnglish ? t('jobDetail.showTranslation') : t('jobDetail.showEnglish')}
                                        </Button>
                                    </div>
                                )}

                                <ul className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                                    <Fact icon={Wallet}>
                                        <strong className="font-semibold">
                                            {isSalaryDisclosed(job.salary_min, job.salary_max)
                                                ? `${formatSalaryRange(job.salary_min, job.salary_max, job.country)} ${t('common.perYear')}`
                                                : t('common.salaryNotDisclosed')}
                                        </strong>
                                    </Fact>
                                    <Fact icon={MapPin}>{[job.location, job.country].filter(Boolean).join(', ')}</Fact>
                                    {text.shift_schedule && <Fact icon={Clock}>{text.shift_schedule}</Fact>}
                                    {openPositions !== undefined && (
                                        <Fact icon={Users}>{t('jobDetail.positionsFilled', { filled: job.positions_filled ?? 0, total: openPositions })}</Fact>
                                    )}
                                    {job.transport_provided && <Fact icon={Bus}>{job.transport_details || t('jobDetail.transportProvided')}</Fact>}
                                    {job.accommodation_provided && <Fact icon={Home}>{job.accommodation_details || t('jobDetail.accommodationProvided')}</Fact>}
                                    {text.perks && <Fact icon={Gift}>{text.perks}</Fact>}
                                </ul>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardContent className="!p-5 sm:!p-6">
                                <h2 className="text-lg font-bold">{t('jobDetail.jobDescription')}</h2>
                                <p className="mt-3 max-w-prose whitespace-pre-wrap leading-relaxed">{text.description}</p>
                            </CardContent>
                        </Card>

                        {text.required_skills.length > 0 && (
                            <Card>
                                <CardContent className="!p-5 sm:!p-6">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h2 className="text-lg font-bold">{t('jobDetail.requiredSkills')}</h2>
                                        {skillMatch && hasSkills && <Badge>{t('jobDetail.skillMatchPercent', { percent: skillMatch.percent })}</Badge>}
                                    </div>

                                    <ul className="mt-3 flex flex-wrap gap-2">
                                        {(skillMatch && hasSkills ? skillMatch.matched : text.required_skills).map(skill => (
                                            <li key={skill}>
                                                <Badge variant={hasSkills ? 'success' : 'secondary'} className="gap-1.5 whitespace-normal px-3 py-1.5 text-sm">
                                                    {hasSkills && <Check size={14} aria-hidden="true" />} {skill}
                                                </Badge>
                                            </li>
                                        ))}
                                    </ul>

                                    {skillMatch && hasSkills && (skillMatch.missing.length === 0 ? (
                                        <p className="mt-4 font-medium text-success">{t('jobDetail.allSkillsMatched')}</p>
                                    ) : (
                                        <>
                                            <p className="mt-5 text-sm font-medium text-muted-foreground">{t('jobDetail.addTheseSkills')}</p>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                {skillMatch.missing.map(skill => (
                                                    <Button
                                                        key={skill}
                                                        variant="outline"
                                                        className="h-auto min-h-[2.75rem] whitespace-normal rounded-full px-4 text-left"
                                                        disabled={addingSkill !== null}
                                                        onClick={() => handleAddSkill(skill)}
                                                    >
                                                        <Plus className={addingSkill === skill ? 'animate-spin' : ''} aria-hidden="true" /> {skill}
                                                    </Button>
                                                ))}
                                            </div>
                                        </>
                                    ))}

                                    {isWorkerViewer && !hasSkills && (
                                        <div className="mt-5 rounded-xl bg-accent p-4 text-accent-foreground">
                                            <p>{t('jobDetail.buildPassportPrompt')}</p>
                                            <Link to="/worker/dashboard" className="mt-1 inline-flex min-h-[2.75rem] items-center font-bold underline-offset-4 hover:underline">
                                                {t('jobDetail.buildPassportCta')}
                                            </Link>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        )}
                    </div>

                    <Card className="sticky top-40 hidden lg:block">
                        <CardContent className="space-y-3 !p-5">
                            {actions}
                            <p className="text-sm text-muted-foreground">{t('apply.whatEmployerSees')}</p>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Phones and tablets: Apply stays under the thumb while reading. */}
            <div className="sticky bottom-0 z-40 mt-4 border-t bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 lg:hidden">
                {actions}
            </div>
        </div>
    );
}
