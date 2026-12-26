import type { MouseEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import type { MemberShelf } from '../../shared/types';
import { useSession } from '../session';
import { Icon } from './Icon';

type Member = Pick<MemberShelf, 'displayName' | 'username'>;

// Passed along with a link, so the next page knows where someone came from and whose bottle they clicked.
export interface Origin {
	member?: Member;
	page: 'home' | 'list';
}

export function useListName(): (member: Member) => string {
	const { user } = useSession();
	return (member) => (member.username === user?.username ? 'My list' : `${member.displayName}'s list`);
}

export function Breadcrumbs({ current }: { current?: string }) {
	const listName = useListName();
	const navigate = useNavigate();
	const origin = useLocation().state as Origin | null;
	// Stepping back to the page someone came from, rather than opening it again, keeps their place and filters.
	const stepBack = (event: MouseEvent) => {
		if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		navigate(-1);
	};
	return (
		<nav aria-label='Breadcrumbs' className='breadcrumbs'>
			<ol>
				<li>
					<Link
						aria-label='Home'
						onClick={origin?.page === 'home' ? stepBack : undefined}
						title='Home'
						to='/'
					>
						<Icon name='home' />
					</Link>
				</li>
				{origin?.member && (
					<li>
						<Link
							onClick={origin.page === 'list' ? stepBack : undefined}
							to={`/list/${origin.member.username}`}
						>
							{listName(origin.member)}
						</Link>
					</li>
				)}
				{current && (
					<li>
						<span aria-current='page'>{current}</span>
					</li>
				)}
			</ol>
		</nav>
	);
}
