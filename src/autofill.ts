// Asks browsers and password managers (1Password, Bitwarden, LastPass, Proton Pass, Dashlane) to leave a box alone.
export const NO_AUTOFILL = {
	autoComplete: 'off',
	'data-1p-ignore': 'true',
	'data-bwignore': 'true',
	'data-form-type': 'other',
	'data-lpignore': 'true',
	'data-protonpass-ignore': 'true'
};

const LOGIN_FIELDS = ['username', 'current-password', 'new-password'];

// Only real sign-in boxes, which say so in autoComplete, are open to password managers.
export function autofillProps(autoComplete?: string) {
	if (autoComplete && LOGIN_FIELDS.includes(autoComplete)) return { autoComplete };
	return { ...NO_AUTOFILL, autoComplete: autoComplete ?? 'off' };
}
