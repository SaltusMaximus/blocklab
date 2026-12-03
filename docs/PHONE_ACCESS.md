# Private phone access

BlockLab is a static browser app. A Linux computer already on your Tailscale network can host the production `dist` directory with private HTTPS through Tailscale Serve. No Node server is needed on that computer. Keep source code, credentials, backups and personal saved projects outside the served directory.

Build the app with `npm run build`, copy `dist` to a dedicated directory on the host, then run on that host (replace the example directory):

```sh
sudo tailscale serve --bg --https=443 --set-path=/blocklab /absolute/path/to/blocklab/dist
```

This requires administrator access unless the host has a suitable Tailscale operator configuration. Check existing mounts first with `tailscale serve status --json`; preserve unrelated services. Do not use Funnel for private hosting. Serve follows your tailnet's access rules, so it is accessible to authorized devices, rather than restricted to one specific phone automatically.

On your phone, enable Tailscale with an account authorized to reach the host. Open `https://HOST.TAILNET.ts.net/blocklab/`, retaining the final slash. The final slash is needed for relative assets and library files. A QR code should encode this HTTPS address directly and does not contain a password or access token.

The host must stay on and connected to Tailscale. The Windows development app does not need to stay open. Generation and physics calculations run on the phone, so large searches can take longer. Keep the browser tab active during a search.

Use **Create** to open generation controls, **Library** to browse bundled examples, and **Menu** for the remaining actions. Drag with one finger to rotate the view; use two fingers to zoom and pan. The advanced editor remains available. QR sharing alone does not grant access to the private site.

Projects and preferences are stored in each browser. Atlas hosting does not synchronize them between devices. Export and import project JSON to move a construction between your computer and phone. Browser download and save dialogs vary by phone.

Verify after activation: HTTPS has a valid certificate, the app, its worker and the construction library load under `/blocklab/`, and `tailscale serve status --json` shows the intended private mount with no enabled Funnel. To remove only this mount, run `sudo tailscale serve --https=443 --set-path=/blocklab off` on the host. Avoid `serve reset` if the host has other services.

References: [Serve CLI](https://tailscale.com/docs/reference/tailscale-cli/serve), [Linux permissions](https://tailscale.com/docs/reference/troubleshooting/linux/linux-operator-permission).
