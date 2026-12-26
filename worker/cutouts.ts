import { Hono } from 'hono';
import { type AppEnvironment, fail, requireUser } from './http';
import { readPhoto } from './lists';

const DAILY_LIMIT = 20;
const DAY = 24 * 60 * 60 * 1000;
// Cloudflare's code for a used-up monthly allowance. The free plan stops there instead of charging.
const ALLOWANCE_USED = 9422;

export const cutoutRoutes = new Hono<AppEnvironment>()
	// Returns the photo with everything but the main subject made transparent. Nothing is stored.
	.post('/photos/cutout', async (context) => {
		const user = requireUser(context);
		const { bytes } = await readPhoto(context);
		const usage = await context.env.DB.prepare(
			`INSERT INTO cutout_usage (user_id, day, used) VALUES (?, ?, 1)
			ON CONFLICT (user_id) DO UPDATE SET day = excluded.day,
				used = CASE WHEN day = excluded.day THEN used + 1 ELSE 1 END
			RETURNING used`
		)
			.bind(user.id, Math.floor(Date.now() / DAY))
			.first<{ used: number }>();
		if (!usage || usage.used > DAILY_LIMIT) {
			fail(
				429,
				`You can remove ${DAILY_LIMIT} backgrounds a day. Try again tomorrow, or crop the photo instead.`
			);
		}
		try {
			const cutout = await context.env.IMAGES.input(new Blob([bytes]).stream())
				.transform({ fit: 'scale-down', height: 1600, segment: 'foreground', width: 1600 })
				.output({ format: 'image/webp' });
			return new Response(cutout.image(), { headers: { 'Content-Type': 'image/webp' } });
		} catch (error) {
			console.error('Background removal failed', error);
			if ((error as { code?: number }).code === ALLOWANCE_USED) {
				fail(429, "This month's free background removals are used up. You can still crop the photo.");
			}
			fail(502, 'The background could not be removed. Try again, or crop the photo instead.');
		}
	});
