import { serveActionBridge } from "./action-transport.js?v=20261222j";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
