# Whiskey Journal

A small site where invited friends rank their favorite whiskeys, with notes and photos. It runs on Cloudflare's free plan.

- Anyone with the link sees the home page, with each member's top 6. Full lists, with filters and sorting, need a sign-in. To hide the home page too, set `PUBLIC_VIEWING` to `"false"` in `wrangler.jsonc` and deploy.
- Each bottle has its own page with its details, everyone's rank and note for it, and the edit form. It needs a sign-in.
- A bottle's page has a button to add it to your list, or to remove it if it is already there. Removing it, or removing a member, never deletes the whiskey itself. Only an admin's merge does that, to the duplicate.
- Members can star each other. Stars are saved with the account, and the home page can show only those shelves.
- Members sign in to edit their own list. Accounts are created from single-use invite links.
- Releases of one whiskey with a different batch, year, age, or ABV are separate bottles.
- Bottles members add appear right away and wait on the **Admin** page for a look. If one is a mistyped copy, an admin can merge it into the right bottle, which moves everyone's ranks and notes over.
- Any member can edit any bottle's details. An admin approves each change on the **Admin** page before it shows for everyone.
- The header picks up a small mark, a tint, and a string of flags for the holidays, and the footer a greeting, by the visitor's date. Preview one by adding `?season=` and a name from `src/seasons.ts` to the address.
- Each bottle has one picture. Members can each send a photo of any bottle, on their own list or someone else's, and an admin picks the best on the **Admin** page; the rest are deleted. A photo an admin sends is used right away.
- It can be installed as an app from the browser menu on phones and computers. It needs a connection to work.
- Search covers a starting catalog from [DramLog](https://thedramlog.com/developers) (CC BY 4.0), with corrections, plus every bottle members have added. The catalog is loaded once, so later DramLog changes do not arrive.

## Run it locally

```sh
npm install
cp .dev.vars.example .dev.vars   # skip if .dev.vars already exists
npm run dev
```

Open http://localhost:5173 and create the first account with the setup code in `.dev.vars`.

`npm test` runs the API tests. `npm run build` type-checks and builds.

## Deploy the first time

1. Sign in: `npx wrangler login`
2. Create the database and photo store:

    ```sh
    npx wrangler d1 create whiskey-journal
    npx wrangler kv namespace create PHOTOS
    ```

    Put the two printed ids in `wrangler.jsonc`, replacing the ones there, and change the address in `routes` to one on a domain in your Cloudflare account. Decline if Wrangler offers to edit the file for you, because the bindings are already there.

3. Deploy: `npm run deploy`
4. Set a long, random setup code: `npx wrangler secret put SETUP_CODE`
5. Open your site's address, create your admin account, then go to **Admin** to load the catalog and invite friends.

## Deploy from GitHub

Push the repository to GitHub, then in the Cloudflare dashboard open the Worker, go to its build settings, and connect the repository. Use:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Cloudflare's default build token cannot change D1 databases, so after adding a file to `migrations/`, run `npm run db:remote` from your computer before pushing.

## How it fits together

| Folder        | What it holds                                           |
| ------------- | ------------------------------------------------------- |
| `src/`        | React site                                              |
| `worker/`     | API: accounts, lists, photos, admin, and catalog import |
| `shared/`     | Types used by both                                      |
| `migrations/` | Database schema (D1)                                    |

Photos are shrunk in the browser and stored in Workers KV. The free plan allows 1 GB of storage and 1,000 writes a day.

**Remove background** uses Cloudflare Images, which allows 5,000 free changes a month and then stops instead of charging. Each member can use it 20 times a day. It only runs on Cloudflare, so `npm run dev` needs `npx wrangler login` first, and using it locally counts toward the allowance.

Passwords are stretched in the browser (PBKDF2, 600,000 rounds) because free Workers get only 10 ms of CPU per request. The server stores a SHA-256 hash of the result. Changing the constants in `src/password.ts` invalidates every password.
