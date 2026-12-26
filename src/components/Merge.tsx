import { useEffect, useMemo, useState } from 'react';

import type { IndexedWhiskey, Whiskey } from '../../shared/types';
import { request, useAction, useLoad } from '../api';
import { createSimilarFinder, type SimilarWhiskey } from '../similar';
import { Bottle, describeWhiskey, fullName, WhiskeyName } from './Bottle';
import { Field } from './Fields';

export function useSimilarFinder() {
	const { data: index, reload } = useLoad<IndexedWhiskey[]>('/whiskeys/index');
	const findSimilar = useMemo(() => index && createSimilarFinder(index), [index]);
	return { findSimilar, reload };
}

export function loadWhiskey(id: number): Promise<Whiskey> {
	return request<Whiskey>('GET', `/whiskeys/${id}`);
}

interface MatchListProps {
	action: string;
	isBusy: boolean;
	matches: SimilarWhiskey[];
	onChoose: (id: number) => void;
}

export function MatchList({ action, isBusy, matches, onChoose }: MatchListProps) {
	return (
		<ul className='matches'>
			{matches.map((match) => (
				<li key={match.id}>
					<span>{match.label}</span>
					<button className='quiet' disabled={isBusy} onClick={() => onChoose(match.id)} type='button'>
						{action}
						<span className='visually-hidden'>: {match.label}</span>
					</button>
				</li>
			))}
		</ul>
	);
}

function ComparedBottle({ heading, whiskey }: { heading: string; whiskey: Whiskey }) {
	return (
		<div>
			<h4>{heading}</h4>
			<Bottle whiskey={whiskey} />
			<strong>
				<WhiskeyName whiskey={whiskey} />
			</strong>
			<span>{whiskey.distillery}</span>
			<span className='facts'>{describeWhiskey(whiskey)}</span>
		</div>
	);
}

interface MergeConfirmProps {
	onCancel: () => void;
	onMerged: (target: Whiskey) => void;
	source: Whiskey;
	target: Whiskey;
}

export function MergeConfirm({ onCancel, onMerged, source, target }: MergeConfirmProps) {
	const { error, isBusy, run } = useAction();
	const merge = () =>
		run(async () => {
			await request('POST', `/admin/bottles/${source.id}/merge`, { intoId: target.id });
			onMerged(target);
		});
	return (
		<div className='merge'>
			<div className='compare'>
				<ComparedBottle heading='Delete' whiskey={source} />
				<ComparedBottle heading='Keep' whiskey={target} />
			</div>
			<p>
				Everyone who lists the first bottle will list the second one instead, with their rank and note. The
				first bottle is then deleted. You cannot undo this.
			</p>
			{error && <p role='alert'>{error}</p>}
			<div className='actions'>
				<button className='button' disabled={isBusy} onClick={merge} type='button'>
					{isBusy ? 'Merging...' : 'Merge bottles'}
				</button>
				<button className='quiet' disabled={isBusy} onClick={onCancel} type='button'>
					Back
				</button>
			</div>
		</div>
	);
}

interface MergeToolProps {
	onCancel: () => void;
	onMerged: (target: Whiskey) => void;
	source: Whiskey;
}

// Lets an admin find the bottle that a duplicate should become.
export function MergeTool({ onCancel, onMerged, source }: MergeToolProps) {
	const { findSimilar } = useSimilarFinder();
	const [search, setSearch] = useState('');
	const [query, setQuery] = useState('');
	const [target, setTarget] = useState<Whiskey | null>(null);
	const { error, isBusy, run } = useAction();
	useEffect(() => {
		const timer = setTimeout(() => setQuery(search.trim()), 250);
		return () => clearTimeout(timer);
	}, [search]);
	const { data: results, error: searchError } = useLoad<Whiskey[]>(`/whiskeys?q=${encodeURIComponent(query)}`);
	const matches = query
		? (results ?? [])
				.filter((whiskey) => whiskey.id !== source.id)
				.map((whiskey) => ({
					id: whiskey.id,
					label: [fullName(whiskey), whiskey.distillery, whiskey.abv && `${whiskey.abv}% ABV`]
						.filter(Boolean)
						.join(', '),
					score: 1
				}))
		: (findSimilar?.(source.name, 0.4, 5, source.id) ?? []);
	const searchHint = searchError ?? (results ? 'No match.' : 'Searching...');
	if (target) {
		return <MergeConfirm onCancel={() => setTarget(null)} onMerged={onMerged} source={source} target={target} />;
	}
	return (
		<div className='merge'>
			<p>Which bottle is {fullName(source)} a copy of?</p>
			<Field
				label='Find the bottle to keep'
				onChange={(event) => setSearch(event.target.value)}
				type='search'
				value={search}
			/>
			{matches.length > 0 ? (
				<MatchList
					action='Compare'
					isBusy={isBusy}
					matches={matches}
					onChoose={(id) => run(async () => setTarget(await loadWhiskey(id)))}
				/>
			) : (
				<p className='hint'>{query ? searchHint : 'Nothing similar found. Search for it by name.'}</p>
			)}
			{error && <p role='alert'>{error}</p>}
			<button className='quiet' onClick={onCancel} type='button'>
				Cancel merge
			</button>
		</div>
	);
}
