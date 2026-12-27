import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** A labelled text input. */
export const FormField: React.FC<{ id: string; label: string; hint?: string } & React.ComponentProps<'input'>> = ({ id, label, hint, ...input }) => (
    <div>
        <Label htmlFor={id} className="text-sm font-semibold">{label}</Label>
        <Input id={id} className="mt-2 h-12" aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
        {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">{hint}</p>}
    </div>
);

export const FormError: React.FC<{ children: string }> = ({ children }) => (
    <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{children}</p>
);

/** Centred card used by every sign-in, sign-up and password screen. */
export const AuthCard: React.FC<{ title: string; text?: string; children?: React.ReactNode }> = ({ title, text, children }) => (
    <div className="flex min-h-[70vh] justify-center bg-muted px-4 py-6 sm:items-center sm:py-12">
        <div className="h-fit w-full max-w-md rounded-3xl border bg-card p-6 text-card-foreground shadow-sm sm:p-8">
            <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
            {text && <p className="mt-2 text-muted-foreground">{text}</p>}
            {children}
        </div>
    </div>
);
