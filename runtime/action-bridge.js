import { serveActionBridge } from "./action-transport.js?v=20261222h";
serveActionBridge().catch(error => { document.body.textContent = `Action bridge error: ${error.message}`; });
