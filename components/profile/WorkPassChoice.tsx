import React from 'react';
import { WORK_PASSES } from '../../data/workPasses';
import { useLocale } from '../../contexts/LocaleContext';
import { Chip } from '../FormField';

/** Tapping the chosen pass again clears it: answering is optional. */
const WorkPassChoice: React.FC<{ value: string; onChange: (pass: string) => void }> = ({ value, onChange }) => {
    const { t } = useLocale();
    return (
        <fieldset>
            <legend className="text-sm font-semibold">{t('quickProfile.pass')}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
                {WORK_PASSES.map(pass => (
                    <Chip key={pass.value} on={value === pass.value} onClick={() => onChange(value === pass.value ? '' : pass.value)}>
                        {pass.label ? t(pass.label) : pass.value}
                    </Chip>
                ))}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{t('quickProfile.passHint')}</p>
        </fieldset>
    );
};

export default WorkPassChoice;
