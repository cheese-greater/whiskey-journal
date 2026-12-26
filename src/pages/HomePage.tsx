import { Link } from 'react-router';

import type { Entry, MemberShelf } from '../../shared/types';
import { useLoad, useTitle } from '../api';
import { BarrelHead, Bottle, WhiskeyName } from '../components/Bottle';
import type { Origin } from '../components/Breadcrumbs';
import { FavoriteButton } from '../components/FavoriteButton';
import { Icon } from '../components/Icon';
import { ListTools } from '../components/ListTools';
import { SortControl } from '../components/SortControl';
import { useFavorites } from '../favorites';
import { useFilters } from '../filters';
import { useRemembered, useRememberedSort } from '../remembered';
import { useScrollMemory } from '../scrollMemory';
import { useSession } from '../session';
import { arrangeShelves, SHELF_SORTS } from '../shelfView';

// Bottle pages need a sign-in, so visitors see the bottle without a link.
interface ShelfBottleProps {
	entry: Entry;
	member: MemberShelf;
	rank: number;
}

function ShelfBottle({ entry: { whiskey }, member: { displayName, username }, rank }: ShelfBottleProps) {
	const { user } = useSession();
	const origin: Origin = { member: { displayName, username }, page: 'home' };
	const bottle = (
		<>
			<Bottle whiskey={whiskey} />
			<BarrelHead rank={rank} />
			<span className='shelf-name'>
				<WhiskeyName whiskey={whiskey} />
			</span>
		</>
	);
	return user ? (
		<Link className='shelf-bottle' state={origin} to={`/bottle/${whiskey.id}`}>
			{bottle}
		</Link>
	) : (
		<div className='shelf-bottle'>{bottle}</div>
	);
}

function Shelf({ member, onToggleFavorite }: { member: MemberShelf; onToggleFavorite: (member: MemberShelf) => void }) {
	const { user } = useSession();
	const { displayName, entries, entryCount, username } = member;
	const isOwn = username === user?.username;
	const origin: Origin = { page: 'home' };
	return (
		<section aria-label={displayName} className='rick'>
			<div className='rick-label'>
				<div className='name-line'>
					<h2>
						{user ? (
							<Link state={origin} to={`/list/${username}`}>
								{displayName}
							</Link>
						) : (
							displayName
						)}
					</h2>
					{user && !isOwn && <FavoriteButton member={member} onToggle={onToggleFavorite} />}
				</div>
				<p>
					{entryCount} {entryCount === 1 ? 'bottle' : 'bottles'}
				</p>
			</div>
			{entries.length ? (
				<ol className='shelf'>
					{entries.map((entry, index) => (
						<li key={entry.id}>
							<ShelfBottle entry={entry} member={member} rank={index + 1} />
						</li>
					))}
				</ol>
			) : (
				<p className='empty-shelf'>
					{isOwn ? <Link to='/add'>Add your first bottle</Link> : 'No bottles on this shelf yet.'}
				</p>
			)}
		</section>
	);
}

export function HomePage() {
	useTitle("Everyone's shelves");
	const { user } = useSession();
	const { data: members, error } = useLoad<MemberShelf[]>('/members');
	const favorites = useFavorites();
	const { changeFilters, filters } = useFilters();
	const [savedFilter, saveFilter] = useRemembered('filter:home');
	const { changeSort, isReversed, isUsual, sort } = useRememberedSort('home', SHELF_SORTS, 'name');
	useScrollMemory(!!members);
	const search = filters.get('find') ?? '';
	const onlyFavorites = !!user && savedFilter === 'favorites';
	const everyone = (members ?? []).map(favorites.withChanges);
	const shown = arrangeShelves(everyone, { isReversed, onlyFavorites, search, sort });
	const filterCount = Number(onlyFavorites) + Number(!isUsual);
	return (
		<main>
			<h1 className='visually-hidden'>Everyone's shelves</h1>
			{!user && (
				<p className='home-note'>
					These are everyone's top picks. <Link to='/sign-in'>Sign in</Link> to see full lists and bottle
					details.
				</p>
			)}
			{(error || favorites.error) && <p role='alert'>{error || favorites.error}</p>}
			{!members && !error && <p>Loading shelves...</p>}
			{everyone.length > 1 && (
				<ListTools
					filterCount={filterCount}
					onReset={() => {
						saveFilter('');
						changeSort({ isReversed: false, sort: 'name' });
					}}
					onSearch={(value) => changeFilters({ find: value })}
					placeholder='Search by name'
					search={search}
					showLabel={`Show ${shown.length} ${shown.length === 1 ? 'shelf' : 'shelves'}`}
					status={
						shown.length < everyone.length && (
							<>
								Showing {shown.length} of {everyone.length}.{' '}
								<button
									className='link'
									onClick={() => {
										changeFilters({ find: '' });
										saveFilter('');
									}}
									type='button'
								>
									Show everyone
								</button>
							</>
						)
					}
				>
					{user && (
						<button
							aria-pressed={onlyFavorites}
							className='quiet favorite'
							onClick={() => saveFilter(onlyFavorites ? '' : 'favorites')}
							type='button'
						>
							<Icon name='star' />
							Favorites
						</button>
					)}
					<SortControl isReversed={isReversed} onChange={changeSort} sort={sort} sorts={SHELF_SORTS} />
				</ListTools>
			)}
			{onlyFavorites && !everyone.some((member) => member.isFavorite) && (
				<p>No favorites yet. Tap the star next to someone's name to add them.</p>
			)}
			{shown.map((member) => (
				<Shelf key={member.username} member={member} onToggleFavorite={favorites.toggle} />
			))}
		</main>
	);
}
