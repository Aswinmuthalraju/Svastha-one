import { config } from '../src/config.js';
import * as db from '../src/db.js';
import { createPatientApp } from './app.js';

db.open();
const port = Number(process.env.PATIENT_PORTAL_PORT || config.patientPort || 3001);
createPatientApp().listen(port, () => {
  console.log(`Svastha Patient Portal on http://localhost:${port}  (${config.env})`);
});
