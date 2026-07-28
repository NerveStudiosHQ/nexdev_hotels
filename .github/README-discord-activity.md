# Discord activity log — setup

`workflows/discord-activity.yml` posts push, pull-request and issue cards to
Discord via [Pipeline Pling](https://github.com/Qbox-project/pipeline-pling).

It is **separate from the release announcement**. Two different pipelines, two
different Discord mechanisms, two different channels:

| | `discord-activity.yml` | `release-discord.yml` |
|---|---|---|
| Fires on | every push / PR / issue | a published release |
| Auth | Discord **webhook URL** | Discord **bot token** |
| Secret | `DISCORD_WEBHOOK_URL` | `DISCORD_BOT_TOKEN` |
| Channel | internal dev feed | public announcements |

## One-time org configuration

Everything below is set **once** on `nex-dev-org` and inherited by every repo.
Nothing needs to be configured per repository.

### 1. Create the Discord webhook

In the target Discord channel: *Edit Channel → Integrations → Webhooks → New
Webhook*, then **Copy Webhook URL**. It looks like:

```
https://discord.com/api/webhooks/<id>/<token>
```

Do **not** append `/github` — that suffix is for GitHub's own native webhook
format and Pipeline Pling does not use it.

### 2. Add it as an org Actions secret

<https://github.com/organizations/nex-dev-org/settings/secrets/actions> →
**New organization secret**

- Name: `DISCORD_WEBHOOK_URL`
- Value: the URL from step 1
- Repository access: *All repositories* (or select the `nexdev_*` repos)

> A webhook configured under *Settings → Webhooks* on the org is **not** the
> same thing. That is a GitHub-side webhook that posts on its own, and Actions
> cannot read it. See "Avoiding duplicate posts" below.

### 3. Optional org variables

<https://github.com/organizations/nex-dev-org/settings/variables/actions>

| Variable | Effect |
|---|---|
| `DISCORD_THREAD_ID` | Post into a forum thread instead of the channel |
| `EMBED_COLOR` | Brand accent, `#RRGGBB`. Defaults to `#FF3B3B` |

Both are also read by the release workflow, so setting `EMBED_COLOR` keeps the
two feeds visually consistent.

## Retiring the old org webhook

`nex-dev-org` has a webhook under **Settings → Webhooks** posting to a Discord
`…/github` endpoint. Once the cards above are arriving, every push is being
reported **twice** — GitHub's plain embed and a Pipeline Pling card. To finish
the migration:

1. Open <https://github.com/organizations/nex-dev-org/settings/hooks> and copy
   the payload URL.
2. Strip the trailing `/github` — that remainder is the value for the
   `DISCORD_WEBHOOK_URL` secret in step 2 above.

   ```
   https://discord.com/api/webhooks/<id>/<token>/github   <- old org webhook
   https://discord.com/api/webhooks/<id>/<token>          <- the secret value
   ```

3. Confirm a Pipeline Pling card lands in Discord.
4. Delete (or untick **Active** on) the org webhook.

Reusing the same Discord webhook for both is fine — it is the same channel and
the same credential, just consumed two different ways.

## Silencing a commit

Put `!silent` in a commit **body** to keep it out of the feed, or `!anon` to
redact it entirely. Release version-bump commits are a good candidate for
`!silent`, since `release-discord.yml` already announces them.

## Updating the action

The workflow tracks `@v1`, so patch and minor releases arrive automatically. To
pin to an exact commit instead, replace `@v1` with the commit SHA of the
desired tag across all repos.
