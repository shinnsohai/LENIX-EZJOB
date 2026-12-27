import React, { useId, useRef, useState } from 'react';
import { FileCheck, Loader2, Plus, Upload } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Chip, FormError, FormField, parseYears } from '../FormField';
import TradePicker from './TradePicker';
import WorkPassChoice from './WorkPassChoice';
import { tagNames, type EditTarget } from './PassportLayout';
import { SECTORS } from '../../data/tradeCategories';
import { shrinkImage } from '../../utils/shrinkImage';
import { videoLink } from '../../utils/videoLink';
import type { Certification, Project, UserSkill, WorkerProfile } from '../../types';

type WorkerBucket = 'worker-photos' | 'worker-cvs' | 'worker-cert-docs';

/** Where the edits go. Each one resolves once saved, and throws if it wasn't. */
export interface PassportStore {
    profile: WorkerProfile;
    saveProfile: (fields: Partial<WorkerProfile>) => Promise<void>;
    saveCert: (cert: Certification) => Promise<void>;
    removeCert: (cert: Certification) => Promise<void>;
    saveWork: (project: Project) => Promise<void>;
    removeWork: (project: Project) => Promise<void>;
    upload: (bucket: WorkerBucket, file: File) => Promise<string>;
    removeFile: (storedUrl: string | null | undefined) => Promise<void>;
}

/** Something the worker can put right; its message is shown as it is. */
class InputProblem extends Error {}

const MAX_FILE_MB = 5;
const MAX_TAGS = 20;
const IMAGE_TYPES = 'image/jpeg,image/png,image/webp';

const EditSheet: React.FC<{
    title: string;
    description?: string;
    onSave: () => Promise<void>;
    onClose: () => void;
    /** Wording and action for the delete button, if this can be deleted. */
    remove?: { button: string; question: string; action: () => Promise<void> };
    children: React.ReactNode;
}> = ({ title, description, onSave, onClose, remove, children }) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirming, setConfirming] = useState(false);

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await action();
            onClose();
        } catch (e) {
            if (!(e instanceof InputProblem)) console.error('Could not save:', e);
            setError(e instanceof InputProblem ? e.message : "This wasn't saved. Check your connection and try again.");
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
            <DialogContent
                // A tap beside the sheet must not throw away what was typed.
                onInteractOutside={e => e.preventDefault()}
                // Don't pop the phone keyboard up before the worker has read the sheet.
                onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
                className="focus:outline-none"
                {...(description ? {} : { 'aria-describedby': undefined })}
            >
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {description && <DialogDescription>{description}</DialogDescription>}
                </DialogHeader>
                <form noValidate className="-mb-8 min-w-0 space-y-5 sm:-mb-6" onSubmit={e => { e.preventDefault(); run(onSave); }}>
                    {children}
                    <div className="sticky bottom-0 -mx-5 space-y-3 border-t bg-card px-5 pb-6 pt-4 sm:-mx-6 sm:px-6">
                        {error && <FormError>{error}</FormError>}
                        {confirming && remove ? (
                            <>
                                <p role="alert" className="font-semibold">{remove.question}</p>
                                <div className="flex gap-2">
                                    <Button size="lg" variant="outline" className="flex-1" disabled={busy} onClick={() => setConfirming(false)} type="button">Keep it</Button>
                                    <Button size="lg" variant="destructive" className="flex-1" disabled={busy} onClick={() => run(remove.action)} type="button">
                                        {busy && <Loader2 className="animate-spin" aria-hidden="true" />} {remove.button}
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <div className="flex gap-2">
                                {remove && <Button size="lg" variant="ghost" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => setConfirming(true)} type="button">{remove.button}</Button>}
                                <Button size="lg" className="flex-1" disabled={busy} type="submit">
                                    {busy && <Loader2 className="animate-spin" aria-hidden="true" />} {busy ? 'Saving…' : 'Save'}
                                </Button>
                            </div>
                        )}
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
};

const FilePicker: React.FC<{ accept: string; button: string; chosen: string | null; onPick: (file: File) => void }> = ({ accept, button, chosen, onPick }) => {
    const input = useRef<HTMLInputElement>(null);
    return (
        <div>
            <input
                ref={input}
                type="file"
                accept={accept}
                className="hidden"
                onChange={e => {
                    const file = e.target.files?.[0];
                    e.target.value = ''; // so the same file can be picked again
                    if (file) onPick(file);
                }}
            />
            <Button type="button" variant="outline" size="lg" className="w-full" onClick={() => input.current?.click()}>
                <Upload aria-hidden="true" /> {button}
            </Button>
            {chosen && (
                <p className="mt-2 flex items-center gap-2 text-sm font-medium text-success">
                    <FileCheck size={18} className="shrink-0" aria-hidden="true" /> <span className="min-w-0 break-all">{chosen}</span>
                </p>
            )}
        </div>
    );
};

const readyToUpload = async (file: File, types: RegExp, wanted: string): Promise<File> => {
    if (!types.test(file.name)) throw new InputProblem(`Please choose ${wanted}.`);
    const ready = await shrinkImage(file);
    if (ready.size > MAX_FILE_MB * 1024 * 1024) throw new InputProblem(`This file is over ${MAX_FILE_MB} MB. Please choose a smaller one.`);
    return ready;
};

interface SheetProps {
    store: PassportStore;
    onClose: () => void;
}

const BasicsSheet: React.FC<SheetProps> = ({ store: { profile, saveProfile }, onClose }) => {
    const [name, setName] = useState(profile.full_name);
    const [years, setYears] = useState(String(profile.experience_years));
    const [localYears, setLocalYears] = useState(String(profile.experience_in_country));
    const [pass, setPass] = useState(profile.history?.work_pass ?? '');

    const save = async () => {
        const total = parseYears(years);
        const local = parseYears(localYears || '0');
        if (!name.trim()) throw new InputProblem('Please enter your name.');
        if (total === null || local === null) throw new InputProblem('Please enter years as a whole number, for example 5.');
        if (local > total) throw new InputProblem("Years in Singapore can't be more than your total years.");
        await saveProfile({
            full_name: name.trim(),
            experience_years: total,
            experience_in_country: local,
            history: { ...profile.history, work_pass: pass || undefined },
        });
    };

    return (
        <EditSheet title="Your details" onSave={save} onClose={onClose}>
            <FormField id="edit-name" label="Full name" autoComplete="name" maxLength={100} value={name} onChange={e => setName(e.target.value)} />
            <div className="grid grid-cols-2 items-end gap-3">
                <FormField id="edit-years" label="Years of experience" inputMode="numeric" maxLength={2} value={years} onChange={e => setYears(e.target.value)} />
                <FormField id="edit-local-years" label="Years in Singapore" inputMode="numeric" maxLength={2} value={localYears} onChange={e => setLocalYears(e.target.value)} />
            </div>
            <WorkPassChoice value={pass} onChange={setPass} />
        </EditSheet>
    );
};

const PhotoSheet: React.FC<SheetProps> = ({ store: { profile, saveProfile, upload, removeFile }, onClose }) => {
    const [picked, setPicked] = useState<{ file: File; preview: string } | null>(null);

    const save = async () => {
        if (!picked) throw new InputProblem('Please choose a photo first.');
        const file = await readyToUpload(picked.file, /\.(jpe?g|png|webp)$/i, 'a JPG, PNG or WEBP photo');
        await saveProfile({ photo_url: await upload('worker-photos', file) });
        await removeFile(profile.photo_url);
    };

    return (
        <EditSheet
            title="Your photo"
            description="A clear photo of your face, without a helmet or sunglasses."
            onSave={save}
            onClose={onClose}
            remove={profile.photo_url ? {
                button: 'Remove',
                question: 'Remove your photo?',
                action: async () => { await saveProfile({ photo_url: '' }); await removeFile(profile.photo_url); },
            } : undefined}
        >
            <Avatar className="mx-auto h-40 w-40 rounded-3xl">
                <AvatarImage src={picked?.preview ?? (profile.photo_url || undefined)} alt="Your photo" className="object-cover" />
                <AvatarFallback className="rounded-3xl bg-accent text-5xl font-extrabold text-accent-foreground">{profile.full_name.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <FilePicker accept={IMAGE_TYPES} button={picked || profile.photo_url ? 'Choose another photo' : 'Choose a photo'} chosen={picked?.file.name ?? null}
                onPick={file => {
                    if (picked) URL.revokeObjectURL(picked.preview);
                    setPicked({ file, preview: URL.createObjectURL(file) });
                }}
            />
        </EditSheet>
    );
};

const TradeSheet: React.FC<SheetProps & { index?: number }> = ({ store: { profile, saveProfile }, onClose, index }) => {
    const skills = profile.skills ?? [];
    const current = index === undefined ? undefined : skills[index];
    const isMain = current ? current.isPrimary || skills.length === 1 : skills.length === 0;
    const [trade, setTrade] = useState(current?.trade ?? '');
    const [tags, setTags] = useState<string[]>(current ? tagNames(current) : []);
    const [own, setOwn] = useState('');
    const [makeMain, setMakeMain] = useState(isMain);

    const listed = SECTORS.flatMap(s => s.categories).flatMap(c => c.trades).find(item => item.name === trade)?.skills ?? [];
    const choices = [...new Set([...listed, ...tags])];
    const full = tags.length >= MAX_TAGS;

    const toggle = (tag: string) => setTags(prev => prev.includes(tag) ? prev.filter(x => x !== tag) : full ? prev : [...prev, tag]);
    const addOwn = () => {
        const tag = own.trim();
        if (!tag || full) return;
        const same = choices.find(c => c.toLowerCase() === tag.toLowerCase()) ?? tag;
        if (!tags.includes(same)) toggle(same);
        setOwn('');
    };

    // Search and older screens read the main trade from its own two columns.
    const saveSkills = (next: UserSkill[]) => {
        const main = next.find(s => s.isPrimary) ?? next[0];
        const ordered = next.map(s => ({ ...s, isPrimary: s === main }));
        return saveProfile({ skills: ordered, trade_or_skill: main.trade, trade_specifics: main.tags });
    };

    const save = async () => {
        if (!trade) throw new InputProblem('Please choose a trade.');
        if (skills.some((s, i) => i !== index && s.trade === trade)) throw new InputProblem(`${trade} is already in your passport.`);
        const typed = own.trim();
        const all = typed && !tags.includes(typed) && !full ? [...tags, typed] : tags;
        const edited: UserSkill = { trade, tags: Object.fromEntries(all.map(tag => [tag, true])), isPrimary: makeMain };
        const others = skills.map(s => makeMain ? { ...s, isPrimary: false } : s);
        await saveSkills(index === undefined ? [...others, edited] : others.map((s, i) => i === index ? edited : s));
    };

    return (
        <EditSheet
            title={current ? 'Edit trade' : 'Add a trade'}
            onSave={save}
            onClose={onClose}
            remove={current && skills.length > 1 ? {
                button: 'Remove',
                question: `Remove ${current.trade} and its skills?`,
                action: () => saveSkills(skills.filter((_, i) => i !== index)),
            } : undefined}
        >
            <div>
                <Label htmlFor="edit-trade" className="text-sm font-semibold">Trade</Label>
                <div className="mt-2">
                    <TradePicker id="edit-trade" value={trade} onChange={next => { if (next !== trade) { setTrade(next); setTags([]); } }} />
                </div>
            </div>
            {trade && (
                <div role="group" aria-labelledby="edit-skills-label">
                    <p id="edit-skills-label" className="text-sm font-semibold">What can you do?</p>
                    <p className="mt-1 text-sm text-muted-foreground">Tap everything you can do well. Jobs are matched to these.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        {choices.map(tag => <Chip key={tag} on={tags.includes(tag)} onClick={() => toggle(tag)}>{tag.replace(/_/g, ' ')}</Chip>)}
                    </div>
                    <div className="mt-3 flex gap-2">
                        <Input
                            aria-label="Another skill"
                            placeholder="Another skill"
                            maxLength={60}
                            value={own}
                            onChange={e => setOwn(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } }}
                        />
                        <Button type="button" variant="secondary" disabled={!own.trim() || full} onClick={addOwn}><Plus aria-hidden="true" /> Add</Button>
                    </div>
                    {full && <p className="mt-2 text-sm text-muted-foreground">That's the most you can choose ({MAX_TAGS}).</p>}
                </div>
            )}
            {!isMain && (
                <div className="flex items-center justify-between gap-4 rounded-2xl border p-4">
                    <Label htmlFor="edit-main" className="text-base font-semibold">Make this my main trade</Label>
                    <Switch id="edit-main" checked={makeMain} onCheckedChange={setMakeMain} />
                </div>
            )}
        </EditSheet>
    );
};

const CertSheet: React.FC<SheetProps & { cert?: Certification }> = ({ store: { saveCert, removeCert, upload, removeFile }, onClose, cert }) => {
    const [name, setName] = useState(cert?.cert_name ?? '');
    const [expires, setExpires] = useState(cert?.expiry_date ?? '');
    const [noExpiry, setNoExpiry] = useState(!!cert && !cert.expiry_date);
    const [file, setFile] = useState<File | null>(null);
    const noExpiryId = useId();

    const save = async () => {
        if (!name.trim()) throw new InputProblem('Please enter the name of the certificate.');
        if (!noExpiry && !expires) throw new InputProblem('Please enter the expiry date, or tick "It doesn\'t expire".');
        const ready = file && await readyToUpload(file, /\.(jpe?g|png|webp|pdf)$/i, 'a photo or a PDF');
        await saveCert({
            id: cert?.id,
            cert_name: name.trim(),
            expiry_date: noExpiry ? null : expires,
            document_url: ready ? await upload('worker-cert-docs', ready) : cert?.document_url,
        });
        if (ready) await removeFile(cert?.document_url);
    };

    return (
        <EditSheet
            title={cert ? 'Edit certificate' : 'Add a certificate'}
            onSave={save}
            onClose={onClose}
            remove={cert && { button: 'Delete', question: `Delete ${cert.cert_name}?`, action: () => removeCert(cert) }}
        >
            <FormField id="cert-name" label="Certificate name" placeholder="e.g. Work at Height" maxLength={120} value={name} onChange={e => setName(e.target.value)} />
            <div>
                {!noExpiry && <FormField id="cert-expiry" label="Expiry date" type="date" value={expires} onChange={e => setExpires(e.target.value)} />}
                <div className="flex min-h-[2.75rem] items-center gap-3">
                    <Checkbox id={noExpiryId} checked={noExpiry} onCheckedChange={on => setNoExpiry(on === true)} />
                    <Label htmlFor={noExpiryId} className="py-3 text-base font-normal">It doesn't expire</Label>
                </div>
            </div>
            <div>
                <p className="mb-2 text-sm font-semibold">Photo or PDF of the certificate</p>
                <FilePicker accept={`${IMAGE_TYPES},application/pdf`} button={file || cert?.document_url ? 'Choose another file' : 'Choose a file'}
                    chosen={file?.name ?? (cert?.document_url ? 'File added' : null)} onPick={setFile} />
                <p className="mt-2 text-sm text-muted-foreground">Only employers you apply to can open it. Cover your NRIC or FIN number if it shows.</p>
            </div>
        </EditSheet>
    );
};

const WorkSheet: React.FC<SheetProps & { project?: Project }> = ({ store: { saveWork, removeWork }, onClose, project }) => {
    const [role, setRole] = useState(project?.role ?? '');
    const [place, setPlace] = useState(project?.project_name ?? '');
    const [from, setFrom] = useState(project?.year_start ? String(project.year_start) : '');
    const [to, setTo] = useState(project?.year_end ? String(project.year_end) : '');
    const [current, setCurrent] = useState(!!project && !project.year_end);
    const [details, setDetails] = useState(project?.description ?? '');
    const currentId = useId();

    const save = async () => {
        const thisYear = new Date().getFullYear();
        const year = (text: string) => /^\d{4}$/.test(text.trim()) && Number(text) >= 1950 && Number(text) <= thisYear ? Number(text) : null;
        const start = year(from);
        const end = current ? null : year(to);
        if (!role.trim()) throw new InputProblem('Please enter your job there.');
        if (!place.trim()) throw new InputProblem('Please enter the company or project.');
        if (start === null) throw new InputProblem('Please enter the year you started, for example 2021.');
        if (!current && end === null) throw new InputProblem('Please enter the year you finished, or tick "I still work here".');
        if (end !== null && end < start) throw new InputProblem("The year you finished can't be before the year you started.");
        await saveWork({ id: project?.id, role: role.trim(), project_name: place.trim(), year_start: start, year_end: end, description: details.trim() });
    };

    return (
        <EditSheet
            title={project ? 'Edit work history' : 'Add work history'}
            onSave={save}
            onClose={onClose}
            remove={project && { button: 'Delete', question: `Delete ${project.role} at ${project.project_name}?`, action: () => removeWork(project) }}
        >
            <FormField id="work-role" label="Your job" placeholder="e.g. Pipe welder" maxLength={100} value={role} onChange={e => setRole(e.target.value)} />
            <FormField id="work-place" label="Company or project" maxLength={120} value={place} onChange={e => setPlace(e.target.value)} />
            <div>
                <div className="grid grid-cols-2 gap-3">
                    <FormField id="work-from" label="Started (year)" inputMode="numeric" maxLength={4} value={from} onChange={e => setFrom(e.target.value)} />
                    {!current && <FormField id="work-to" label="Finished (year)" inputMode="numeric" maxLength={4} value={to} onChange={e => setTo(e.target.value)} />}
                </div>
                <div className="flex min-h-[2.75rem] items-center gap-3">
                    <Checkbox id={currentId} checked={current} onCheckedChange={on => setCurrent(on === true)} />
                    <Label htmlFor={currentId} className="py-3 text-base font-normal">I still work here</Label>
                </div>
            </div>
            <div>
                <Label htmlFor="work-details" className="text-sm font-semibold">What did you do? (optional)</Label>
                <Textarea id="work-details" className="mt-2" maxLength={1000} value={details} onChange={e => setDetails(e.target.value)} />
            </div>
        </EditSheet>
    );
};

const CvSheet: React.FC<SheetProps> = ({ store: { profile, saveProfile, upload, removeFile }, onClose }) => {
    const [file, setFile] = useState<File | null>(null);

    const save = async () => {
        if (!file) throw new InputProblem('Please choose a file first.');
        const ready = await readyToUpload(file, /\.(pdf|docx?)$/i, 'a PDF or Word file');
        await saveProfile({ cv_url: await upload('worker-cvs', ready) });
        await removeFile(profile.cv_url);
    };

    return (
        <EditSheet
            title="Your CV"
            description={`A PDF or Word file, up to ${MAX_FILE_MB} MB. Only employers you apply to can open it.`}
            onSave={save}
            onClose={onClose}
            remove={profile.cv_url ? {
                button: 'Delete',
                question: 'Delete your CV?',
                action: async () => { await saveProfile({ cv_url: '' }); await removeFile(profile.cv_url); },
            } : undefined}
        >
            <FilePicker accept=".pdf,.doc,.docx" button={file || profile.cv_url ? 'Choose another file' : 'Choose a file'}
                chosen={file?.name ?? (profile.cv_url ? 'CV added' : null)} onPick={setFile} />
        </EditSheet>
    );
};

const VideosSheet: React.FC<SheetProps> = ({ store: { profile, saveProfile }, onClose }) => {
    const [intro, setIntro] = useState(profile.media_links?.intro_video_url ?? '');
    const [skill, setSkill] = useState(profile.media_links?.skill_video_url ?? '');

    const save = async () => {
        const links = [intro, skill].map(text => {
            const link = videoLink(text);
            if (text.trim() && !link) throw new InputProblem('Please paste a link from YouTube, TikTok, Instagram, Facebook, Vimeo, X, Google Drive or Dropbox.');
            return link ?? '';
        });
        await saveProfile({ media_links: { ...profile.media_links, intro_video_url: links[0], skill_video_url: links[1] } });
    };

    return (
        <EditSheet title="Your videos" description="Put your video on YouTube, TikTok, Instagram or Facebook first, then paste its link here." onSave={save} onClose={onClose}>
            <FormField id="video-skill" label="You at work" hint="Show one job from start to finish." type="url" inputMode="url" placeholder="https://" value={skill} onChange={e => setSkill(e.target.value)} />
            <FormField id="video-intro" label="Introduce yourself" hint="Your name, your trade and what you have worked on." type="url" inputMode="url" placeholder="https://" value={intro} onChange={e => setIntro(e.target.value)} />
        </EditSheet>
    );
};

const AboutSheet: React.FC<SheetProps> = ({ store: { profile, saveProfile }, onClose }) => {
    const [bio, setBio] = useState(profile.bio ?? '');
    return (
        <EditSheet title="About me" onSave={() => saveProfile({ bio: bio.trim() })} onClose={onClose}>
            <div>
                <Label htmlFor="edit-bio" className="text-sm font-semibold">What should employers know about you?</Label>
                <Textarea id="edit-bio" className="mt-2 min-h-[10rem]" maxLength={1000} value={bio} onChange={e => setBio(e.target.value)} />
            </div>
        </EditSheet>
    );
};

/** The sheet for whichever part of the passport was tapped. */
const PassportEditor: React.FC<SheetProps & { target: EditTarget }> = ({ target, ...props }) => {
    switch (target.kind) {
        case 'basics': return <BasicsSheet {...props} />;
        case 'photo': return <PhotoSheet {...props} />;
        case 'trade': return <TradeSheet {...props} index={target.index} />;
        case 'cert': return <CertSheet {...props} cert={target.cert} />;
        case 'work': return <WorkSheet {...props} project={target.project} />;
        case 'cv': return <CvSheet {...props} />;
        case 'videos': return <VideosSheet {...props} />;
        case 'about': return <AboutSheet {...props} />;
    }
};

export default PassportEditor;
