const fs = require('fs');
const sa = {
    type: "service_account",
    project_id: "dummy",
    private_key_id: "dummy",
    private_key: "-----BEGIN PRIVATE KEY-----\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQDE\n-----END PRIVATE KEY-----\n",
    client_email: "dummy@dummy.iam.gserviceaccount.com",
    client_id: "dummy"
};
const b64 = Buffer.from(JSON.stringify(sa)).toString('base64');
let env = fs.readFileSync('.env', 'utf-8');
env = env.replace(/FB_SERVICE_KEY=.*/, 'FB_SERVICE_KEY=' + b64);
fs.writeFileSync('.env', env);
