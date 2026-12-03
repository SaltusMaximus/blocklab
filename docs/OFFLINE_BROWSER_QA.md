# Offline browser verification

BlockLab 2.3.0 was checked on 2026-12-03 through the real production build under `/blocklab/`, with a temporary 390 by 844 viewport. The preview emulated the Go file server's `/index.html` redirect.

- Phone Menu exposed Save for offline use. The dialog showed Home Screen installation instructions and initially reported no complete copy.
- The explicit save completed and reported 231 of 231 files and exactly 27,928,348 of 27,928,348 asset bytes verified. No partial state was reported as ready.
- The test tab was closed. The preview server was terminated, and an independent HTTP request returned ECONNREFUSED.
- A new browser tab then loaded the app successfully at the same URL with the server stopped. The saved-file dialog independently reverified the complete copy without a live server.
- The construction library loaded all 24 designs and their image previews from the offline copy after that fresh launch.
- Temporary viewport overrides were reset, and test tabs were closed. The user's existing app origin was not modified by this test.

The full suite passed 259 tests, including worker/cache cold-start, exact scope, resource hashing, Go index redirect compatibility, failed-update recovery, quota/fetch errors and readiness checks. Production build and offline asset verification passed for all 24 project downloads. The physical generator itself was not run in this final stopped-server browser session; its bundled worker is included in the verified offline assets and covered by worker tests.

This is browser verification, not a claim of physical iPhone installation. The installed iPhone app still needs a cold launch with Airplane Mode and Wi-Fi disabled, a library example and a small generation before public access is closed. Atlas's public tunnel has not yet been activated.
