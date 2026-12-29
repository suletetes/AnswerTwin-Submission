# AWS Agent Toolkit evidence for AnswerTwin

On 29 December 2026 I installed the official AWS Amplify skill in Codex and applied it to the Gen 2 cloud review client during submission hardening. The earlier editor and review workflow already existed. This record makes no claim of earlier use.

## Installation

- [Official AWS Agent Toolkit source at the checked revision](https://github.com/aws/agent-toolkit-for-aws/tree/6f43fe30fba2787ef91ed7cc30f24b95312496c5/skills/core-skills/aws-amplify)
- Codex skill-installer with the Git method, repository `aws/agent-toolkit-for-aws`, path `skills/core-skills/aws-amplify`, installed in `~/.codex/skills/aws-amplify`.
- The installer reported success. The installed skill declares `name: aws-amplify` and version 3. All 99 upstream files matched after Git line-ending normalization. The main file Git blob ID was `23b005773deeeb1f9aa28e418687003275ea2734`.

## How the skill changed the build

The skill's detection step identified Gen 2 from `amplify/backend.ts` and the backend dependency. I used the Gen 2 overview, frontend configuration and hosting references to check how the static client selects its backend. The browser loads branch-specific outputs at runtime. The old setup checked only one review operation after configuring Amplify. A partially deployed backend could still leave a reviewer unable to submit a decision or a teacher unable to revoke access.

I added [a compatibility check](../../cloud/cloud.mjs) before calling `Amplify.configure`. The client now checks for Cognito user-pool authorization, the user pool and client identifiers, the data endpoint, three models and all three review mutations. Incomplete configurations leave the local editor usable. This compatibility check complements the backend's access rules.

[Regression tests](../../tests/amplify-config.test.mjs) cover incomplete schemas, missing identity configuration and an incompatible authorization type. The actual staging configuration passed. The full Node suite passed 72 tests. The build regenerates the browser client from the reviewed source.

## Recorded output

Selected output from the local installation, comparison, build and live acceptance run follows. The installation directory is shortened for privacy. Staging hosting job 7 deployed the regenerated client. The live checks used disposable accounts and synthetic records.

```text
Installed aws-amplify to [home]/.codex/skills/aws-amplify
Verified 99 AWS Amplify skill files against 6f43fe30fba2787ef91ed7cc30f24b95312496c5
Static build ready in dist/
✔ Gen 2 review requires a user pool and a compatible branch
✔ partial review deployments cannot enable the cloud panel
Staging outputs passed
Hosting job 7 SUCCEED
PASS hosted files and staging configuration
PASS authenticated live author and reviewer replay
PASS assigned decision and teacher readback
PASS mismatch blocks agreement and allows attributed disagreement
PASS three decision/revocation races, no restored grants
PASS temporary staging users removed
```

## Reproduce the checks

Run the following from the project root after installing dependencies and the pinned skill. The first check reads only the installed documentation and the public AWS Git tree. It prints no account identifiers or credentials.

```powershell
$root = Join-Path $HOME '.codex/skills/aws-amplify'
$revision = '6f43fe30fba2787ef91ed7cc30f24b95312496c5'
$tree = Invoke-RestMethod "https://api.github.com/repos/aws/agent-toolkit-for-aws/git/trees/${revision}?recursive=1"
$prefix = 'skills/core-skills/aws-amplify/'
$files = @($tree.tree | Where-Object { $_.type -eq 'blob' -and $_.path.StartsWith($prefix) })
if ($files.Count -ne 99) { throw 'Unexpected AWS tree' }
foreach ($file in $files) {
    $path = Join-Path $root $file.path.Substring($prefix.Length)
    $hash = git -c core.autocrlf=true hash-object --path=SKILL.md $path
    if ($hash -ne $file.sha) { throw "Mismatch in $($file.path)" }
}
Write-Output "Verified $($files.Count) AWS Amplify skill files against $revision"
npm run build
node --test tests/amplify-config.test.mjs
npm test
```

The AWS skill is an external development tool. The repository does not redistribute it.
