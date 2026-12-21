import { serveActionBridge } from "./action-transport.js?v=20261221j";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
