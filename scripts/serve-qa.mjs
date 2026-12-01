// Isolated loopback port for release checks when the user's existing app is open.
process.env.BLOCKLAB_PORT='5177';
await import('./serve.mjs');
