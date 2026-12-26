import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router';

import { type Entry, type MemberShelf, WHISKEY_TYPES } from '../../shared/types';
import { animateMove } from '../animateMove';
import { request, useAction, useLoad, useTitle } from '../api';
import { BarrelHead, Bottle, fullName, WhiskeyName } from '../components/Bottle';
import { Breadcrumbs, type Origin, useListName } from '../components/Breadcrumbs';
import { Picker } from '../components/Fields';
import { FavoriteButton } from '../components/FavoriteButton';
import { IconButton } from '../components/IconButton';
import { ListTools } from '../components/ListTools';
import { SortControl } from '../components/SortControl';
import { useFavorites } from '../favorites';
import { useFilters } from '../filters';
import { arrangeEntries, SORTS } from '../listView';
import { useScrollMemory } from '../scrollMemory';
import { useSession } from '../session';

export function ListPage() {
	const { username = '' } = useParams();
	const { user } = useSession();
	const { data: member, error } = useLoad<MemberShelf>(`/members/${encodeURIComponent(username)}`);
	const listAction = useAction();
	const favorites = useFavorites();
	const listName = useListName();
	const listElement = useRef<HTMLOListElement>(null);
	// The order after a move, shown right away. Loading the list again replaces it.
	const [moved, setMoved] = useState<{ entries: Entry[]; member: MemberShelf } | null>(null);
	const { changeFilters, filters } = useFilters();
	useScrollMemory(!!member);
	useTitle(member ? `${member.displayName}'s list` : 'List');
	if (error) {
		return (
			<main className='narrow'>
				<p role='alert'>{error}</p>
				<Link to='/'>See everyone's shelves</Link>
			</main>
		);
	}
	if (!member) return <main>Loading list...</main>;

	const isOwn = member.username === user?.username;
	const entries = moved?.member === member ? moved.entries : member.entries;
	const entryIds = entries.map((entry) => entry.id);
	const move = (index: number, offset: number) => {
		// The last move has to be saved first, or the two could arrive in the wrong order.
		if (listAction.isBusy) return;
		const reordered = [...entries];
		[reordered[index], reordered[index + offset]] = [reordered[index + offset], reordered[index]];
		const show = (order: Entry[]) =>
			animateMove(listElement.current, entries[index].id, () => setMoved({ entries: order, member }));
		show(reordered);
		listAction.run(async () => {
			try {
				await request('PUT', '/entries/order', { entryIds: reordered.map((entry) => entry.id) });
			} catch (caught) {
				show(entries);
				throw caught;
			}
		});
	};
	const typesHere = WHISKEY_TYPES.filter((type) => member.entries.some((entry) => entry.whiskey.type === type));
	const search = filters.get('find') ?? '';
	const type = typesHere.find((candidate) => candidate === filters.get('type')) ?? '';
	const sort = SORTS[filters.get('sort') ?? ''] ? filters.get('sort')! : 'rank';
	const isReversed = filters.get('order') === 'reversed';
	const isUsualSort = sort === 'rank' && !isReversed;
	const shown = arrangeEntries(entries, search, type, sort, isReversed);
	const filterCount = Number(type !== '') + Number(!isUsualSort);
	const isRankView = !search.trim() && !type && isUsualSort;
	const canMove = isOwn && isRankView && entryIds.length > 1;
	const { displayName } = member;
	const origin: Origin = { member: { displayName, username: member.username }, page: 'list' };

	return (
		<main>
			<h1 className='visually-hidden'>{listName(member)}</h1>
			<div className='page-heading'>
				<div className='name-line'>
					<Breadcrumbs current={listName(member)} />
					{!isOwn && <FavoriteButton member={favorites.withChanges(member)} onToggle={favorites.toggle} />}
				</div>
				{isOwn && (
					<Link className='button' to='/add'>
						Add a bottle
					</Link>
				)}
			</div>
			{favorites.error && <p role='alert'>{favorites.error}</p>}
			{listAction.error && <p role='alert'>{listAction.error}</p>}
			{!member.entries.length && (
				<p>
					{isOwn
						? 'Your shelf is empty. Add the bottle you reach for first.'
						: 'No bottles on this shelf yet.'}
				</p>
			)}
			{(member.entries.length > 1 || !isRankView) && (
				<ListTools
					filterCount={filterCount}
					onReset={() => changeFilters({ order: '', sort: '', type: '' })}
					onSearch={(value) => changeFilters({ find: value })}
					placeholder='Name, distillery, region, or note'
					search={search}
					showLabel={`Show ${shown.length} ${shown.length === 1 ? 'bottle' : 'bottles'}`}
					status={
						shown.length < entries.length ? (
							<>
								Showing {shown.length} of {entries.length}.{' '}
								<button
									className='link'
									onClick={() => changeFilters({ find: '', type: '' })}
									type='button'
								>
									Show all bottles
								</button>
							</>
						) : (
							isOwn &&
							!isUsualSort && (
								<button
									className='link'
									onClick={() => changeFilters({ order: '', sort: '' })}
									type='button'
								>
									Sort by rank to move bottles
								</button>
							)
						)
					}
				>
					<Picker
						label='Type'
						onChange={(value) => changeFilters({ type: value })}
						options={[
							{ label: 'All types', value: '' },
							...typesHere.map((value) => ({ label: value, value }))
						]}
						value={type}
					/>
					<SortControl
						isReversed={isReversed}
						onChange={(choice) =>
							changeFilters({ order: choice.isReversed ? 'reversed' : '', sort: choice.sort })
						}
						sort={sort}
						sorts={SORTS}
					/>
				</ListTools>
			)}
			<ol className='ranking' ref={listElement}>
				{shown.map(({ entry, rank }) => (
					<li
						className={isRankView && rank === 1 ? 'top-pick' : undefined}
						data-entry={entry.id}
						key={entry.id}
					>
						<Bottle whiskey={entry.whiskey} />
						<div className='rank-mover'>
							{canMove && (
								<IconButton
									disabled={rank === 1}
									icon='up'
									label='Move up'
									onClick={() => move(rank - 1, -1)}
									subject={fullName(entry.whiskey)}
								/>
							)}
							<BarrelHead rank={rank} />
							{canMove && (
								<IconButton
									disabled={rank === entryIds.length}
									icon='down'
									label='Move down'
									onClick={() => move(rank - 1, 1)}
									subject={fullName(entry.whiskey)}
								/>
							)}
						</div>
						<div className='ranking-text'>
							<h2>
								<Link state={origin} to={`/bottle/${entry.whiskey.id}`}>
									<WhiskeyName whiskey={entry.whiskey} />
								</Link>
							</h2>
							<p className='distillery'>{entry.whiskey.distillery}</p>
							{entry.note && <p className='note'>{entry.note}</p>}
						</div>
					</li>
				))}
			</ol>
		</main>
	);
}
