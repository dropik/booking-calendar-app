# Infrastructure

Terraform code of the frontend: one stack, applied by the pipeline once per environment (`dev`, `prod`), each in its own
AWS account. It creates a private S3 bucket, the CloudFront distribution that serves it, the security headers and the
certificate of the custom domain.

The state bucket and the deploy role come from `terraform/bootstrap` in
[the repository of the API](https://github.com/dropik/booking-calendar-api). The role allows only what this stack needs:
no CloudFront functions, no cache policies of our own and no looking up of policies by name.

This repository is public. Do not commit account IDs, ARNs, bucket names, distribution IDs, `.tfvars` or `backend.hcl`
files, and do not paste them into issues or pull requests.

## Variables

| Terraform variable | GitHub environment variable | Value |
| --- | --- | --- |
| `environment` | | `dev` or `prod` |
| `api_url` | `API_URL` | address of the API. The browser may connect only to its origin and to the app itself |
| `app_domain_name` | `APP_DOMAIN_NAME` | custom domain, such as `app.example.com`. Not set for no custom domain |
| `attach_app_domain` | `ATTACH_APP_DOMAIN` | `true` once the domain is here, see below |
| `aws_region` | | region of the bucket, `eu-central-1` by default |

An empty `app_domain_name` is refused, so leave the variable out when there is no domain.

The state bucket is passed when the backend is initialized:

```sh
terraform init -backend-config="bucket=<state bucket>"
```

## Files in the bucket

The pipeline writes them, not Terraform. CloudFront and browsers follow the `Cache-Control` that each file is uploaded
with, so it matters:

| Path | `Cache-Control` | |
| --- | --- | --- |
| `versions/<commit>/...` | `public, max-age=31536000, immutable` | never changed or deleted |
| `config.js` | `no-cache` | settings of the environment, shared by all versions |
| `index.html` | `no-cache` | copy of the live version's file; replacing it switches version |
| `dist/bundle.js` | `no-cache` | where the app was until v1.6.3; reloads the pages that browsers kept |

- CloudFront never keeps the files outside of `versions/`, whatever their header. Without the header, browsers would.
- A path without a file gets `index.html` with status 200, because it can be a page of the app. This includes a missing
  file under `versions/`, so a check that a file exists must look at its content or type, not only at the status.
- The content security policy allows no inline scripts, so `index.html` can only load scripts from files.

## Changes must fit older versions

A rollback switches `index.html` and nothing else: Terraform stays as it is. So a change here must also work with the
versions that a rollback can return to. Add first, and remove in a later version. This matters most for the content
security policy and for `api_url`.

## First deploy

1. Create the GitHub environment with its secrets, as described in the README of the API's Terraform.
2. Set `API_URL`. Set `APP_DOMAIN_NAME` too, to start with the domain at once. Leave `ATTACH_APP_DOMAIN` unset.
3. Deploy. The app now answers on the `cloudfront_url` output. Signing in does not work there, because the API accepts
   only the real domain.

A domain that no distribution uses yet needs the steps under "Prepare" below, then `ATTACH_APP_DOMAIN` set to `true`, a
deploy, and the `app_domain_record` output in DNS. A domain that is in use must be moved.

## Moving the domain from another distribution

The domain can belong to one distribution at a time. AWS can move it between two distributions, also of different
accounts, while both keep answering. Traffic follows the move, not DNS: the CNAME record can keep pointing to the old
distribution, and CloudFront still answers from the new one.

The steps are the same for `dev` and `prod`. Do all of them on `dev` first, including moving back.

You need:

- the latest AWS CLI. Older ones do not know the command, and the script says so;
- Bash (Git Bash on Windows);
- an administrator CLI profile of the new account, and one of the old account for moving back. The deploy role can not
  move domains.

### Prepare

Nothing here affects users.

- [ ] Set `APP_DOMAIN_NAME` and deploy.
- [ ] Add two records to DNS:
  - `app_certificate_validation_record`. Keep it for good, because renewals need it too. Keep the one of the old
    certificate as well;
  - `app_domain_move_record`: a TXT record named `_<domain>`, with the `cloudfront.net` name of the new distribution as
    its value. It proves to AWS that the owner of the domain agrees to the move.
- [ ] Do not touch the CNAME record of the domain, except to lower its TTL if it is long.
- [ ] Wait until ACM shows the certificate as issued, in the region `us-east-1`.
- [ ] Deploy again. This attaches the certificate to the distribution, still without the domain.
- [ ] Open the `cloudfront_url` output and check that the app loads.
- [ ] Check that the old distribution is enabled and that its certificate is valid for a while: moving back needs both.
  Do not disable it.

### Move

- [ ] Make sure that no deploy is running or waiting, and that nobody starts one until the end of this list.
- [ ] Run the dry run and read what it shows. It changes nothing:

  ```sh
  terraform/move-domain.sh --domain <domain> --distribution <new distribution ID> --profile <new account>
  ```

- [ ] In another terminal, record what users get. The `etag` tells the two distributions apart: compare it with the one
  of the `cloudfront_url` output.

  ```sh
  while sleep 1; do
    echo "$(date +%T) $(curl -s -m 5 -o /dev/null -w '%{http_code} %header{etag}' https://<domain>/)"
  done
  ```

- [ ] Set `ATTACH_APP_DOMAIN` to `true`, **before** the move. From here until the move a deploy fails without changing
  the domain. With the variable still unset, a deploy after the move would take the domain off the distribution, and the
  app offline.
- [ ] Move the domain: the same command with `--apply`.
- [ ] Check that the recording has no errors and shows the new `etag`, then open the app and sign in.
- [ ] Deploy at once, so that Terraform records the domain. The plan must show no change of the distribution.

If AWS refuses the move, the domain is still where it was. Set `ATTACH_APP_DOMAIN` back to `false` before the next
deploy.

Browsers can keep the pages of the old site for months, because it does not say how long they are good. They open them without
asking, so the move has no effect there.

- [ ] Tell everybody who uses the app to reload it once (F5). The side menu then shows the new version. This is enough for all pages,
  because the new app replaces the old script that they share.

### Finish

Only when the old site is taken down, for `dev` and `prod` together. Until then the records stay as they are: the new distribution
answers all the same, and moving back needs no DNS change.

Do this **before** the old distribution is deleted. Its `cloudfront.net` name disappears with it, and the app would be offline.

- [ ] Point the CNAME record of the domain to the new distribution, as in the `app_domain_record` output.
- [ ] After the old TTL has passed, delete the TXT record.

### Move back

This returns the domain to the old distribution, with the old app. For a problem in a single version of the app, switch
to the previous version instead.

- [ ] Make sure that no deploy is running or waiting, and that nobody starts one.
- [ ] AWS needs a proof in DNS for this direction too. If the CNAME record still points to the old distribution, that is
  the proof. Otherwise create the TXT record `_<domain>` again, or change it, with the `cloudfront.net` name of the
  **old** distribution as its value.
- [ ] Run the script with the old distribution and a profile of the old account, first without `--apply`, then with it:

  ```sh
  terraform/move-domain.sh --domain <domain> --distribution <old distribution ID> --profile <old account>
  ```

- [ ] Check that the old app answers and that you can sign in.
- [ ] Set `ATTACH_APP_DOMAIN` to `false`, **after** the move. Before it, a deploy would take the app offline. As long as
  it is `true`, deploys fail, because the domain belongs to another distribution.
- [ ] If the CNAME record already pointed to the new distribution, point it to the old one again.

To move forward again, check that the TXT record has the name of the **new** distribution, then repeat "Move".

### Rehearsal on `dev`

Done on December 31, 2026: forward, back and forward again, with this list and a request every second.

- Each move took effect 9 to 11 seconds after its start, and no request failed.
- The old distribution can stay enabled. The reference of the CLI command says to disable it first, but the
  [Developer Guide](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/alternate-domain-names-move-options.html)
  does not, and it was not needed.
- The CNAME record alone was enough proof for moving back, while the TXT record still named the new distribution.
- The deploy after the move changed nothing in the distribution.
- A browser that had kept the old app showed it until the page was reloaded once. Its other pages then followed by themselves.

## Checks

```sh
terraform fmt -check -recursive
terraform init -backend=false && terraform validate
trivy fs --config trivy.yaml . # in the root of the repository
```

Accepted Trivy findings are explained in `trivy:ignore` comments next to the code.
