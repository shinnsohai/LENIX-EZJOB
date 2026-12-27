import React from 'react';
import { Camera, Download, FileText, Pencil, Plus } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import VideoEmbed from '../ui/VideoEmbed';
import PrivateFileLink from '../PrivateFileLink';
import { useQrCode } from './SharePassport';
import { videoLink } from '../../utils/videoLink';
import type { Certification, Project, UserSkill, WorkerProfile } from '../../types';

/** What the worker tapped to change. */
export type EditTarget =
    | { kind: 'basics' | 'photo' | 'cv' | 'videos' | 'about' }
    | { kind: 'trade'; index?: number }
    | { kind: 'cert'; cert?: Certification }
    | { kind: 'work'; project?: Project };

interface PassportLayoutProps {
    profile: WorkerProfile;
    projects: Project[];
    certs: Certification[];
    /** The worker's own share link; printed as a QR code when there is one. */
    shareUrl: string | null;
    /** Buttons in the header, before "Save as PDF". */
    actions?: React.ReactNode;
    /** Only on the worker's own passport: turns every section editable. */
    onEdit?: (target: EditTarget) => void;
    /** Owner-only cards, placed under the header and at the end of the side column. */
    notice?: React.ReactNode;
    sidePanel?: React.ReactNode;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export const tagNames = (skill: UserSkill): string[] =>
    Object.entries(skill.tags ?? {}).filter(([, on]) => on).map(([name]) => name);

const expiry = (date: string | null): { text: string; variant: BadgeProps['variant'] } => {
    if (!date) return { text: 'No expiry date', variant: 'secondary' };
    const end = new Date(`${date}T23:59:59`);
    if (isNaN(end.getTime())) return { text: 'Expiry date unclear', variant: 'secondary' };
    const day = end.toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' });
    const daysLeft = (end.getTime() - Date.now()) / 864e5;
    if (daysLeft < 0) return { text: `Expired ${day}`, variant: 'destructive' };
    if (daysLeft < 90) return { text: `Expires soon: ${day}`, variant: 'warning' };
    return { text: `Valid until ${day}`, variant: 'success' };
};

const EditButton: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
    <Button variant="ghost" size="icon" className="-mr-2 shrink-0 text-muted-foreground" aria-label={label} onClick={onClick}>
        <Pencil aria-hidden="true" />
    </Button>
);

const Section: React.FC<{ title: string; action?: React.ReactNode; printHide?: boolean; children: React.ReactNode }> = ({ title, action, printHide, children }) => (
    <Card data-print-hide={printHide || undefined}>
        <CardHeader className="min-h-[4.25rem] flex-row items-center justify-between gap-3 space-y-0 py-3 sm:py-3">
            <h2 className="text-lg font-bold leading-tight">{title}</h2>
            {action}
        </CardHeader>
        <CardContent>{children}</CardContent>
    </Card>
);

/** Tells the worker why a section is worth filling in, and opens it. */
const EmptySection: React.FC<{ text: string; button: string; onClick: () => void }> = ({ text, button, onClick }) => (
    <div data-print-hide className="rounded-2xl border border-dashed border-input p-5 text-center">
        <p className="text-sm text-muted-foreground">{text}</p>
        <Button variant="secondary" className="mt-3" onClick={onClick}><Plus aria-hidden="true" /> {button}</Button>
    </div>
);

/** The Skill Passport. Workers and employers see the same page, so workers
 * always know what they are showing; `onEdit` adds the worker's controls. */
export default function PassportLayout({ profile, projects, certs, shareUrl, actions, onEdit, notice, sidePanel }: PassportLayoutProps) {
    const qr = useQrCode(shareUrl);
    const skills = profile.skills ?? [];
    const mainTrade = skills.find(s => s.isPrimary) ?? skills[0];
    const skillCount = new Set(skills.flatMap(tagNames)).size;
    const videos = [
        { title: 'Introduction', url: videoLink(profile.media_links?.intro_video_url) },
        { title: 'Skills at work', url: videoLink(profile.media_links?.skill_video_url) },
    ].filter((v): v is { title: string; url: string } => !!v.url);

    const facts: [string, string][] = [
        [plural(profile.experience_years, 'year'), 'Experience'],
        profile.experience_in_country > 0
            ? [plural(profile.experience_in_country, 'year'), 'In Singapore']
            : [String(skillCount), 'Skills'],
        [String(certs.length), 'Certificates'],
    ];

    const addButton = (label: string, target: EditTarget) => onEdit && (
        <Button variant="ghost" className="-mr-2 text-primary" onClick={() => onEdit(target)}><Plus aria-hidden="true" /> {label}</Button>
    );
    const notAdded = <p className="text-sm text-muted-foreground">Nothing added yet.</p>;

    return (
        <div className="min-h-screen bg-muted print:bg-white">
            <div id="passport-print-root" className="mx-auto max-w-5xl space-y-4 px-4 py-4 sm:px-6 sm:py-8">
                {/* Shown on paper only. Always the light-theme logos, as paper is white. */}
                <div id="pdf-header" className="hidden border-b pb-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <img src="/assets/ezjob-logo-light.png" alt="EZJOB" width={310} height={100} className="h-9 w-auto" />
                        <span className="text-base font-semibold">by</span>
                        <img src="/assets/lenix-logo-light.png" alt="LENIX" width={260} height={100} className="h-7 w-auto" />
                    </div>
                    {shareUrl && (
                        <div className="mt-4 flex items-center gap-3">
                            {qr && <img src={qr} alt="QR code for this Skill Passport" className="h-20 w-20 shrink-0" />}
                            <div className="min-w-0">
                                <p className="text-xs">See this Skill Passport online</p>
                                <a href={shareUrl} className="break-all text-xs underline">{shareUrl}</a>
                            </div>
                        </div>
                    )}
                </div>

                <Card className="overflow-hidden">
                    <div className="flex h-24 items-start justify-between gap-3 bg-gradient-to-r from-cyan-700 to-blue-700 px-5 pt-4 text-sm font-semibold text-white sm:px-6">
                        <span>Skill Passport</span>
                        <span className="font-mono text-xs font-normal leading-5">{`LENIX-WSP-${profile.id.slice(0, 8).toUpperCase()}`}</span>
                    </div>
                    <div className="px-5 pb-5 sm:px-6 sm:pb-6">
                        <div className="-mt-12 flex items-end justify-between gap-3">
                            <div className="relative">
                                <Avatar className="h-28 w-28 rounded-3xl border-4 border-card bg-card">
                                    <AvatarImage src={profile.photo_url || undefined} alt={`Photo of ${profile.full_name}`} className="object-cover" />
                                    <AvatarFallback className="rounded-2xl bg-accent text-4xl font-extrabold text-accent-foreground">
                                        {profile.full_name.trim().charAt(0).toUpperCase() || '?'}
                                    </AvatarFallback>
                                </Avatar>
                                {onEdit && (
                                    <Button size="icon" className="absolute -bottom-2 -right-2 rounded-full border-4 border-card shadow-none" aria-label={profile.photo_url ? 'Change photo' : 'Add a photo'} onClick={() => onEdit({ kind: 'photo' })}>
                                        <Camera aria-hidden="true" />
                                    </Button>
                                )}
                            </div>
                            {onEdit && (
                                <Button variant="outline" onClick={() => onEdit({ kind: 'basics' })}><Pencil aria-hidden="true" /> Edit</Button>
                            )}
                        </div>

                        <h1 className="mt-4 break-words text-2xl font-extrabold tracking-tight sm:text-3xl">{profile.full_name}</h1>
                        <p className="mt-1 text-lg text-muted-foreground">{mainTrade?.trade ?? 'Skilled worker'}</p>
                        {profile.history?.work_pass && <Badge variant="secondary" className="mt-3">{profile.history.work_pass}</Badge>}

                        <dl className="mt-5 grid grid-cols-3 divide-x rounded-2xl border">
                            {facts.map(([value, label]) => (
                                <div key={label} className="flex flex-col-reverse px-2 py-3 text-center">
                                    <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
                                    <dd className="text-lg font-bold sm:text-xl">{value}</dd>
                                </div>
                            ))}
                        </dl>

                        <div data-print-hide className="mt-5 flex flex-wrap gap-2">
                            {actions}
                            <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => window.print()}><Download aria-hidden="true" /> Save as PDF</Button>
                        </div>
                    </div>
                </Card>

                {notice}

                <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
                    <div className="space-y-4 lg:col-span-2">
                        <Section title="Trades and skills" action={skills.length < 10 && addButton('Add trade', { kind: 'trade' })}>
                            <div className="divide-y">
                                {skills.length === 0 && notAdded}
                                {skills.map((skill, index) => (
                                    <div key={`${skill.trade}-${index}`} className="flex items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                                        <div className="min-w-0">
                                            <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                                                {skill.trade}
                                                {skill === mainTrade && skills.length > 1 && <Badge>Main trade</Badge>}
                                            </h3>
                                            {tagNames(skill).length > 0 ? (
                                                <ul className="mt-2 flex flex-wrap gap-1.5">
                                                    {tagNames(skill).map(tag => (
                                                        <li key={tag}><Badge variant="secondary" className="whitespace-normal font-medium">{tag.replace(/_/g, ' ')}</Badge></li>
                                                    ))}
                                                </ul>
                                            ) : onEdit && (
                                                <Button data-print-hide variant="secondary" className="mt-3" onClick={() => onEdit({ kind: 'trade', index })}>
                                                    <Plus aria-hidden="true" /> Choose your skills
                                                </Button>
                                            )}
                                        </div>
                                        {onEdit && <EditButton label={`Edit ${skill.trade}`} onClick={() => onEdit({ kind: 'trade', index })} />}
                                    </div>
                                ))}
                            </div>
                        </Section>

                        <Section title="Certificates" action={certs.length > 0 && addButton('Add', { kind: 'cert' })}>
                            {certs.length === 0 ? (onEdit
                                ? <EmptySection text="Safety, trade and licence certificates. A clear phone photo is enough." button="Add a certificate" onClick={() => onEdit({ kind: 'cert' })} />
                                : notAdded
                            ) : (
                                <ul className="divide-y">
                                    {certs.map(cert => {
                                        const { text, variant } = expiry(cert.expiry_date);
                                        return (
                                            <li key={cert.id ?? cert.cert_name} className="flex items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                                                <div className="min-w-0">
                                                    <h3 className="break-words font-semibold">{cert.cert_name}</h3>
                                                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                                                        <Badge variant={variant}>{text}</Badge>
                                                        {cert.document_url && (
                                                            <PrivateFileLink storedUrl={cert.document_url} className="inline-flex min-h-[2.75rem] items-center text-sm font-semibold text-primary hover:underline">
                                                                View certificate
                                                            </PrivateFileLink>
                                                        )}
                                                    </div>
                                                </div>
                                                {onEdit && <EditButton label={`Edit ${cert.cert_name}`} onClick={() => onEdit({ kind: 'cert', cert })} />}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </Section>

                        <Section title="Work history" action={projects.length > 0 && addButton('Add', { kind: 'work' })}>
                            {projects.length === 0 ? (onEdit
                                ? <EmptySection text="Companies and projects you have worked on, newest first." button="Add a job or project" onClick={() => onEdit({ kind: 'work' })} />
                                : notAdded
                            ) : (
                                <ol className="ml-1.5 space-y-6 border-l-2 pl-5">
                                    {projects.map(project => (
                                        <li key={project.id ?? project.project_name} className="relative flex items-start justify-between gap-3">
                                            <span className="absolute -left-[1.6875rem] top-1.5 h-3 w-3 rounded-full border-2 border-primary bg-card" aria-hidden="true" />
                                            <div className="min-w-0">
                                                <h3 className="break-words font-semibold">{project.role}</h3>
                                                <p className="break-words text-sm text-muted-foreground">
                                                    {project.project_name}
                                                    {project.year_start ? ` · ${project.year_start} to ${project.year_end || 'now'}` : ''}
                                                </p>
                                                {project.description && <p className="mt-2 whitespace-pre-line break-words text-sm">{project.description}</p>}
                                            </div>
                                            {onEdit && <EditButton label={`Edit ${project.role} at ${project.project_name}`} onClick={() => onEdit({ kind: 'work', project })} />}
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </Section>
                    </div>

                    <div className="space-y-4">
                        {(onEdit || profile.bio) && (
                            <Section title="About me" action={onEdit && profile.bio && <EditButton label="Edit about me" onClick={() => onEdit({ kind: 'about' })} />}>
                                {profile.bio
                                    ? <p className="whitespace-pre-line break-words">{profile.bio}</p>
                                    : <EmptySection text="A few lines in your own words." button="Write about yourself" onClick={() => onEdit?.({ kind: 'about' })} />}
                            </Section>
                        )}

                        {(onEdit || profile.cv_url || profile.has_cv) && (
                            <Section title="CV" printHide action={onEdit && profile.cv_url && <EditButton label="Change CV" onClick={() => onEdit({ kind: 'cv' })} />}>
                                {profile.cv_url ? (
                                    <PrivateFileLink storedUrl={profile.cv_url} className={buttonVariants({ variant: 'outline', className: 'w-full' })}>
                                        <FileText aria-hidden="true" /> View CV
                                    </PrivateFileLink>
                                ) : onEdit ? (
                                    <EmptySection text="Only employers you apply to can open it." button="Upload your CV" onClick={() => onEdit({ kind: 'cv' })} />
                                ) : (
                                    <p className="text-sm text-muted-foreground">Available to employers this worker applies to.</p>
                                )}
                            </Section>
                        )}

                        {(onEdit || videos.length > 0) && (
                            <Section title="Videos" printHide action={onEdit && videos.length > 0 && <EditButton label="Edit videos" onClick={() => onEdit({ kind: 'videos' })} />}>
                                {videos.length > 0 ? (
                                    <div className="space-y-5">
                                        {videos.map(video => (
                                            <div key={video.title}>
                                                <h3 className="mb-2 text-sm font-semibold">{video.title}</h3>
                                                <VideoEmbed url={video.url} label={video.title.toLowerCase()} />
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <EmptySection text="Show your work from YouTube, TikTok, Instagram or Facebook." button="Add a video link" onClick={() => onEdit?.({ kind: 'videos' })} />
                                )}
                            </Section>
                        )}

                        {sidePanel}
                    </div>
                </div>
            </div>
        </div>
    );
}
