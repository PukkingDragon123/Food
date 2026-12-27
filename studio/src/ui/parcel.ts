import { S } from '../store';
/** When the parcel is delivered: once each time the studio opens, once a day, or never. */
let had = false, lift: () => void = () => {}; export const lifted = new Promise<void>((r) => (lift = r)); export const liftCurtain = () => lift();
const day = () => new Date().toDateString();
export const due = () => { const how = (S.settings as any)?.entry || 'always'; return !had && !!S.settings?.setup && how !== 'off' && !document.documentElement.classList.contains('still') && !matchMedia('(prefers-reduced-motion: reduce)').matches && !(how === 'day' && localStorage.getItem('parcel') === day()); };
export const delivered = () => { had = true; localStorage.setItem('parcel', day()); }; export const again = () => { had = false; localStorage.removeItem('parcel'); };
/** Kept when the room behind the loading screen has been laid out. */
let there: () => void = () => {}; export const laid = new Promise<void>((r) => (there = r)); export const layOut = () => there();
