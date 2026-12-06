// The current native UI has no water/growth debug buttons. Exercise its supported controls.
process.env.TREE_SIM_URL ||= 'http://127.0.0.1:8788';
await import('./native-taps.mjs');
