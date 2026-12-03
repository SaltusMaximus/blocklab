# Save BlockLab on a phone

BlockLab can download its app files, bundled physics runtime and complete reference library to a browser's offline storage. Generation and simulation then run on the phone. Hosting is required for the initial download and later updates; it is not required for a completed offline copy to run.

On iPhone, open the HTTPS link in Safari, use Share → Add to Home Screen, then launch the new BlockLab icon. In that Home Screen app, open Menu → Save for offline use and save the complete offline copy. Keep the app open until it reports the completed download. Saving inside the app you will use avoids relying on another browser or app's storage.

Before closing temporary hosting, turn on airplane mode, fully close the Home Screen app, then reopen it from its icon. Open the library, load an example and try generation. This tests a new launch from local storage. A single still-open page is not sufficient evidence that the app can launch offline. Reconnect briefly if the download needs to be repaired.

The offline copy includes public release assets, not your personal project backups. Projects and preferences remain in the current browser's local storage. Export important projects as JSON. Browsers can clear or evict website storage; the app requests persistent storage when supported but cannot guarantee that it will be granted. Clearing site data removes the offline app and may remove saved projects. Reinstall while hosting is available if storage is cleared.

## Temporary access without a phone VPN

A Cloudflare Quick Tunnel can provide a temporary public HTTPS link without a Cloudflare account, domain or phone VPN. The prepared phone-download session serves only verified BlockLab release files through a loopback-only HTTP server. Its supervisor closes both the tunnel and the local server after 30 minutes, or earlier when requested. It does not open a router port or install a boot service. [Cloudflare Quick Tunnel documentation](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

Open the supplied QR in Safari, install the Home Screen app, and save the full offline copy there. After the cold offline test succeeds, tell the host to close the session. The temporary URL changes each session; a later hostname has separate browser storage, so export project JSON when moving work between installations. The original installed offline app can keep using its saved copy after its URL closes.

### Alternative for a host already managed with Tailscale

A host already connected to Tailscale can use Funnel to expose only a dedicated BlockLab release directory over HTTPS. The phone does not need Tailscale. The app files are publicly reachable during this window; a QR is a convenient link, not authentication. Keep credentials, source checkouts and personal files outside the served directory.

Check existing Serve/Funnel routes first. Public visibility is configured per listening port, so do not publish a port that already serves unrelated private content. If the chosen port is unused, an administrator can start a temporary foreground session with a host-side deadline, replacing the directory below:

```sh
sudo timeout --signal=INT --kill-after=10s 30m tailscale funnel --bg=false --https=443 --set-path=/blocklab /absolute/path/to/verified/dist
```

Keep the terminal open while installing. Press Ctrl+C to close the temporary session early after the phone's offline cold-launch check. Without `--bg`, this session is not configured to resume after reboot. The host-side timeout ends it automatically after 30 minutes even if a person forgets. Funnel authorization may require the tailnet administrator's approval before the download window can work. DNS propagation may take several minutes.

After closure, check Serve status returns to its pre-session configuration and make a fresh public HTTPS request that bypasses Tailscale's private DNS and browser caches. The phone's offline app should still open, so it cannot prove whether public hosting has closed. Avoid blanket resets that could disrupt unrelated services.

Closing this temporary route ends public access to the app hosted through that route. It does not revoke copies already downloaded or change other services already configured on the host. Updates require another hosting window or private access.

References: [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel), [Funnel CLI and shutdown behavior](https://tailscale.com/docs/reference/tailscale-cli/funnel), [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/).
