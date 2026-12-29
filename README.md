# AnswerTwin

[Try the live worksheet](https://staging.d3egyifrqc63jz.amplifyapp.com/) · [Engine](docs/ENGINE.md) · [AWS Amplify skill evidence](docs/builder/Amplify-skill.md) · [MIT license](LICENSE)

![Two printed charts comparing identical squares with shape-coded series](docs/builder/cover.jpg)

Which square belongs to Farm A in week three? The grayscale worksheet supports two readings, 4 and 9. Choose the alternative assignment and the pixels remain identical. Ask for the sum and both readings give 13. Repair the markers and the series question has one answer again.

AnswerTwin is a browser-based worksheet checker built for the AWS Amplify Your Ideas competition. Use synthetic data when exploring the demo. The check assumes independent observations across two series. It cannot predict a specific printer or certify accessibility.

## Run the public editor

Use Node.js 22 or later, npm and Python 3. Run from the project root.

    npm ci
    npm run build
    python -m http.server 4173 --bind 127.0.0.1 --directory dist

Visit http://127.0.0.1:4173. No AWS account is required for the editor. Paste a CSV or tab-separated table with a header, two series and two to eight rows of distinct integers per pair from 0 to 20. Try the three profiles, save a draft and inspect a proof before sharing a student copy.

## Optional cloud review

The Gen 2 backend is defined in amplify/backend.ts. Configure a personal development AWS profile with sandbox permissions. Provisioning AWS resources can incur charges. Run the following before rebuilding to include your own generated configuration.

    npx ampx sandbox --once --profile YOUR_PROFILE
    npm run build

Keep amplify_outputs.json out of Git. Only serve the dist directory. Use a separate sandbox for development and a separate hosting branch for each environment. Verify that the generated Cognito and AppSync settings point to the intended backend before uploading a build to Amplify Hosting. No deployment credentials belong in the browser.

Sign in with two confirmed accounts in separate browser sessions. Save a frozen revision as the teacher. Use the reviewer's identifier to grant access. The reviewer reproduces the result and records a decision. Refresh as the teacher, read the note, revoke and refresh again as the reviewer. Owners keep their projects private. A revoked reviewer can retain information previously viewed.

## Verification

    npm test
    npx tsc --noEmit
    npm run bench

For local browser checks install Google Chrome, then run python -m pip install playwright pypdf and python tests/browser.py after building. The suite intercepts print dialogs and simulates the account workflow. The deployed editor was also tested on two physical phones through AWS Device Farm.

![Real-device comparison on Safari and Chrome](docs/builder/verification.png)

The tests independently enumerate the sample assignments. Inspect the exported JSON in demo/premium/v1/evidence for the inputs and expected results. Do not submit personal, student or account data in issues. Report reproducible problems through this repository's Issues tab with browser version and a synthetic example.
