# LIST discovery on Cloudflare

GitHub Pages serves the index, bulk catalog, state files and one file per
category per state. The `courtforms-list-discovery` Worker runs only on
`courtformsonline.org/api/v1/*`. It rewrites GET and HEAD requests for
detailed LIST codes to the canonical category on the same Pages origin.
The client gets the origin response in one request. Other requests pass
through. This Worker needs no FETCH credentials or storage.

The category table comes from `src/config/topics.config.ts`. The first
code in each category names the canonical file. The longest matching
prefix wins, so appeals have their own endpoint. The Other category
handles unrecognized prefixes. Redeploy the Worker when changing those
mappings. Regular catalog updates need only the Pages build.

## Check and deploy

1. Run `npm ci`, `npm test -- --runInBand` and `npm run discovery:check`.
   The last command bundles the Worker locally without publishing.
2. After Pages publishes the branch, verify that
   `https://courtformsonline.org/api/v1/index.json` and
   `https://courtformsonline.org/api/v1/ma/HO-00-00-00-00.json` return JSON.
3. Use `npx wrangler login` and `npx wrangler whoami` with the account
   managing the proxied courtformsonline.org zone. If multiple accounts
   are available, set `CLOUDFLARE_ACCOUNT_ID` to the zone owner's account.
   Check for overlapping Worker routes before running `npm run discovery:deploy`.
   Keep the deployment as a Worker Route so same-zone fetches reach Pages.
4. Verify the following requests return HTTP 200 without following redirects.
   The first pair should be identical, as should the second pair.

   ```sh
   base=https://courtformsonline.org/api/v1/ma
   for code in HO-02-04-00-00 HO-00-00-00-00 RI-03-02-04-00 OT-00-00-00-00
   do
     curl --fail --silent --show-error "$base/$code.json" | jq -er .canonical_url
   done
   ```

To roll back, remove only the `courtformsonline.org/api/v1/*` route from
this Worker in Cloudflare. The canonical URLs in the index remain available
directly from Pages. The form search Worker is independent.
