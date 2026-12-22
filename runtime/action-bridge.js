import { serveActionBridge } from "./action-transport.js?v=20261223a";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
