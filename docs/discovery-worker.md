# LIST discovery on Cloudflare

GitHub Pages serves the index, bulk catalog, state files and one file per
category per state. The `courtforms-list-discovery` Worker runs only on
`courtformsonline.org/api/v1/*`. It rewrites GET and HEAD requests for
detailed LIST codes to the canonical category on the same Pages origin.
The client gets the origin response in one request. Other requests pass
through. This Worker needs no FETCH credentials or storage.

The Worker reads the published `/api/v1/index.json` from Pages for code
requests. This adds one internal lookup and lets changes to jurisdiction
keys, categories, secondary codes and the fallback take effect as the
published index refreshes. Only changes to the Worker logic or its route
require a separate Worker deployment. During an index outage, requests
pass through to Pages so canonical URLs remain usable.

The first code of each category in `src/config/topics.config.ts` names its
file. Secondary codes appear in `aliases`. The closest matching ancestor
wins, with a canonical key taking precedence over an alias at the same
depth. Unknown LIST prefixes use the index's `fallback_code`.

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
