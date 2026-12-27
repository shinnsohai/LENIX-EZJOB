import { supabase } from './supabaseClient';
import type {
    WorkerProfile,
    EmployerProfile,
    Job,
    Application,
    Project,
    Certification,
    Reference,
    BlogPost,
    UserSkill,
    Notification,
    CompanyPageContent,
} from '../types';

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

/**
 * Uploads a file to a Supabase Storage bucket under `{uid}/{filename}` (the
 * path convention the storage RLS policies in supabase/migrations/0004
 * expect) and returns its public URL. For the private worker buckets that URL
 * is only a stored reference; open those files through getFileUrl.
 */
export const uploadFile = async (bucket: string, uid: string, file: File): Promise<string> => {
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${uid}/${Date.now()}_${cleanName}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
        contentType: file.type,
        upsert: false,
    });
    if (error) throw error;
    const { data } = supabase.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
};

const PRIVATE_FILE = /\/storage\/v1\/object\/public\/(worker-cvs|worker-cert-docs)\/([^?#]+)/;
const FILE_LINK_SECONDS = 300;

const WORKER_FILE = /\/storage\/v1\/object\/public\/(worker-cvs|worker-cert-docs|worker-photos)\/([^?#]+)/;

/** Removes a worker's own uploaded file once nothing refers to it. Best
 * effort: the record is already updated, so a failure here is only logged. */
export const deleteWorkerFile = async (storedUrl: string | null | undefined): Promise<void> => {
    const match = WORKER_FILE.exec(storedUrl ?? '');
    if (!match) return;
    const { error } = await supabase.storage.from(match[1]).remove([decodeURIComponent(match[2])]);
    if (error) console.error('Could not remove the old file:', error);
};

/**
 * Turns a stored cv_url / document_url into one that opens. Worker files are
 * private (migration 0011), so they need a signed link, which storage only
 * issues to the worker, an admin, or an employer they applied to.
 */
export const getFileUrl = async (storedUrl: string): Promise<string> => {
    const match = PRIVATE_FILE.exec(storedUrl);
    if (!match) {
        if (/^https?:\/\//i.test(storedUrl)) return storedUrl;
        throw new Error('Unsupported file link.');
    }
    const { data, error } = await supabase.storage
        .from(match[1])
        .createSignedUrl(decodeURIComponent(match[2]), FILE_LINK_SECONDS);
    if (error) throw error;
    return data.signedUrl;
};

// ---------------------------------------------------------------------------
// Worker profiles
// ---------------------------------------------------------------------------

/** Null means there is no profile (or it is not yours to see); a failed request
 * throws. Use this wherever "no profile" leads to creating one. */
export const fetchWorkerProfile = async (userId: string): Promise<WorkerProfile | null> => {
    const { data, error } = await supabase
        .from('worker_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) throw error;
    return data as WorkerProfile | null;
};

export const getWorkerProfile = async (userId: string): Promise<WorkerProfile | null> => {
    try {
        return await fetchWorkerProfile(userId);
    } catch (error) {
        console.error('Error getting worker profile:', error);
        return null;
    }
};

/** Fails if the worker already has a profile, so it can never overwrite one. */
export const createWorkerProfile = async (userId: string, fields: Partial<WorkerProfile>): Promise<WorkerProfile> => {
    const { data, error } = await supabase
        .from('worker_profiles')
        .insert({ ...fields, user_id: userId })
        .select('*')
        .single();
    if (error) throw error;
    return data as WorkerProfile;
};

/** Changes only the given fields. */
export const updateWorkerProfile = async (userId: string, fields: Partial<WorkerProfile>): Promise<void> => {
    // .single() turns "no row was updated" into an error instead of a silent success.
    const { error } = await supabase
        .from('worker_profiles')
        .update(fields)
        .eq('user_id', userId)
        .select('id')
        .single();
    if (error) throw error;
};

export const saveWorkerProfile = async (profile: WorkerProfile): Promise<void> => {
    const { id, ...rest } = profile as any;
    const { error } = await supabase
        .from('worker_profiles')
        .upsert({ ...rest, user_id: profile.user_id }, { onConflict: 'user_id' });
    if (error) throw error;
};

export const deleteWorkerProfile = async (id: string): Promise<void> => {
    const { error } = await supabase.from('worker_profiles').delete().eq('id', id);
    if (error) throw error;
};

/**
 * Permanently deletes a user account (auth.users row + everything owned by
 * it, via FK cascade). Admin-only — enforced server-side in
 * api/admin/delete-user.ts, which re-verifies the caller's role itself and
 * never trusts the client. `userId` is the profiles.id / auth.users.id, not
 * the worker_profiles/employer_profiles row id.
 */
export const deleteUserAccount = async (userId: string): Promise<void> => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) throw new Error('Not authenticated.');

    const res = await fetch('/api/admin/delete-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId }),
    });
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to delete user.');
    }
};

// --- Worker privacy (migration 0011) ---

export interface WorkerPrivacy {
    visibleToEmployers: boolean;
    shareToken: string | null;
}

export const getWorkerPrivacy = async (userId: string): Promise<WorkerPrivacy> => {
    const { data, error } = await supabase
        .from('worker_privacy_settings')
        .select('visible_to_employers, share_token')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) throw error;
    return { visibleToEmployers: data?.visible_to_employers ?? false, shareToken: data?.share_token ?? null };
};

export const setVisibleToEmployers = async (userId: string, visible: boolean): Promise<void> => {
    const { error } = await supabase
        .from('worker_privacy_settings')
        .upsert({ user_id: userId, visible_to_employers: visible }, { onConflict: 'user_id' });
    if (error) throw error;
};

/** Returns the link token while sharing is on, or null once it is off. */
export const setPassportSharing = async (enabled: boolean): Promise<string | null> => {
    const { data, error } = await supabase.rpc('set_passport_sharing', { p_enabled: enabled });
    if (error) throw error;
    return (data as string | null) ?? null;
};

export interface SharedPassport {
    profile: WorkerProfile;
    projects: Project[];
    certifications: Certification[];
}

export const getSharedPassport = async (token: string): Promise<SharedPassport | null> => {
    const { data, error } = await supabase.rpc('get_shared_passport', { p_token: token });
    if (error) throw error;
    return (data as SharedPassport | null) ?? null;
};

// --- Worker sub-resources (real FK tables, replacing the generic Firestore
//     subcollection helper) ---

export const getWorkerProjects = async (workerId: string): Promise<Project[]> => {
    const { data, error } = await supabase
        .from('worker_projects')
        .select('*')
        .eq('worker_id', workerId)
        .order('year_start', { ascending: false });
    if (error) { console.error('Error getting projects:', error); return []; }
    return data as Project[];
};

export const addWorkerProject = async (workerId: string, project: Omit<Project, 'id'>): Promise<string> => {
    const { data, error } = await supabase
        .from('worker_projects')
        .insert({ ...project, worker_id: workerId })
        .select('id')
        .single();
    if (error) throw error;
    return data.id;
};

export const updateWorkerProject = async (id: string, data: Partial<Project>): Promise<void> => {
    const { error } = await supabase.from('worker_projects').update(data).eq('id', id);
    if (error) throw error;
};

export const deleteWorkerProject = async (id: string): Promise<void> => {
    const { error } = await supabase.from('worker_projects').delete().eq('id', id);
    if (error) throw error;
};

export const getWorkerCertifications = async (workerId: string): Promise<Certification[]> => {
    const { data, error } = await supabase
        .from('worker_certifications')
        .select('*')
        .eq('worker_id', workerId)
        .order('expiry_date', { ascending: true });
    if (error) { console.error('Error getting certifications:', error); return []; }
    return data as Certification[];
};

export const addWorkerCertification = async (workerId: string, cert: Omit<Certification, 'id'>): Promise<string> => {
    const { data, error } = await supabase
        .from('worker_certifications')
        .insert({ ...cert, worker_id: workerId })
        .select('id')
        .single();
    if (error) throw error;
    return data.id;
};

export const updateWorkerCertification = async (id: string, data: Partial<Certification>): Promise<void> => {
    const { error } = await supabase.from('worker_certifications').update(data).eq('id', id);
    if (error) throw error;
};

export const deleteWorkerCertification = async (id: string): Promise<void> => {
    const { error } = await supabase.from('worker_certifications').delete().eq('id', id);
    if (error) throw error;
};

export const getWorkerReferences = async (workerId: string): Promise<Reference[]> => {
    const { data, error } = await supabase
        .from('worker_references')
        .select('*')
        .eq('worker_id', workerId);
    if (error) { console.error('Error getting references:', error); return []; }
    return data as Reference[];
};

export const addWorkerReference = async (workerId: string, ref: Omit<Reference, 'id'>): Promise<string> => {
    const { data, error } = await supabase
        .from('worker_references')
        .insert({ ...ref, worker_id: workerId })
        .select('id')
        .single();
    if (error) throw error;
    return data.id;
};

export const updateWorkerReference = async (id: string, data: Partial<Reference>): Promise<void> => {
    const { error } = await supabase.from('worker_references').update(data).eq('id', id);
    if (error) throw error;
};

export const deleteWorkerReference = async (id: string): Promise<void> => {
    const { error } = await supabase.from('worker_references').delete().eq('id', id);
    if (error) throw error;
};

// ---------------------------------------------------------------------------
// Employer profiles
// ---------------------------------------------------------------------------

export const getEmployerProfile = async (userId: string): Promise<EmployerProfile | null> => {
    const { data, error } = await supabase
        .from('employer_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) {
        console.error('Error getting employer profile:', error);
        return null;
    }
    return data as EmployerProfile | null;
};

export const saveEmployerProfile = async (profile: EmployerProfile): Promise<void> => {
    const { id, ...rest } = profile as any;
    const { error } = await supabase
        .from('employer_profiles')
        .upsert({ ...rest, user_id: profile.user_id }, { onConflict: 'user_id' });
    if (error) throw error;
};

export const deleteEmployerProfile = async (id: string): Promise<void> => {
    const { error } = await supabase.from('employer_profiles').delete().eq('id', id);
    if (error) throw error;
};

/**
 * Admin edit of an existing employer's basic facts. A plain UPDATE rather
 * than saveEmployerProfile's upsert: an upsert also runs the table's INSERT
 * policy (owner-only), which an admin editing someone else's row fails.
 */
export const updateEmployerBasics = async (userId: string, fields: Partial<EmployerProfile>): Promise<void> => {
    const { id, user_id, created_at, updated_at, ...rest } = fields as any;
    const { error } = await supabase.from('employer_profiles').update(rest).eq('user_id', userId);
    if (error) throw error;
};

// ---------------------------------------------------------------------------
// Company showcase pages — admin-curated content in site_content, keyed by
// the employer's user id (see CompanyPageContent in types.ts).
// ---------------------------------------------------------------------------

const COMPANY_PAGE_PREFIX = 'company_page:';

export const getCompanyPage = async (userId: string): Promise<CompanyPageContent | null> => {
    const { data, error } = await supabase
        .from('site_content')
        .select('data')
        .eq('id', `${COMPANY_PAGE_PREFIX}${userId}`)
        .maybeSingle();
    if (error) { console.error('Error loading company page:', error); return null; }
    return (data?.data as CompanyPageContent) ?? null;
};

export const getCompanyPageBySlug = async (slug: string): Promise<{ userId: string; content: CompanyPageContent } | null> => {
    const { data, error } = await supabase
        .from('site_content')
        .select('id, data')
        .like('id', `${COMPANY_PAGE_PREFIX}%`)
        .eq('data->>slug', slug)
        .limit(1)
        .maybeSingle();
    if (error) { console.error('Error loading company page by slug:', error); return null; }
    if (!data) return null;
    return { userId: data.id.slice(COMPANY_PAGE_PREFIX.length), content: data.data as CompanyPageContent };
};

export interface CompanyDirectoryEntry {
    profile: EmployerProfile;
    slug?: string;
    tagline?: string;
    openRoles: number;
}

/**
 * Every active (non-suspended) company for the public Companies directory,
 * with its page slug/tagline and live count of Active jobs. Three small
 * public-read queries merged client-side — fine at directory scale.
 */
export const getCompanyDirectory = async (): Promise<CompanyDirectoryEntry[]> => {
    const [profilesRes, pagesRes, jobsRes] = await Promise.all([
        supabase.from('employer_profiles').select('*').eq('status', 'Active').order('company_name'),
        supabase.from('site_content').select('id, slug:data->>slug, tagline:data->>tagline').like('id', `${COMPANY_PAGE_PREFIX}%`),
        supabase.from('jobs').select('employer_id').eq('status', 'Active'),
    ]);
    if (profilesRes.error) throw profilesRes.error;
    if (pagesRes.error) console.error('Error loading company pages for directory:', pagesRes.error);
    if (jobsRes.error) console.error('Error loading job counts for directory:', jobsRes.error);

    const pages = new Map((pagesRes.data ?? []).map((row: any) => [row.id.slice(COMPANY_PAGE_PREFIX.length), row]));
    const openRoles = new Map<string, number>();
    (jobsRes.data ?? []).forEach((row: any) => openRoles.set(row.employer_id, (openRoles.get(row.employer_id) ?? 0) + 1));

    return (profilesRes.data ?? []).map((profile: any) => ({
        profile: profile as EmployerProfile,
        slug: pages.get(profile.user_id)?.slug || undefined,
        tagline: pages.get(profile.user_id)?.tagline || undefined,
        openRoles: openRoles.get(profile.user_id) ?? 0,
    }));
};

/** Slugs aren't DB-unique (they live inside jsonb), so the admin editor checks before saving. */
export const isCompanySlugTaken = async (slug: string, exceptUserId: string): Promise<boolean> => {
    const existing = await getCompanyPageBySlug(slug);
    return !!existing && existing.userId !== exceptUserId;
};

export const saveCompanyPage = async (userId: string, content: CompanyPageContent): Promise<void> => {
    const { error } = await supabase
        .from('site_content')
        .upsert({ id: `${COMPANY_PAGE_PREFIX}${userId}`, data: content, updated_at: new Date().toISOString() });
    if (error) throw error;
};

/**
 * Creates a new employer login + company profile. Needs the service-role key
 * (auth.users can't be created from the browser), so it goes through the
 * admin-verified /api/admin/create-company function.
 */
export const createCompanyAccount = async (input: {
    email: string;
    company_name: string;
    industry?: string;
    website_url?: string;
    phone?: string;
}): Promise<{ userId: string }> => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) throw new Error('Not authenticated.');

    const res = await fetch('/api/admin/create-company', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(input),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? 'Failed to create company.');
    return { userId: body.userId };
};

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------

const rowToJob = (row: any): Job => ({
    id: row.id,
    employer_id: row.employer_id,
    employer_name: row.employer_name,
    title: row.title,
    description: row.description,
    required_skills: row.required_skills ?? [],
    status: row.status,
    location: row.location,
    country: row.country,
    salary_min: row.salary_min,
    salary_max: row.salary_max,
    currency: row.currency,
    createdAt: row.created_at,
    shift_schedule: row.shift_schedule ?? undefined,
    perks: row.perks ?? undefined,
    whatsapp_number: row.whatsapp_number ?? undefined,
    qualifying_questions: row.qualifying_questions ?? [],
    transport_provided: row.transport_provided ?? false,
    transport_details: row.transport_details ?? undefined,
    accommodation_provided: row.accommodation_provided ?? false,
    accommodation_details: row.accommodation_details ?? undefined,
    translations: row.translations ?? {},
    available_positions: row.available_positions ?? undefined,
    positions_filled: row.positions_filled ?? 0,
});

/**
 * Single consolidated jobs query, replacing three previously-separate
 * implementations (services/db.ts's old getJobs, EmployerDashboard's
 * employer-scoped call, and CompanyProfilePage's hand-rolled compound
 * Firestore query).
 */
export const getJobs = async (filters?: { employerId?: string; status?: Job['status'] }): Promise<Job[]> => {
    let q = supabase.from('jobs').select('*').order('created_at', { ascending: false });
    if (filters?.employerId) q = q.eq('employer_id', filters.employerId);
    if (filters?.status) q = q.eq('status', filters.status);
    if (!filters?.employerId && !filters?.status) q = q.eq('status', 'Active');
    const { data, error } = await q;
    if (error) { console.error('Error getting jobs:', error); throw error; }
    return (data ?? []).map(rowToJob);
};

export const getJobById = async (id: string): Promise<Job | null> => {
    const { data, error } = await supabase.from('jobs').select('*').eq('id', id).maybeSingle();
    if (error) { console.error('Error getting job:', error); return null; }
    return data ? rowToJob(data) : null;
};

export const createJob = async (job: Omit<Job, 'id'>): Promise<string> => {
    if (!job.employer_id) throw new Error('Cannot create job: employer_id is missing.');
    if (job.salary_max < job.salary_min) {
        throw new Error('Maximum salary cannot be lower than minimum salary.');
    }
    const { createdAt, ...rest } = job as any;
    const { data, error } = await supabase.from('jobs').insert(rest).select('id').single();
    if (error) throw error;
    return data.id;
};

export const updateJob = async (id: string, data: Partial<Job>): Promise<void> => {
    if (data.salary_min !== undefined && data.salary_max !== undefined && data.salary_max < data.salary_min) {
        throw new Error('Maximum salary cannot be lower than minimum salary.');
    }
    const { createdAt, ...rest } = data as any;
    const { error } = await supabase.from('jobs').update(rest).eq('id', id);
    if (error) throw error;
};

export const deleteJob = async (id: string): Promise<void> => {
    const { error } = await supabase.from('jobs').delete().eq('id', id);
    if (error) throw error;
};

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

const rowToApplication = (row: any): Application => ({
    id: row.id,
    job_id: row.job_id,
    worker_id: row.worker_id,
    employer_id: row.employer_id,
    status: row.status,
    job_title: row.job_title,
    employer_name: row.employer_name,
    location: row.location,
    appliedAt: row.applied_at,
});

/**
 * Creates (or reactivates a withdrawn) application. The (job_id, worker_id)
 * unique constraint on the `applications` table makes the previous app's
 * client-side duplicate-application race structurally impossible: this is
 * a single upsert, not a check-then-write.
 */
export const createApplication = async (job: Job, workerId: string): Promise<true> => {
    const { data: existing, error: fetchError } = await supabase
        .from('applications')
        .select('id, status')
        .eq('job_id', job.id)
        .eq('worker_id', workerId)
        .maybeSingle();
    if (fetchError) throw fetchError;

    if (existing) {
        if (existing.status !== 'Withdrawn') {
            throw new Error('You have already applied for this job.');
        }
        const { error } = await supabase
            .from('applications')
            .update({ status: 'Submitted', applied_at: new Date().toISOString() })
            .eq('id', existing.id);
        if (error) throw error;
        return true;
    }

    const { error } = await supabase.from('applications').insert({
        job_id: job.id,
        worker_id: workerId,
        employer_id: job.employer_id,
        status: 'Submitted',
        job_title: job.title,
        employer_name: job.employer_name,
        location: job.location,
    });
    if (error) throw error;

    createNotification({
        user_id: job.employer_id,
        type: 'new_applicant',
        title: 'New applicant',
        body: `A candidate applied to "${job.title}".`,
        link: '/employer/dashboard',
    }).catch((err) => console.error('Failed to create new-applicant notification:', err));

    return true;
};

export const getWorkerApplications = async (workerId: string): Promise<Application[]> => {
    const { data, error } = await supabase
        .from('applications')
        .select('*')
        .eq('worker_id', workerId)
        .order('applied_at', { ascending: false });
    if (error) { console.error('Error fetching applications:', error); return []; }
    return (data ?? []).map(rowToApplication);
};

/** Soft withdraw — sets status to 'Withdrawn'. Never hard-deletes an application. */
export const withdrawApplication = async (applicationId: string): Promise<void> => {
    const { error } = await supabase
        .from('applications')
        .update({ status: 'Withdrawn' })
        .eq('id', applicationId);
    if (error) throw error;
};

export const reapplyApplication = async (applicationId: string): Promise<void> => {
    const { error } = await supabase
        .from('applications')
        .update({ status: 'Submitted', applied_at: new Date().toISOString() })
        .eq('id', applicationId);
    if (error) throw error;
};

export interface JobApplicant {
    applicationId: string;
    status: Application['status'];
    worker: WorkerProfile;
}

/**
 * Applicants for a job, each paired with their application's id + status so
 * callers (e.g. Shortlist/Reject) can call updateApplicationStatus directly
 * without a second lookup.
 */
export const getJobApplicants = async (jobId: string): Promise<JobApplicant[]> => {
    // applications.worker_id and worker_profiles.user_id both reference
    // profiles(id) but not each other, so this is two queries rather than a
    // single PostgREST embed (no direct FK path to embed across).
    const { data: apps, error: appsError } = await supabase
        .from('applications')
        .select('id, worker_id, status')
        .eq('job_id', jobId)
        .neq('status', 'Withdrawn');
    if (appsError) { console.error('Error fetching applicants:', appsError); return []; }
    if (!apps || apps.length === 0) return [];

    const { data: workers, error: workersError } = await supabase
        .from('worker_profiles')
        .select('*')
        .in('user_id', apps.map((a) => a.worker_id));
    if (workersError) { console.error('Error fetching applicant profiles:', workersError); return []; }

    const workerByUserId = new Map((workers ?? []).map((w: any) => [w.user_id, w as WorkerProfile]));
    return apps
        .filter((a) => workerByUserId.has(a.worker_id))
        .map((a) => ({
            applicationId: a.id,
            status: a.status as Application['status'],
            worker: workerByUserId.get(a.worker_id)!,
        }));
};

const STATUS_NOTIFICATION_COPY: Partial<Record<Application['status'], (job_title: string, employer_name: string) => { title: string; body: string }>> = {
    Shortlisted: (job_title, employer_name) => ({
        title: 'You were shortlisted',
        body: `${employer_name} shortlisted you for "${job_title}".`,
    }),
    Hired: (job_title, employer_name) => ({
        title: "You're hired!",
        body: `${employer_name} marked you as hired for "${job_title}". Congratulations!`,
    }),
    Rejected: (job_title, employer_name) => ({
        title: 'Application update',
        body: `${employer_name} did not move forward with your application for "${job_title}".`,
    }),
};

export const updateApplicationStatus = async (
    applicationId: string,
    status: Application['status']
): Promise<void> => {
    const { data, error } = await supabase
        .from('applications')
        .update({ status })
        .eq('id', applicationId)
        .select('worker_id, job_title, employer_name')
        .single();
    if (error) throw error;

    const buildCopy = STATUS_NOTIFICATION_COPY[status];
    if (data && buildCopy) {
        const { title, body } = buildCopy(data.job_title, data.employer_name);
        createNotification({
            user_id: data.worker_id,
            type: 'application_status',
            title,
            body,
            link: '/worker/applications',
        }).catch((err) => console.error('Failed to create status notification:', err));
    }
};

/**
 * Applicant counts per job, for a job LIST view (e.g. the employer's "My
 * Job Postings") where fetching full applicant profiles for every job would
 * be wasteful — getJobApplicants is for the per-job applicants screen.
 * Withdrawn applications are excluded, matching getJobApplicants.
 */
export const getApplicantCounts = async (jobIds: string[]): Promise<Record<string, number>> => {
    if (jobIds.length === 0) return {};
    const { data, error } = await supabase
        .from('applications')
        .select('job_id')
        .in('job_id', jobIds)
        .neq('status', 'Withdrawn');
    if (error) { console.error('Error fetching applicant counts:', error); return {}; }
    const counts: Record<string, number> = {};
    (data ?? []).forEach((row: any) => { counts[row.job_id] = (counts[row.job_id] ?? 0) + 1; });
    return counts;
};

export interface EmployerApplicationRecord {
    job_id: string;
    worker_id: string;
    status: Application['status'];
    appliedAt: string;
    workerSkills: UserSkill[];
}

/**
 * Every application across an employer's jobs, each carrying its status,
 * timestamp, and the applicant's flattened skills — enough for the
 * dashboard to compute real totals, a status breakdown, an applications-
 * over-time trend, and a skill-match average (see utils/jobMatch.ts)
 * without fetching full WorkerProfile records it doesn't need. Same
 * two-query shape as getJobApplicants (applications and worker_profiles
 * don't share a direct FK to embed in one PostgREST call), just across
 * every job at once instead of one.
 */
export const getEmployerApplicationsSummary = async (jobIds: string[]): Promise<EmployerApplicationRecord[]> => {
    if (jobIds.length === 0) return [];
    const { data: apps, error: appsError } = await supabase
        .from('applications')
        .select('job_id, worker_id, status, applied_at')
        .in('job_id', jobIds)
        .neq('status', 'Withdrawn');
    if (appsError) { console.error('Error fetching employer applications summary:', appsError); return []; }
    if (!apps || apps.length === 0) return [];

    const workerIds = Array.from(new Set(apps.map((a: any) => a.worker_id)));
    const { data: workers, error: workersError } = await supabase
        .from('worker_profiles')
        .select('user_id, skills')
        .in('user_id', workerIds);
    if (workersError) console.error('Error fetching applicant skills for summary:', workersError);

    const skillsByUserId = new Map((workers ?? []).map((w: any) => [w.user_id, (w.skills ?? []) as UserSkill[]]));
    return apps.map((a: any) => ({
        job_id: a.job_id,
        worker_id: a.worker_id,
        status: a.status as Application['status'],
        appliedAt: a.applied_at,
        workerSkills: skillsByUserId.get(a.worker_id) ?? [],
    }));
};

// ---------------------------------------------------------------------------
// Notifications — in-app, real-time (Supabase Realtime) notifications for
// both workers and employers. See supabase/migrations/0009_notifications.sql
// for the table + RLS (a notification can only be inserted by the other
// party in a real application relationship, never by the recipient).
// ---------------------------------------------------------------------------

/**
 * Fire-and-forget: callers should not let a notification failure (e.g. the
 * migration not yet applied, see the known gap in 0009) break the primary
 * action it's attached to. Errors are logged, never thrown.
 */
const createNotification = async (notification: {
    user_id: string;
    type: Notification['type'];
    title: string;
    body: string;
    link?: string;
}): Promise<void> => {
    const { error } = await supabase.from('notifications').insert(notification);
    if (error) console.error('Error creating notification:', error);
};

export const getNotifications = async (userId: string, limit = 30): Promise<Notification[]> => {
    const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit);
    if (error) { console.error('Error fetching notifications:', error); return []; }
    return (data ?? []) as Notification[];
};

export const markNotificationRead = async (notificationId: string): Promise<void> => {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', notificationId);
    if (error) console.error('Error marking notification read:', error);
};

export const markAllNotificationsRead = async (userId: string): Promise<void> => {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false);
    if (error) console.error('Error marking all notifications read:', error);
};

/**
 * Subscribes to new notifications for a user via Supabase Realtime (a
 * Postgres logical-replication feed, not the browser Push API — no service
 * worker or OS-level permission prompt, so it only delivers while the app
 * is open in a tab). Returns an unsubscribe function.
 */
export const subscribeToNotifications = (userId: string, onInsert: (n: Notification) => void): (() => void) => {
    const channel = supabase
        .channel(`notifications:${userId}`)
        .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
            (payload) => onInsert(payload.new as Notification)
        )
        .subscribe();
    return () => { supabase.removeChannel(channel); };
};

// ---------------------------------------------------------------------------
// Worker search (real Postgres query — replaces the old "fetch every
// worker document, filter in memory" implementation)
// ---------------------------------------------------------------------------

export interface WorkerSearchResult {
    id: string;
    trade_or_skill: string;
    experience_years: number;
    experience_in_country: number;
    skills: UserSkill[];
}

/** Anonymous summaries of workers who switched on "Let employers find me". */
export const searchWorkersInDb = async (filters: {
    skill: string;
    experience: number;
    page?: number;
    pageSize?: number;
}): Promise<{ workers: WorkerSearchResult[]; total: number }> => {
    const pageSize = filters.pageSize ?? 10;
    const { data, error } = await supabase.rpc('search_workers', {
        p_skill: filters.skill,
        p_min_experience: filters.experience,
        p_limit: pageSize,
        p_offset: ((filters.page ?? 1) - 1) * pageSize,
    });
    if (error) throw error;
    const rows = (data ?? []) as (WorkerSearchResult & { total_count: number })[];
    return { workers: rows, total: rows[0]?.total_count ?? 0 };
};

// ---------------------------------------------------------------------------
// Admin: users (paginated — replaces the old full-collection fetch)
// ---------------------------------------------------------------------------

export const getAllWorkers = async (opts?: { page?: number; pageSize?: number; search?: string }): Promise<{ workers: WorkerProfile[]; total: number }> => {
    const page = opts?.page ?? 1;
    const pageSize = opts?.pageSize ?? 25;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    let q = supabase.from('worker_profiles').select('*', { count: 'exact' });
    if (opts?.search) q = q.or(`full_name.ilike.%${opts.search}%,trade_or_skill.ilike.%${opts.search}%`);
    const { data, error, count } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;
    return { workers: (data ?? []) as WorkerProfile[], total: count ?? 0 };
};

export const getAllEmployers = async (opts?: { page?: number; pageSize?: number; search?: string }): Promise<{ employers: EmployerProfile[]; total: number }> => {
    const page = opts?.page ?? 1;
    const pageSize = opts?.pageSize ?? 25;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    let q = supabase.from('employer_profiles').select('*', { count: 'exact' });
    if (opts?.search) q = q.ilike('company_name', `%${opts.search}%`);
    const { data, error, count } = await q.order('created_at', { ascending: false }).range(from, to);
    if (error) throw error;
    return { employers: (data ?? []) as EmployerProfile[], total: count ?? 0 };
};

// ---------------------------------------------------------------------------
// Blog posts (now a real table, not an array inside site_content)
// ---------------------------------------------------------------------------

const rowToBlogPost = (row: any): BlogPost => ({
    id: row.id,
    title: row.title,
    content: row.content,
    imageUrl: row.image_url,
    author: row.author,
    publishDate: row.publish_date,
});

export const getBlogPosts = async (): Promise<BlogPost[]> => {
    const { data, error } = await supabase.from('blog_posts').select('*').order('publish_date', { ascending: false });
    if (error) { console.error('Error fetching blog posts:', error); return []; }
    return (data ?? []).map(rowToBlogPost);
};

export const saveBlogPost = async (post: Partial<BlogPost> & { id?: string }): Promise<string> => {
    const row = {
        title: post.title,
        content: post.content,
        image_url: post.imageUrl,
        author: post.author,
        publish_date: post.publishDate ?? new Date().toISOString(),
    };
    if (post.id) {
        const { error } = await supabase.from('blog_posts').update(row).eq('id', post.id);
        if (error) throw error;
        return post.id;
    }
    const { data, error } = await supabase.from('blog_posts').insert(row).select('id').single();
    if (error) throw error;
    return data.id;
};

export const deleteBlogPost = async (id: string): Promise<void> => {
    const { error } = await supabase.from('blog_posts').delete().eq('id', id);
    if (error) throw error;
};

// ---------------------------------------------------------------------------
// Site content (CMS) — one consistent jsonb shape per key
// ---------------------------------------------------------------------------

export const getSiteContent = async (id: string): Promise<any | undefined> => {
    const { data, error } = await supabase.from('site_content').select('data').eq('id', id).maybeSingle();
    if (error) {
        console.error(`[getSiteContent] Error loading ${id}:`, error);
        throw error;
    }
    return data?.data;
};

export const saveSiteContent = async (id: string, data: any): Promise<void> => {
    const { error } = await supabase.from('site_content').upsert({ id, data });
    if (error) {
        console.error(`[saveSiteContent] Error saving ${id}:`, error);
        throw error;
    }
};

// ---------------------------------------------------------------------------
// Newsletter
// ---------------------------------------------------------------------------

export const subscribeToNewsletter = async (email: string): Promise<void> => {
    const { error } = await supabase.from('newsletter_subscribers').insert({ email });
    if (error && error.code !== '23505' /* unique_violation: already subscribed */) throw error;
};
