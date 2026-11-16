import {pushServices} from '../../server/pushBackend.mjs';
import {dispatchReminders} from '../../server/pushDispatch.mjs';
export const config={schedule:'0 * * * *'};
export default async () => {
  const service=pushServices();
  if (!service) {console.info('Expiration reminders: server notification setup is incomplete.');return;}
  const result=await dispatchReminders(service);
  console.info('Expiration reminder run:',JSON.stringify(result));
};
