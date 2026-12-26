import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { adminRoutes } from './admin';
import { authRoutes, loadUser } from './auth';
import { syncCatalog } from './catalog';
import { type AppEnvironment, fail, requireUser } from './http';
import { listRoutes } from './lists';

const app = new Hono<AppEnvironment>().basePath('/api');

app.use(async (context, next) => {
	const isWrite = context.req.method !== 'GET' && context.req.method !== 'HEAD';
	if (isWrite && context.req.header('origin') !== new URL(context.req.url).origin) {
		fail(403, 'Requests must come from this site.');
	}
	context.set('user', await loadUser(context));
	context.header('Cache-Control', 'no-store');
	await next();
});

app.use(async (context, next) => {
	const isPrivateRead = /^\/api\/(members|photos)(\/|$)/.test(context.req.path);
	if (isPrivateRead && String(context.env.PUBLIC_VIEWING) !== 'true') requireUser(context);
	await next();
});

app.route('/', authRoutes);
app.route('/', listRoutes);
app.route('/admin', adminRoutes);
app.notFound((context) => context.json({ error: 'Not found.' }, 404));
app.onError((error, context) => {
	if (error instanceof HTTPException) return context.json({ error: error.message }, error.status);
	console.error(error);
	return context.json({ error: 'Something went wrong on our side. Try again.' }, 500);
});

export default {
	fetch: app.fetch,
	async scheduled(_controller, environment) {
		await syncCatalog(environment.DB);
	}
} satisfies ExportedHandler<Env>;
