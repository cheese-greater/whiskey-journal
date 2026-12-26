export const WHISKEY_TYPES = [
	'Bourbon',
	'Rye',
	'Tennessee',
	'American single malt',
	'Scotch',
	'Irish',
	'Japanese',
	'Canadian',
	'Other'
] as const;
export type WhiskeyType = (typeof WHISKEY_TYPES)[number];

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export type Theme = 'light' | 'dark';

export interface CurrentUser {
	displayName: string;
	id: number;
	isAdmin: boolean;
	theme: Theme | null;
	username: string;
}

export interface SessionInfo {
	needsSetup: boolean;
	publicViewing: boolean;
	reviewCount: number;
	user: CurrentUser | null;
}

export interface Whiskey {
	abv: number | null;
	age: number | null;
	batch: string | null;
	country: string | null;
	distillery: string;
	id: number;
	imageUrl: string | null;
	name: string;
	region: string | null;
	type: WhiskeyType | null;
}

export interface Entry {
	id: number;
	note: string;
	position: number;
	whiskey: Whiskey;
}

// One member's place for a bottle.
export interface Listing {
	displayName: string;
	entryId: number;
	note: string;
	rank: number;
	username: string;
}

export interface BottleView {
	// The viewer's own listing comes first, then the rest by rank.
	listings: Listing[];
	// The viewer's whole list in order, for changing the bottle's rank.
	ownEntryIds: number[];
	// Pending changes are only sent to the person who made them.
	pendingEdit: Partial<WhiskeyDetails> | null;
	pendingPhotoUrl: string | null;
	whiskey: Whiskey;
}

export interface MemberShelf {
	displayName: string;
	entries: Entry[];
	entryCount: number;
	// Whether the person looking has starred this member.
	isFavorite: boolean;
	username: string;
}

export interface WhiskeyDetails {
	abv: number | null;
	age: number | null;
	batch: string;
	country: string;
	distillery: string;
	name: string;
	region: string;
	type: WhiskeyType | null;
}

export interface InviteInfo {
	displayName: string | null;
	kind: 'invite' | 'reset';
	username: string | null;
}

export interface PendingInvite {
	expiresAt: number;
	id: number;
	kind: 'invite' | 'reset';
	label: string;
}

export interface PhotoReview {
	currentUrl: string | null;
	distillery: string;
	name: string;
	submissions: { displayName: string; key: string; url: string }[];
	whiskeyId: number;
}

export interface DetailChange {
	field: keyof WhiskeyDetails;
	from: number | string | null;
	to: number | string | null;
}

export interface EditReview {
	changes: DetailChange[];
	displayName: string;
	distillery: string;
	id: number;
	name: string;
}

// A compact row for matching names in the browser: id, name, batch, distillery, ABV.
export type IndexedWhiskey = [id: number, name: string, batch: string | null, distillery: string, abv: number | null];

// A distillery or region already in the database.
export interface KnownName {
	bottleCount: number;
	name: string;
}

export interface KnownNames {
	distilleries: KnownName[];
	regions: KnownName[];
}

export interface BottleReview {
	addedBy: string | null;
	addedByUsername: string | null;
	whiskey: Whiskey;
}

export interface AdminOverview {
	catalogCount: number;
	invites: PendingInvite[];
	members: (Omit<CurrentUser, 'theme'> & { entryCount: number })[];
}
