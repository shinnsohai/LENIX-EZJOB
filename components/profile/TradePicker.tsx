import React, { useState } from 'react';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { SECTORS, type Trade } from '../../data/tradeCategories';
import { useLocale } from '../../contexts/LocaleContext';
import { cn } from '../../utils/cn';

const CATEGORIES = SECTORS.flatMap(sector => sector.categories);
const TRADES = CATEGORIES.flatMap(category => category.trades);

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Best matches first. Whole-word beginnings only ("weld" finds Welder): the
 * library's own fuzzy match also offers trades that merely contain the letters. */
const searchTrades = (search: string): Trade[] => {
    const wanted = words(search);
    const score = ({ name, skills }: Trade): number => {
        const inName = words(name);
        const inSkills = words(skills.join(' '));
        const starts = (list: string[]) => (word: string) => list.some(item => item.startsWith(word));
        if (wanted.every(starts(inName))) return 3;
        if (wanted.every(starts([...inName, ...inSkills]))) return 2;
        return wanted.some(word => word.length > 3 && starts(inName)(word)) ? 1 : 0;
    };
    return TRADES
        .map(trade => ({ trade, score: score(trade) }))
        .filter(result => result.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(result => result.trade);
};

/** A search box over every trade. Also finds a trade by one of its skills, and
 * lets someone whose trade isn't listed use their own words. */
const TradePicker: React.FC<{ id: string; value: string; onChange: (trade: string) => void }> = ({ id, value, onChange }) => {
    const { t } = useLocale();
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');

    const pick = (trade: string) => {
        onChange(trade);
        setSearch('');
        setOpen(false);
    };

    if (!open) {
        return (
            <button
                id={id}
                type="button"
                onClick={() => setOpen(true)}
                className="flex min-h-[3rem] w-full items-center justify-between gap-2 rounded-xl border border-input bg-background px-3.5 py-2 text-left text-base shadow-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
                <span className={cn(!value && 'text-muted-foreground')}>{value || t('quickProfile.tradePlaceholder')}</span>
                <ChevronsUpDown size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
        );
    }

    const typed = search.trim();
    const isListed = TRADES.some(trade => trade.name.toLowerCase() === typed.toLowerCase());
    const item = (trade: Trade) => (
        <CommandItem key={trade.name} value={trade.name} onSelect={() => pick(trade.name)}>
            <span className="flex-1">{trade.name}</span>
            {trade.name === value && <Check className="text-primary" aria-hidden="true" />}
        </CommandItem>
    );

    return (
        <Command className="h-auto border border-input" shouldFilter={false} label={t('quickProfile.trade')}>
            <CommandInput id={id} autoFocus value={search} onValueChange={setSearch} placeholder={t('quickProfile.tradeSearch')} maxLength={60} />
            <CommandList className="max-h-64">
                {typed ? (
                    <CommandGroup>
                        {searchTrades(typed).map(item)}
                        {typed.length > 1 && !isListed && (
                            <CommandItem value={`own:${typed}`} onSelect={() => pick(typed)}>
                                <Plus aria-hidden="true" /> {t('quickProfile.tradeUseOwn', { trade: typed })}
                            </CommandItem>
                        )}
                    </CommandGroup>
                ) : CATEGORIES.map(category => (
                    <CommandGroup key={category.name} heading={category.name}>
                        {category.trades.map(item)}
                    </CommandGroup>
                ))}
            </CommandList>
        </Command>
    );
};

export default TradePicker;
